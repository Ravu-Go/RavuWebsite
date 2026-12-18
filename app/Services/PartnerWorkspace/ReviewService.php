<?php

namespace App\Services\PartnerWorkspace;

use App\Models\ActivityLog;
use App\Models\User;
use App\Support\AppSchema;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Member reviews of a partner business. Members write them in the RAVU app; the partner can only read,
 * respond and report one for moderation. A member's rating and text never change here (the RAVU API
 * enforces that too). Reviews RAVU removed are not shown.
 */
class ReviewService
{
    public const MODERATION = ['published' => 'Published', 'reported' => 'Reported', 'hidden' => 'Hidden by RAVU'];

    public const PER_PAGE = 20;

    public function __construct(private PartnerAccess $access, private TransactionService $transactions) {}

    public static function available(): bool
    {
        return AppSchema::hasTable('partner_reviews');
    }

    public function list(User $user, array $filters): array
    {
        $query = $this->scoped($user)
            ->when($filters['rating'] ?? null, fn (Builder $q, $rating) => $q->where('v.rating', (int) $rating))
            ->when(($filters['response'] ?? null) === 'unanswered', fn (Builder $q) => $q->whereNull('v.partner_response'))
            ->when(($filters['response'] ?? null) === 'answered', fn (Builder $q) => $q->whereNotNull('v.partner_response'))
            ->when($filters['location_id'] ?? null, fn (Builder $q, $id) => $q->where('v.shop_location_id', (int) $id));

        $page = max(1, (int) ($filters['page'] ?? 1));
        $total = (clone $query)->count();
        $rows = $query->leftJoin('users as m', 'm.id', '=', 'v.member_id')
            ->leftJoin('shop_offerings as o', 'o.id', '=', 'v.shop_offering_id')
            ->leftJoin('shop_locations as l', 'l.id', '=', 'v.shop_location_id')
            ->leftJoin('partner_transactions as t', 't.id', '=', 'v.partner_transaction_id')
            ->leftJoin('users as r', 'r.id', '=', 'v.responded_by')
            ->orderByDesc('v.created_at')->orderByDesc('v.id')->forPage($page, self::PER_PAGE)
            ->get(['v.*', 'm.name as member_name', 'o.name as offering_name', 'l.label as location_label', 't.reference as transaction_reference', 'r.name as responder_name']);

        $canRespond = $this->access->can($user, 'reviews.respond');

        return [
            'rows' => $rows->map(fn ($v) => $this->row($v, $user))->all(),
            'total' => $total,
            'page' => $page,
            'per_page' => self::PER_PAGE,
            'summary' => $this->summary($user),
            'can_respond' => $canRespond,
        ];
    }

    /** Count, average and the spread of ratings across every review the user may see. */
    public function summary(User $user): array
    {
        $counts = $this->scoped($user)->groupBy('v.rating')->selectRaw('v.rating as rating, COUNT(*) as total')->pluck('total', 'rating');
        $total = (int) $counts->sum();
        $sum = $counts->reduce(fn ($carry, $count, $rating) => $carry + $rating * $count, 0);

        return [
            'count' => $total,
            'average' => $total ? round($sum / $total, 1) : null,
            'distribution' => collect(range(5, 1))->mapWithKeys(fn ($r) => [$r => (int) ($counts[$r] ?? 0)])->all(),
            'unanswered' => $this->scoped($user)->whereNull('v.partner_response')->count(),
        ];
    }

    public function respond(User $user, int $id, ?string $response): void
    {
        $v = $this->find($user, $id);
        $this->authorise($user, $v);
        $response = trim((string) $response) ?: null;
        DB::table('partner_reviews')->where('id', $v->id)->update([
            'partner_response' => $response ? mb_substr($response, 0, 2000) : null,
            'responded_by' => $response ? $user->id : null,
            'responded_at' => $response ? now() : null,
            'updated_at' => now(),
        ]);
        ActivityLog::record('partner', $response ? 'review_responded' : 'review_response_removed', ['review' => (int) $v->id]);
    }

    public function report(User $user, int $id, string $reason): void
    {
        $v = $this->find($user, $id);
        $this->authorise($user, $v);
        if ($v->moderation_status !== 'published') {
            throw ValidationException::withMessages(['reason' => 'This review has already been sent to RAVU.']);
        }
        DB::table('partner_reviews')->where('id', $v->id)->where('moderation_status', 'published')->update([
            'moderation_status' => 'reported', 'report_reason' => mb_substr(trim($reason), 0, 1000),
            'reported_by' => $user->id, 'reported_at' => now(), 'updated_at' => now(),
        ]);
        ActivityLog::record('partner', 'review_reported', ['review' => (int) $v->id]);
    }

    private function scoped(User $user): Builder
    {
        $business = $this->transactions->business($user);
        $locations = $this->access->locations($user);

        return DB::table('partner_reviews as v')->where('v.shop_id', $business->id)
            ->where('v.moderation_status', '<>', 'removed')
            ->when($locations !== null, fn (Builder $q) => $q->whereIn('v.shop_location_id', $locations));
    }

    private function find(User $user, int $id): object
    {
        return $this->scoped($user)->where('v.id', $id)->first(['v.*']) ?? throw new NotFoundHttpException;
    }

    private function authorise(User $user, object $v): void
    {
        if (! $this->access->can($user, 'reviews.respond', $v->shop_location_id ? (int) $v->shop_location_id : null)) {
            abort(403, 'You do not have permission to do this.');
        }
    }

    private function row(object $v, User $user): array
    {
        return [
            'id' => (int) $v->id,
            'rating' => (int) $v->rating,
            'body' => $v->body,
            'member' => TransactionService::shortName($v->member_name),
            'offering' => $v->offering_name,
            'location' => $v->location_label,
            'transaction_reference' => $v->transaction_reference,
            'moderation_status' => $v->moderation_status,
            'moderation_label' => self::MODERATION[$v->moderation_status] ?? $v->moderation_status,
            'response' => $v->partner_response,
            'responded_by' => $v->responder_name ? TransactionService::shortName($v->responder_name) : null,
            'responded_at' => TransactionService::iso($v->responded_at),
            'created_at' => TransactionService::iso($v->created_at),
            'can_respond' => $this->access->can($user, 'reviews.respond', $v->shop_location_id ? (int) $v->shop_location_id : null),
        ];
    }
}
