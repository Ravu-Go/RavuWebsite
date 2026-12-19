<?php

namespace App\Services\PartnerWorkspace;

use App\Models\User;
use App\Services\RavuApp\AppDatabase;
use App\Support\AppSchema;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Revenue & Earnings: what RAVU members spent at the business, from real records only. The Overview's
 * Business Performance cards and the Revenue & Earnings page both read this one service, so their
 * numbers always agree.
 *
 * Definitions (also shown in the portal):
 * - A sale counts once it is verified: a product order or service booking for a RAVU member that reached
 *   "completed" (dated by when it was completed), or a benefit redemption the business confirmed (dated
 *   by when it was recorded). Pending, open, cancelled, rejected, declined, failed and no-show orders and
 *   pending, rejected and disputed redemptions never count.
 * - Sales through RAVU: what members paid on those sales, after their discount, less refunds paid on
 *   them. A refund is taken off its own sale once (never off the period total as well), and a fully
 *   refunded sale is left out of every count.
 * - RAVU customers: distinct members with at least one counted sale.
 * - Member savings: the discount actually given on counted orders and bookings plus the saving recorded
 *   on confirmed redemptions.
 * - Transactions: the number of counted sales.
 * - A benefit redemption counts under the branch the member named when they used it. Older redemptions
 *   with no branch are counted only for people who see every branch and not under a branch filter.
 *   Each branch row plus the "no branch" rows adds up to the business total.
 * - Days, weeks and months follow Tanzania time (Africa/Dar_es_Salaam). Money is TZS.
 * - This is money members paid the business, not profit, and RAVU does not hold or pay it out.
 */
class RevenueService
{
    public const TIMEZONE = 'Africa/Dar_es_Salaam';

    public const CHANNELS = ['product_order' => 'Product orders', 'service_booking' => 'Service bookings', 'benefit_redemption' => 'Benefit redemptions'];

    private const MAX_DAYS = 366;

    private const PER_PAGE = 25;

    private ?bool $redemptionBranches = null;

    public function __construct(private PartnerAccess $access, private TransactionService $transactions) {}

    public static function available(): bool
    {
        return TransactionService::available();
    }

    /** Everything the Overview cards and the Revenue & Earnings tabs show for one period. */
    public function summary(User $user, array $filters): array
    {
        $scope = $this->scope($user, $filters);
        $events = $this->events($scope, $scope['start'], $scope['end']);
        $previous = $this->events($scope, $scope['prev_start'], $scope['prev_end']);
        $current = $this->totals($events);
        $before = $this->totals($previous);

        return [
            'period' => [
                'from' => $scope['from']->toDateString(), 'to' => $scope['to']->toDateString(), 'location_id' => $scope['location'],
                'group' => $scope['group'], 'timezone' => self::TIMEZONE,
                'previous' => ['from' => $scope['prev_from']->toDateString(), 'to' => $scope['prev_to']->toDateString()],
            ],
            'branches' => $scope['branches']->map(fn ($b) => ['id' => (int) $b->id, 'label' => $b->label])->values()->all(),
            'redemptions_included' => $scope['redemptions'],
            'summary' => [
                'sales' => $this->major($current['sales']),
                'customers' => $current['customers'],
                'savings' => $this->major($current['savings']),
                'transactions' => $current['transactions'],
                'average_sale' => $current['transactions'] ? $this->major(intdiv($current['sales'], $current['transactions'])) : 0,
                'refunds' => $this->major($current['refunds']),
                'change' => [
                    'sales' => $this->change($current['sales'], $before['sales']),
                    'customers' => $this->change($current['customers'], $before['customers']),
                    'savings' => $this->change($current['savings'], $before['savings']),
                    'transactions' => $this->change($current['transactions'], $before['transactions']),
                ],
            ],
            'series' => $this->series($events, $scope),
            'channels' => collect(self::CHANNELS)
                ->reject(fn ($label, $key) => $key === 'benefit_redemption' && ! $scope['redemptions'])
                ->map(function ($label, $key) use ($events) {
                    $rows = $events->where('channel', $key);

                    return ['key' => $key, 'label' => $label, 'sales' => $this->major($rows->sum('net')), 'transactions' => $rows->count(),
                        'savings' => $this->major($rows->sum('discount'))];
                })->values()->all(),
            'by_branch' => $this->byBranch($events, $scope),
            'customers' => $this->customers($events, $scope),
            'savings' => $this->savings($events),
            'payments' => $this->payments($events),
            'not_counted' => $this->notCounted($scope),
            'recent' => $events->sortByDesc('at')->take(5)->map(fn ($e) => $this->row($e))->values()->all(),
        ];
    }

    /** One page of the counted sales in the period, newest first. */
    public function list(User $user, array $filters): array
    {
        $scope = $this->scope($user, $filters);
        $events = $this->events($scope, $scope['start'], $scope['end'])
            ->when($filters['channel'] ?? null, fn (Collection $c, $channel) => $c->where('channel', $channel))
            ->when(strtoupper(trim((string) ($filters['q'] ?? ''))), fn (Collection $c, string $q) => $c->filter(
                fn ($e) => str_contains(strtoupper((string) $e['reference']), $q) || ($e['member_id'] && str_contains(AppDatabase::ref($e['member_id']), $q))
            ))
            ->sortByDesc('at')->values();
        $page = max(1, (int) ($filters['page'] ?? 1));

        return [
            'rows' => $events->forPage($page, self::PER_PAGE)->map(fn ($e) => $this->row($e))->values()->all(),
            'total' => $events->count(),
            'page' => $page,
            'per_page' => self::PER_PAGE,
        ];
    }

    /** The period's counted sales as a CSV statement the partner can keep or give their accountant. */
    public function statement(User $user, array $filters): array
    {
        $scope = $this->scope($user, $filters);
        $events = $this->events($scope, $scope['start'], $scope['end'])->sortBy('at')->values();
        $lines = [['Date (Tanzania time)', 'Reference', 'Channel', 'Branch', 'Member', 'Price before discount (TZS)', 'Member saving (TZS)', 'Refunded (TZS)', 'Sale (TZS)']];
        foreach ($events as $e) {
            $lines[] = [$e['at']->format('Y-m-d H:i'), $e['reference'], self::CHANNELS[$e['channel']], $e['location_label'] ?? 'No branch',
                $e['member_id'] ? AppDatabase::ref($e['member_id']) : '', $this->major($e['gross']), $this->major($e['discount']), $this->major($e['refunded']), $this->major($e['net'])];
        }
        $totals = $this->totals($events);
        $lines[] = ['Total', '', '', '', $totals['customers'].' customers', '', $this->major($totals['savings']), $this->major($totals['refunds']), $this->major($totals['sales'])];

        $name = 'ravu-statement-'.$scope['from']->toDateString().'-to-'.$scope['to']->toDateString().'.csv';
        $out = fopen('php://temp', 'r+');
        foreach ($lines as $line) {
            fputcsv($out, array_map(fn ($v) => is_string($v) && preg_match('/^[=+\-@]/', $v) ? "'".$v : $v, $line), escape: '');
        }
        rewind($out);

        return [$name, stream_get_contents($out)];
    }

    /* ------------------------------------------------------------------ Scope ------------------------------------------------------------------ */

    private function scope(User $user, array $filters): array
    {
        $business = $this->transactions->business($user);
        $own = $this->access->locations($user);
        $branches = DB::table('shop_locations')->where('shop_id', $business->id)
            ->when($own !== null, fn ($q) => $q->whereIn('id', $own))->orderByDesc('is_primary')->orderBy('label')->get(['id', 'label']);

        $today = CarbonImmutable::now(self::TIMEZONE)->startOfDay();
        $to = isset($filters['to']) ? CarbonImmutable::parse($filters['to'], self::TIMEZONE)->startOfDay() : $today;
        $from = isset($filters['from']) ? CarbonImmutable::parse($filters['from'], self::TIMEZONE)->startOfDay() : $to->subDays(29);
        if ($from->greaterThan($to)) {
            throw ValidationException::withMessages(['from' => 'The start date must be on or before the end date.']);
        }
        $days = (int) $from->diffInDays($to) + 1;
        if ($days > self::MAX_DAYS) {
            throw ValidationException::withMessages(['from' => 'Choose a period of a year or less.']);
        }

        $location = isset($filters['location_id']) ? (int) $filters['location_id'] : null;
        if ($location && ! $branches->contains('id', $location)) {
            throw ValidationException::withMessages(['location_id' => 'Choose one of your branches.']);
        }
        $locations = $location ? [$location] : $own;
        $group = $filters['group'] ?? ($days <= 31 ? 'day' : ($days <= 120 ? 'week' : 'month'));

        return [
            'shop' => (int) $business->id,
            'branches' => $branches,
            'location' => $location,
            'locations' => $locations,
            // Redemptions with a branch follow the branch filter; without the branch column (before API
            // 2026_12_27_000001) they belong only to the whole-business view.
            'redemptions' => $locations === null || $this->redemptionBranches(),
            'from' => $from, 'to' => $to, 'group' => $group,
            'start' => $from->utc(), 'end' => $to->addDay()->utc(),
            'prev_from' => $from->subDays($days), 'prev_to' => $from->subDay(),
            'prev_start' => $from->subDays($days)->utc(), 'prev_end' => $from->utc(),
        ];
    }

    /**
     * Every counted sale whose date falls in [start, end), as plain arrays in minor units. Built from the
     * same rules for every figure, so the cards, the chart, the branches and the statement reconcile.
     */
    private function events(array $scope, CarbonImmutable $start, CarbonImmutable $end): Collection
    {
        $refunds = AppSchema::hasTable('return_requests')
            ? DB::table('return_requests')->where('shop_id', $scope['shop'])->where('refund_status', 'paid')
                ->groupBy('partner_transaction_id')->selectRaw('partner_transaction_id as id, SUM(refund_minor) as total')->pluck('total', 'id')
            : collect();

        $orders = $this->completed($scope)
            ->leftJoin('shop_locations as l', 'l.id', '=', 't.shop_location_id')
            ->leftJoin('users as m', 'm.id', '=', 't.member_id')
            ->whereRaw('COALESCE(done.at, t.updated_at) >= ? AND COALESCE(done.at, t.updated_at) < ?', [$start->format('Y-m-d H:i:s'), $end->format('Y-m-d H:i:s')])
            ->get(['t.id', 't.reference', 't.type', 't.shop_location_id', 'l.label as location_label', 't.member_id', 'm.name as member_name',
                't.gross_minor', 't.discount_minor', 't.total_minor', DB::raw('COALESCE(done.at, t.updated_at) as done_at')])
            ->map(function ($t) use ($refunds) {
                $refunded = min((int) ($refunds[$t->id] ?? 0), (int) $t->total_minor);

                return [
                    'channel' => $t->type, 'id' => (int) $t->id, 'reference' => $t->reference, 'title' => null,
                    'at' => CarbonImmutable::parse($t->done_at, 'UTC')->setTimezone(self::TIMEZONE),
                    'location_id' => $t->shop_location_id ? (int) $t->shop_location_id : null, 'location_label' => $t->location_label,
                    'member_id' => (int) $t->member_id, 'member_name' => $t->member_name,
                    'gross' => (int) $t->gross_minor, 'discount' => (int) $t->discount_minor,
                    'refunded' => $refunded, 'net' => (int) $t->total_minor - $refunded, 'full_refund' => $refunded > 0 && $refunded >= (int) $t->total_minor,
                ];
            })
            // A sale refunded in full is no longer a sale: it leaves every count, and its refund is not taken off twice.
            ->reject(fn ($e) => $e['full_refund']);

        if (! $scope['redemptions'] || ! $this->hasRedemptions()) {
            return $orders->values();
        }

        $minor = fn (string $column) => "COALESCE(r.{$column}_minor, r.{$column} * 100, 0)";
        $branches = $this->redemptionBranches();
        $redemptions = $this->redemptions($scope)->where('r.status', 'confirmed')
            ->where('r.created_at', '>=', $start->format('Y-m-d H:i:s'))->where('r.created_at', '<', $end->format('Y-m-d H:i:s'))
            ->leftJoin('users as m', 'm.id', '=', 'r.user_id')
            ->when($branches, fn ($q) => $q->leftJoin('shop_locations as rl', 'rl.id', '=', 'r.shop_location_id'))
            ->get(['r.id', 'r.user_id', 'r.created_at', 'm.name as member_name', 'o.title', DB::raw($minor('paid_amount').' as paid_minor'), DB::raw($minor('saving_amount').' as saving_minor'),
                DB::raw($branches ? 'r.shop_location_id as location_id' : 'NULL as location_id'), DB::raw($branches ? 'rl.label as location_label' : 'NULL as location_label')])
            ->map(fn ($r) => [
                'channel' => 'benefit_redemption', 'id' => (int) $r->id, 'reference' => 'RDM-'.str_pad((string) $r->id, 6, '0', STR_PAD_LEFT),
                'title' => json_decode((string) $r->title, true)['en'] ?? null,
                'at' => CarbonImmutable::parse($r->created_at, 'UTC')->setTimezone(self::TIMEZONE),
                'location_id' => $r->location_id ? (int) $r->location_id : null, 'location_label' => $r->location_label,
                'member_id' => (int) $r->user_id, 'member_name' => $r->member_name,
                'gross' => (int) $r->paid_minor + (int) $r->saving_minor, 'discount' => (int) $r->saving_minor,
                'refunded' => 0, 'net' => (int) $r->paid_minor, 'full_refund' => false,
            ]);

        return $orders->concat($redemptions)->values();
    }

    /** Completed member orders and bookings the viewer may see, with when each was completed (done.at). */
    private function completed(array $scope): Builder
    {
        $done = DB::table('partner_transaction_events')->where('to_status', 'completed')
            ->whereIn('partner_transaction_id', fn ($q) => $q->select('id')->from('partner_transactions')->where('shop_id', $scope['shop']))
            ->groupBy('partner_transaction_id')->selectRaw('partner_transaction_id as id, MAX(created_at) as at');

        return DB::table('partner_transactions as t')->where('t.shop_id', $scope['shop'])
            ->where('t.status', 'completed')->whereNotNull('t.member_id')
            ->when($scope['locations'] !== null, fn ($q) => $q->whereIn('t.shop_location_id', $scope['locations']))
            ->leftJoinSub($done, 'done', 'done.id', '=', 't.id');
    }

    private function redemptionQuery(int $shop): Builder
    {
        return DB::table('redemptions as r')
            ->join('member_passes as mp', 'mp.id', '=', 'r.member_pass_id')
            ->join('partner_offers as o', 'o.id', '=', 'mp.partner_offer_id')
            ->join(AppSchema::publicTable('partners').' as p', 'p.id', '=', 'o.partner_id')
            ->where('p.shop_id', $shop);
    }

    /** Redemptions the viewer may see: under a branch filter or branch-limited access, only that branch's. */
    private function redemptions(array $scope): Builder
    {
        return $this->redemptionQuery($scope['shop'])
            ->when($scope['locations'] !== null, fn ($q) => $q->whereIn('r.shop_location_id', $scope['locations']));
    }

    /** Whether redemptions record their branch yet (API 2026_12_27_000001). */
    private function redemptionBranches(): bool
    {
        return $this->redemptionBranches ??= AppSchema::hasColumn('redemptions', 'shop_location_id');
    }

    private function hasRedemptions(): bool
    {
        return AppSchema::hasTable('redemptions') && AppSchema::hasTable('member_passes') && AppSchema::hasTable('partner_offers');
    }

    /* ------------------------------------------------------------------ Figures ------------------------------------------------------------------ */

    private function totals(Collection $events): array
    {
        return [
            'sales' => (int) $events->sum('net'),
            'customers' => $events->pluck('member_id')->unique()->count(),
            'savings' => (int) $events->sum('discount'),
            'transactions' => $events->count(),
            'refunds' => (int) $events->sum('refunded'),
        ];
    }

    /** One bar per day, week (Monday start) or month in the period, empty ones included. */
    private function series(Collection $events, array $scope): array
    {
        $group = $scope['group'];
        $cursor = match ($group) {
            'week' => $scope['from']->startOfWeek(CarbonImmutable::MONDAY),
            'month' => $scope['from']->startOfMonth(),
            default => $scope['from'],
        };
        $buckets = [];
        while ($cursor->lessThanOrEqualTo($scope['to'])) {
            $next = match ($group) {
                'week' => $cursor->addWeek(),
                'month' => $cursor->addMonth(),
                default => $cursor->addDay(),
            };
            $first = $cursor->max($scope['from']);
            $last = $next->subDay()->min($scope['to']);
            $rows = $events->filter(fn ($e) => $e['at']->greaterThanOrEqualTo($first) && $e['at']->lessThan($last->addDay()));
            $buckets[] = [
                'key' => $cursor->toDateString(),
                'label' => match ($group) {
                    'week' => $first->format('j M'),
                    'month' => $cursor->format('M Y'),
                    default => $cursor->format('j M'),
                },
                'from' => $first->toDateString(),
                'to' => $last->toDateString(),
                'sales' => $this->major($rows->sum('net')),
                'transactions' => $rows->count(),
                'customers' => $rows->pluck('member_id')->unique()->count(),
            ];
            $cursor = $next;
        }

        return $buckets;
    }

    /** Each visible branch, then sales with no branch, so the rows always add up to the total. */
    private function byBranch(Collection $events, array $scope): array
    {
        $line = fn (string $label, ?int $id, Collection $rows) => ['id' => $id, 'label' => $label, 'sales' => $this->major($rows->sum('net')),
            'transactions' => $rows->count(), 'customers' => $rows->pluck('member_id')->unique()->count()];
        $branches = $scope['location'] ? $scope['branches']->where('id', $scope['location']) : $scope['branches'];
        $rows = $branches->map(fn ($b) => $line($b->label, (int) $b->id, $events->where('location_id', (int) $b->id)))->values();

        $unassigned = $events->whereNull('location_id')->where('channel', '!=', 'benefit_redemption');
        if ($unassigned->isNotEmpty()) {
            $rows->push($line('No branch recorded', null, $unassigned));
        }
        $redemptions = $events->whereNull('location_id')->where('channel', 'benefit_redemption');
        if ($redemptions->isNotEmpty()) {
            $rows->push($line('Benefit redemptions (no branch recorded)', null, $redemptions));
        }

        return $rows->all();
    }

    private function customers(Collection $events, array $scope): array
    {
        $members = $events->groupBy('member_id');
        $ids = $members->keys()->map(fn ($id) => (int) $id)->all();
        $returning = $ids ? $this->seenBefore($scope, $ids) : [];

        return [
            'total' => count($ids),
            'new' => count($ids) - count($returning),
            'returning' => count($returning),
            'repeat' => $members->filter(fn ($rows) => $rows->count() > 1)->count(),
            'average_spend' => count($ids) ? $this->major(intdiv((int) $events->sum('net'), count($ids))) : 0,
            'top' => $members->map(fn ($rows, $id) => [
                'ref' => AppDatabase::ref((int) $id),
                'name' => TransactionService::shortName($rows->first()['member_name']),
                'visits' => $rows->count(),
                'spent' => $this->major($rows->sum('net')),
                'saved' => $this->major($rows->sum('discount')),
                'last' => $rows->max('at')->toIso8601String(),
            ])->sortByDesc('spent')->take(5)->values()->all(),
        ];
    }

    /** Members among $ids who had a counted sale here before the period started. */
    private function seenBefore(array $scope, array $ids): array
    {
        $start = $scope['start']->format('Y-m-d H:i:s');
        $seen = $this->completed($scope)->whereIn('t.member_id', $ids)
            ->whereRaw('COALESCE(done.at, t.updated_at) < ?', [$start])->distinct()->pluck('t.member_id')->map(fn ($id) => (int) $id);
        if ($scope['redemptions'] && $this->hasRedemptions()) {
            $seen = $seen->concat($this->redemptions($scope)->where('r.status', 'confirmed')->whereIn('r.user_id', $ids)
                ->where('r.created_at', '<', $start)->distinct()->pluck('r.user_id')->map(fn ($id) => (int) $id));
        }

        return $seen->unique()->values()->all();
    }

    private function savings(Collection $events): array
    {
        $discounted = $events->where('discount', '>', 0);

        return [
            'total' => $this->major($events->sum('discount')),
            'discounted_sales' => $discounted->count(),
            'average' => $discounted->count() ? $this->major(intdiv((int) $discounted->sum('discount'), $discounted->count())) : 0,
            'members' => $discounted->pluck('member_id')->unique()->count(),
            'benefits' => $events->where('channel', 'benefit_redemption')->groupBy(fn ($e) => $e['title'] ?? 'Benefit')
                ->map(fn ($rows, $title) => ['title' => $title, 'count' => $rows->count(), 'saved' => $this->major($rows->sum('discount'))])
                ->sortByDesc('saved')->take(8)->values()->all(),
        ];
    }

    /**
     * What the business itself recorded as received on the counted orders and bookings, by method. RAVU
     * does not take this money or pay it out; it only shows what the business recorded.
     */
    private function payments(Collection $events): array
    {
        $ids = $events->where('channel', '!=', 'benefit_redemption')->pluck('id')->all();
        if (! $ids) {
            return ['methods' => [], 'received' => 0, 'outstanding' => 0];
        }
        $methods = collect(array_chunk($ids, 500))->flatMap(fn ($chunk) => DB::table('payment_records')->where('status', 'recorded')
            ->whereIn('partner_transaction_id', $chunk)->get(['partner_transaction_id', 'method', 'amount_minor']));
        $paidPer = $methods->groupBy('partner_transaction_id')->map(fn ($rows) => (int) $rows->sum('amount_minor'));
        $outstanding = $events->where('channel', '!=', 'benefit_redemption')
            ->sum(fn ($e) => max(0, $e['net'] + $e['refunded'] - ($paidPer[$e['id']] ?? 0)));

        return [
            'methods' => $methods->groupBy('method')->map(fn ($rows, $method) => ['method' => $method, 'label' => TransactionService::PAYMENT_METHODS[$method] ?? $method,
                'count' => $rows->count(), 'amount' => $this->major($rows->sum('amount_minor'))])->sortByDesc('amount')->values()->all(),
            'received' => $this->major($methods->sum('amount_minor')),
            'outstanding' => $this->major($outstanding),
        ];
    }

    /** How many member orders, bookings and redemptions from the period were left out, and why. */
    private function notCounted(array $scope): array
    {
        $rows = DB::table('partner_transactions as t')->where('t.shop_id', $scope['shop'])->whereNotNull('t.member_id')
            ->where('t.status', '!=', 'completed')
            ->where('t.created_at', '>=', $scope['start']->format('Y-m-d H:i:s'))->where('t.created_at', '<', $scope['end']->format('Y-m-d H:i:s'))
            ->when($scope['locations'] !== null, fn ($q) => $q->whereIn('t.shop_location_id', $scope['locations']))
            ->groupBy('t.status')->selectRaw('t.status as status, COUNT(*) as n')->pluck('n', 'status');
        $redemptions = $scope['redemptions'] && $this->hasRedemptions()
            ? $this->redemptions($scope)->where('r.status', '!=', 'confirmed')
                ->where('r.created_at', '>=', $scope['start']->format('Y-m-d H:i:s'))->where('r.created_at', '<', $scope['end']->format('Y-m-d H:i:s'))
                ->groupBy('r.status')->selectRaw('r.status as status, COUNT(*) as n')->pluck('n', 'status')
            : collect();

        return [
            'open' => (int) $rows->except(ReportService::NOT_COUNTED)->sum(),
            'closed' => (int) $rows->only(ReportService::NOT_COUNTED)->sum(),
            'redemptions_pending' => (int) ($redemptions['pending'] ?? 0),
            'redemptions_disputed' => (int) ($redemptions['disputed'] ?? 0),
            'redemptions_rejected' => (int) ($redemptions['rejected'] ?? 0),
        ];
    }

    private function row(array $e): array
    {
        return [
            'key' => $e['channel'].'-'.$e['id'],
            'id' => $e['id'],
            'reference' => $e['reference'],
            'channel' => $e['channel'],
            'channel_label' => self::CHANNELS[$e['channel']],
            'title' => $e['title'],
            'location' => $e['location_id'] ? ['id' => $e['location_id'], 'label' => $e['location_label']] : null,
            'member' => ['ref' => AppDatabase::ref($e['member_id']), 'name' => TransactionService::shortName($e['member_name'])],
            'gross' => $this->major($e['gross']),
            'discount' => $this->major($e['discount']),
            'refunded' => $this->major($e['refunded']),
            'sale' => $this->major($e['net']),
            'at' => $e['at']->toIso8601String(),
        ];
    }

    /** Percent change against the previous period, only when there is something to compare with. */
    private function change(int $now, int $before): ?float
    {
        return $before > 0 ? round(($now - $before) / $before * 100, 1) : null;
    }

    private function major(mixed $minor): int
    {
        return (int) round(((int) $minor) / 100);
    }
}
