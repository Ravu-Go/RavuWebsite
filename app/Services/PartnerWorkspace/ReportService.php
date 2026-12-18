<?php

namespace App\Services\PartnerWorkspace;

use App\Models\User;
use App\Support\AppSchema;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Reports: what happened at the business over a period, from real records only. Orders, bookings and
 * benefit redemptions are kept apart and never added into one "sales" number.
 *
 * Definitions (also shown in the portal):
 * - Orders and bookings count those placed in the period. Rejected, declined, cancelled, failed and
 *   no-show ones are "closed without a sale" and are left out of every value below.
 * - Order value: what members were charged (after discounts) on counted orders and bookings.
 * - Discounts: the discount given on those orders and bookings.
 * - Payments recorded: money recorded as received on orders and bookings placed in the period,
 *   voided entries excluded. Accepting or completing does not count as paid.
 * - Outstanding: order value not yet recorded as received, per order, never below zero.
 * - Refunds: refunds recorded as paid in the period.
 * - Benefit redemptions: confirmed in the period; the bill members paid and what they saved. These
 *   are business-wide, so only people who see every branch see them, and not under a branch filter.
 */
class ReportService
{
    public const NOT_COUNTED = ['rejected', 'cancelled', 'declined', 'failed', 'no_show'];

    private const MAX_DAYS = 366;

    public function __construct(private PartnerAccess $access, private TransactionService $transactions) {}

    public static function available(): bool
    {
        return TransactionService::available();
    }

    public function report(User $user, array $filters): array
    {
        $business = $this->transactions->business($user);
        $own = $this->access->locations($user);
        $branches = DB::table('shop_locations')->where('shop_id', $business->id)
            ->when($own !== null, fn ($q) => $q->whereIn('id', $own))->orderByDesc('is_primary')->orderBy('label')->get(['id', 'label']);

        $tz = config('app.timezone');
        $to = isset($filters['to']) ? CarbonImmutable::parse($filters['to'], $tz) : CarbonImmutable::now($tz);
        $from = isset($filters['from']) ? CarbonImmutable::parse($filters['from'], $tz) : $to->subDays(29);
        if ($from->greaterThan($to)) {
            throw ValidationException::withMessages(['from' => 'The start date must be on or before the end date.']);
        }
        if ($from->diffInDays($to) >= self::MAX_DAYS) {
            throw ValidationException::withMessages(['from' => 'Choose a period of a year or less.']);
        }
        $start = $from->startOfDay()->utc();
        $end = $to->endOfDay()->utc();

        $location = isset($filters['location_id']) ? (int) $filters['location_id'] : null;
        if ($location && ! $branches->contains('id', $location)) {
            throw ValidationException::withMessages(['location_id' => 'Choose one of your branches.']);
        }
        $locations = $location ? [$location] : $own;

        // Transactions this person may see, placed in the period.
        $placed = fn (): Builder => DB::table('partner_transactions as t')->where('t.shop_id', $business->id)
            ->whereBetween('t.created_at', [$start, $end])
            ->when($locations !== null, fn ($q) => $q->whereIn('t.shop_location_id', $locations));
        $counted = fn (): Builder => $placed()->whereNotIn('t.status', self::NOT_COUNTED);

        $paidPer = DB::table('payment_records')->where('status', 'recorded')->groupBy('partner_transaction_id')
            ->selectRaw('partner_transaction_id, SUM(amount_minor) as paid');

        $money = $counted()->leftJoinSub($paidPer, 'pp', 'pp.partner_transaction_id', '=', 't.id')
            ->selectRaw('COUNT(*) as n, COALESCE(SUM(t.gross_minor), 0) as gross, COALESCE(SUM(t.discount_minor), 0) as discount, COALESCE(SUM(t.total_minor), 0) as value')
            ->selectRaw('COALESCE(SUM(CASE WHEN t.total_minor > COALESCE(pp.paid, 0) THEN t.total_minor - COALESCE(pp.paid, 0) ELSE 0 END), 0) as outstanding')
            ->first();
        $paid = (int) $placed()->join('payment_records as p', 'p.partner_transaction_id', '=', 't.id')->where('p.status', 'recorded')->sum('p.amount_minor');
        $refunded = $this->refunds($business->id, $locations, $start, $end);

        return [
            'period' => ['from' => $from->toDateString(), 'to' => $to->toDateString(), 'location_id' => $location],
            'branches' => $branches->map(fn ($b) => ['id' => (int) $b->id, 'label' => $b->label])->values()->all(),
            'money' => [
                'gross' => $this->major($money->gross),
                'discounts' => $this->major($money->discount),
                'value' => $this->major($money->value),
                'paid' => $this->major($paid),
                'outstanding' => $this->major($money->outstanding),
                'refunds' => $this->major($refunded),
                'net_received' => $this->major($paid - $refunded),
            ],
            'orders' => $this->activity($placed, 'product_order'),
            'bookings' => $this->activity($placed, 'service_booking'),
            'payments_by_method' => $placed()->join('payment_records as p', 'p.partner_transaction_id', '=', 't.id')->where('p.status', 'recorded')
                ->groupBy('p.method')->selectRaw('p.method as method, COUNT(*) as n, SUM(p.amount_minor) as total')->orderByDesc('total')->get()
                ->map(fn ($r) => ['method' => $r->method, 'label' => TransactionService::PAYMENT_METHODS[$r->method] ?? $r->method, 'count' => (int) $r->n, 'amount' => $this->major($r->total)])
                ->values()->all(),
            'products' => $counted()->where('t.type', 'product_order')->join('order_items as i', 'i.partner_transaction_id', '=', 't.id')
                ->groupBy('i.name')->selectRaw('i.name as name, SUM(i.quantity) as qty, SUM(i.line_total_minor) as total')
                ->orderByDesc('total')->limit(10)->get()
                ->map(fn ($r) => ['name' => $r->name, 'quantity' => (int) $r->qty, 'value' => $this->major($r->total)])->values()->all(),
            'services' => $counted()->where('t.type', 'service_booking')->join('service_bookings as b', 'b.partner_transaction_id', '=', 't.id')
                ->groupBy('b.offering_name')
                ->selectRaw("b.offering_name as name, COUNT(*) as n, SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) as done, SUM(t.total_minor) as total")
                ->orderByDesc('n')->limit(10)->get()
                ->map(fn ($r) => ['name' => $r->name, 'bookings' => (int) $r->n, 'completed' => (int) $r->done, 'value' => $this->major($r->total)])->values()->all(),
            'by_branch' => $location || $branches->count() < 2 ? [] : $this->byBranch($counted, $placed, $branches),
            'returns' => $this->returns($business->id, $locations, $start, $end),
            'reviews' => $this->reviews($business->id, $locations, $start, $end),
            'redemptions' => $locations === null ? $this->redemptions($business->id, $start, $end) : null,
        ];
    }

    private function activity(\Closure $placed, string $type): array
    {
        $rows = $placed()->where('t.type', $type)->groupBy('t.status')->selectRaw('t.status as status, COUNT(*) as n, SUM(t.total_minor) as total')->get();
        $done = $rows->firstWhere('status', 'completed');
        $closed = $rows->whereIn('status', self::NOT_COUNTED);

        return [
            'placed' => (int) $rows->sum('n'),
            'completed' => (int) ($done->n ?? 0),
            'open' => (int) $rows->whereNotIn('status', [...self::NOT_COUNTED, 'completed'])->sum('n'),
            'closed' => (int) $closed->sum('n'),
            'value' => $this->major($rows->whereNotIn('status', self::NOT_COUNTED)->sum('total')),
            'completed_value' => $this->major($done->total ?? 0),
        ];
    }

    private function byBranch(\Closure $counted, \Closure $placed, $branches): array
    {
        $values = $counted()->groupBy('t.shop_location_id')
            ->selectRaw("t.shop_location_id as id, SUM(CASE WHEN t.type = 'product_order' THEN 1 ELSE 0 END) as orders, SUM(CASE WHEN t.type = 'service_booking' THEN 1 ELSE 0 END) as bookings, SUM(t.total_minor) as total")
            ->get()->keyBy('id');
        $paid = $placed()->join('payment_records as p', 'p.partner_transaction_id', '=', 't.id')->where('p.status', 'recorded')
            ->groupBy('t.shop_location_id')->selectRaw('t.shop_location_id as id, SUM(p.amount_minor) as total')->pluck('total', 'id');

        return $branches->map(fn ($b) => [
            'id' => (int) $b->id,
            'label' => $b->label,
            'orders' => (int) ($values[$b->id]->orders ?? 0),
            'bookings' => (int) ($values[$b->id]->bookings ?? 0),
            'value' => $this->major($values[$b->id]->total ?? 0),
            'paid' => $this->major($paid[$b->id] ?? 0),
        ])->values()->all();
    }

    private function refunds(int $shopId, ?array $locations, $start, $end): int
    {
        if (! AppSchema::hasTable('return_requests')) {
            return 0;
        }

        return (int) DB::table('return_requests as r')->join('partner_transactions as t', 't.id', '=', 'r.partner_transaction_id')
            ->where('r.shop_id', $shopId)->where('r.refund_status', 'paid')->whereBetween('r.refunded_at', [$start, $end])
            ->when($locations !== null, fn ($q) => $q->whereIn('t.shop_location_id', $locations))
            ->sum('r.refund_minor');
    }

    private function returns(int $shopId, ?array $locations, $start, $end): ?array
    {
        if (! AppSchema::hasTable('return_requests')) {
            return null;
        }
        $rows = DB::table('return_requests as r')->join('partner_transactions as t', 't.id', '=', 'r.partner_transaction_id')
            ->where('r.shop_id', $shopId)->whereBetween('r.created_at', [$start, $end])
            ->when($locations !== null, fn ($q) => $q->whereIn('t.shop_location_id', $locations))
            ->groupBy('r.status')->selectRaw('r.status as status, COUNT(*) as n')->pluck('n', 'status');

        return [
            'requests' => (int) $rows->sum(),
            'approved' => (int) ($rows['approved'] ?? 0),
            'rejected' => (int) ($rows['rejected'] ?? 0),
            'open' => (int) collect(['submitted', 'under_review', 'info_requested'])->sum(fn ($s) => $rows[$s] ?? 0),
        ];
    }

    private function reviews(int $shopId, ?array $locations, $start, $end): ?array
    {
        if (! AppSchema::hasTable('partner_reviews')) {
            return null;
        }
        $row = DB::table('partner_reviews')->where('shop_id', $shopId)->where('moderation_status', 'published')
            ->whereBetween('created_at', [$start, $end])
            ->when($locations !== null, fn ($q) => $q->whereIn('shop_location_id', $locations))
            ->selectRaw('COUNT(*) as n, AVG(rating) as avg, SUM(CASE WHEN partner_response IS NOT NULL THEN 1 ELSE 0 END) as answered')->first();

        return ['count' => (int) $row->n, 'average' => $row->n ? round((float) $row->avg, 1) : null, 'answered' => (int) $row->answered];
    }

    private function redemptions(int $shopId, $start, $end): ?array
    {
        if (! AppSchema::hasTable('redemptions') || ! AppSchema::hasTable('member_passes') || ! AppSchema::hasTable('partner_offers')) {
            return null;
        }
        $row = DB::table('redemptions as r')
            ->join('member_passes as mp', 'mp.id', '=', 'r.member_pass_id')
            ->join('partner_offers as o', 'o.id', '=', 'mp.partner_offer_id')
            ->join(AppSchema::publicTable('partners').' as p', 'p.id', '=', 'o.partner_id')
            ->where('p.shop_id', $shopId)->where('r.status', 'confirmed')->whereBetween('r.created_at', [$start, $end])
            ->selectRaw('COUNT(*) as n, COALESCE(SUM(COALESCE(r.paid_amount_minor, r.paid_amount * 100, 0)), 0) as paid, COALESCE(SUM(COALESCE(r.saving_amount_minor, r.saving_amount * 100, 0)), 0) as saved')
            ->first();

        return ['count' => (int) $row->n, 'paid' => $this->major($row->paid), 'saved' => $this->major($row->saved)];
    }

    /** Whole shillings for the portal; money is stored in minor units. */
    private function major(mixed $minor): int
    {
        return (int) round(((int) $minor) / 100);
    }
}
