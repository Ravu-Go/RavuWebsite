<?php

namespace App\Services\PartnerWorkspace;

use App\Models\User;
use App\Services\RavuApp\AppDatabase;
use App\Support\AppSchema;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Customers: RAVU members who have bought, booked or used a benefit at this business. Built from what
 * happened (transactions and redemptions), never from a separate list, and shown with privacy in mind:
 * a short name and Member ID, no phone, email or address.
 *
 * Definitions, also shown in the portal:
 * - Visits: orders and bookings that were not rejected, cancelled, declined or failed, plus confirmed
 *   benefit redemptions.
 * - Spent with you: payments recorded on their orders and bookings, less refunds recorded.
 * - Saved with RAVU: the discount on their confirmed benefit redemptions.
 * Branch staff see only their branches' orders and bookings; redemptions are business-wide, so only
 * people who see every branch see them.
 */
class CustomerService
{
    public const PER_PAGE = 25;

    public const SEGMENTS = ['all', 'returning', 'new', 'lapsed'];

    private const NOT_A_VISIT = ['rejected', 'cancelled', 'declined', 'failed', 'no_show'];

    public function __construct(private PartnerAccess $access, private TransactionService $transactions) {}

    public static function available(): bool
    {
        return TransactionService::available();
    }

    public function list(User $user, array $filters): array
    {
        $customers = $this->aggregate($user);
        $now = CarbonImmutable::now();

        $customers = $customers->filter(fn ($c) => match ($filters['segment'] ?? 'all') {
            'returning' => $c['visits'] >= 2,
            'new' => $c['first_at'] && CarbonImmutable::parse($c['first_at'])->greaterThan($now->subDays(30)),
            'lapsed' => $c['last_at'] && CarbonImmutable::parse($c['last_at'])->lessThan($now->subDays(90)),
            default => true,
        });

        if ($search = trim((string) ($filters['q'] ?? ''))) {
            $memberId = AppDatabase::idFromRef($search);
            $needle = mb_strtolower($search);
            $customers = $customers->filter(fn ($c) => $c['id'] === $memberId || str_contains(mb_strtolower($c['full_name']), $needle));
        }

        $sort = $filters['sort'] ?? 'recent';
        $customers = match ($sort) {
            'spent' => $customers->sortByDesc('spent'),
            'visits' => $customers->sortByDesc('visits'),
            default => $customers->sortByDesc('last_at'),
        };

        $page = max(1, (int) ($filters['page'] ?? 1));
        $total = $customers->count();

        return [
            'rows' => $customers->forPage($page, self::PER_PAGE)->map(fn ($c) => $this->present($c))->values()->all(),
            'total' => $total,
            'page' => $page,
            'per_page' => self::PER_PAGE,
        ];
    }

    /** Headline counts for the page and the Overview. */
    public function summary(User $user): array
    {
        $customers = $this->aggregate($user);
        $now = CarbonImmutable::now();

        return [
            'total' => $customers->count(),
            'returning' => $customers->where('visits', '>=', 2)->count(),
            'new_30_days' => $customers->filter(fn ($c) => $c['first_at'] && CarbonImmutable::parse($c['first_at'])->greaterThan($now->subDays(30)))->count(),
        ];
    }

    public function show(User $user, string $ref): array
    {
        $id = AppDatabase::idFromRef($ref) ?? throw new NotFoundHttpException;
        $customer = $this->aggregate($user, $id)->first() ?? throw new NotFoundHttpException;
        $business = $this->transactions->business($user);
        $locations = $this->access->locations($user);

        $history = DB::table('partner_transactions as t')
            ->leftJoin('shop_locations as l', 'l.id', '=', 't.shop_location_id')
            ->where('t.shop_id', $business->id)->where('t.member_id', $id)
            ->when($locations !== null, fn ($q) => $q->whereIn('t.shop_location_id', $locations))
            ->orderByDesc('t.created_at')->limit(15)
            ->get(['t.id', 't.reference', 't.type', 't.status', 't.total_minor', 't.created_at', 'l.label as location_label'])
            ->map(fn ($t) => [
                'id' => (int) $t->id,
                'reference' => $t->reference,
                'type' => $t->type,
                'status' => $t->status,
                'status_label' => TransactionWorkflow::statuses($t->type)[$t->status] ?? $t->status,
                'total' => intdiv((int) $t->total_minor, 100),
                'location' => $t->location_label,
                'at' => TransactionService::iso($t->created_at),
            ])->all();

        return $this->present($customer) + ['history' => $history];
    }

    /**
     * One entry per member, keyed by member id. With $memberId, only that member.
     *
     * @return Collection<int, array>
     */
    private function aggregate(User $user, ?int $memberId = null): Collection
    {
        $business = $this->transactions->business($user);
        $locations = $this->access->locations($user);
        $customers = [];
        $blank = fn (int $id) => ['id' => $id, 'full_name' => '', 'orders' => 0, 'bookings' => 0, 'redemptions' => 0, 'visits' => 0,
            'paid_minor' => 0, 'refunded_minor' => 0, 'saved_minor' => 0, 'first_at' => null, 'last_at' => null, 'last_branch' => null];
        $seen = function (array &$c, ?string $at) {
            if (! $at) {
                return;
            }
            $iso = CarbonImmutable::parse($at, 'UTC')->toIso8601String();
            $c['first_at'] = $c['first_at'] && $c['first_at'] < $iso ? $c['first_at'] : $iso;
            $c['last_at'] = $c['last_at'] && $c['last_at'] > $iso ? $c['last_at'] : $iso;
        };

        $scoped = fn () => DB::table('partner_transactions as t')->where('t.shop_id', $business->id)->whereNotNull('t.member_id')
            ->when($memberId, fn ($q) => $q->where('t.member_id', $memberId))
            ->when($locations !== null, fn ($q) => $q->whereIn('t.shop_location_id', $locations));

        $visits = $scoped()->whereNotIn('t.status', self::NOT_A_VISIT)->groupBy('t.member_id', 't.type')
            ->get(['t.member_id', 't.type', DB::raw('COUNT(*) as n'), DB::raw('MIN(t.created_at) as first_at'), DB::raw('MAX(t.created_at) as last_at')]);
        foreach ($visits as $row) {
            $c = $customers[$row->member_id] ?? $blank((int) $row->member_id);
            $c[$row->type === 'service_booking' ? 'bookings' : 'orders'] += (int) $row->n;
            $c['visits'] += (int) $row->n;
            $seen($c, $row->first_at);
            $seen($c, $row->last_at);
            $customers[$row->member_id] = $c;
        }

        $paid = $scoped()->join('payment_records as p', 'p.partner_transaction_id', '=', 't.id')->where('p.status', 'recorded')
            ->groupBy('t.member_id')->selectRaw('t.member_id as member_id, SUM(p.amount_minor) as total')->pluck('total', 'member_id');
        $refunded = AppSchema::hasTable('return_requests')
            ? $scoped()->join('return_requests as r', 'r.partner_transaction_id', '=', 't.id')->where('r.refund_status', 'paid')
                ->groupBy('t.member_id')->selectRaw('t.member_id as member_id, SUM(r.refund_minor) as total')->pluck('total', 'member_id')
            : collect();
        foreach ($customers as $id => $c) {
            $customers[$id]['paid_minor'] = (int) ($paid[$id] ?? 0);
            $customers[$id]['refunded_minor'] = (int) ($refunded[$id] ?? 0);
        }

        // The branch of their latest order or booking.
        if ($customers) {
            $latest = $scoped()->join('shop_locations as l', 'l.id', '=', 't.shop_location_id')
                ->whereIn('t.member_id', array_keys($customers))->orderBy('t.created_at')->get(['t.member_id', 'l.label']);
            foreach ($latest as $row) {
                $customers[$row->member_id]['last_branch'] = $row->label;
            }
        }

        // Benefit redemptions are business-wide: only for people who see every branch.
        if ($locations === null && AppSchema::hasTable('redemptions') && AppSchema::hasTable('member_passes') && AppSchema::hasTable('partner_offers')) {
            $saving = 'COALESCE(r.saving_amount_minor, r.saving_amount * 100, 0)';
            $rows = DB::table('redemptions as r')
                ->join('member_passes as mp', 'mp.id', '=', 'r.member_pass_id')
                ->join('partner_offers as o', 'o.id', '=', 'mp.partner_offer_id')
                ->join(AppSchema::publicTable('partners').' as p', 'p.id', '=', 'o.partner_id')
                ->where('p.shop_id', $business->id)->where('r.status', 'confirmed')->whereNotNull('r.user_id')
                ->when($memberId, fn ($q) => $q->where('r.user_id', $memberId))
                ->groupBy('r.user_id')
                ->get(['r.user_id', DB::raw('COUNT(*) as n'), DB::raw("SUM($saving) as saved"), DB::raw('MIN(r.created_at) as first_at'), DB::raw('MAX(r.created_at) as last_at')]);
            foreach ($rows as $row) {
                $c = $customers[$row->user_id] ?? $blank((int) $row->user_id);
                $c['redemptions'] = (int) $row->n;
                $c['visits'] += (int) $row->n;
                $c['saved_minor'] = (int) $row->saved;
                $seen($c, $row->first_at);
                $seen($c, $row->last_at);
                $customers[$row->user_id] = $c;
            }
        }

        if ($customers) {
            $names = DB::table('users')->whereIn('id', array_keys($customers))->pluck('name', 'id');
            foreach ($customers as $id => $c) {
                $customers[$id]['full_name'] = (string) ($names[$id] ?? '');
            }
        }

        return collect($customers)->map(fn ($c) => $c + ['spent' => max(0, $c['paid_minor'] - $c['refunded_minor'])]);
    }

    private function present(array $c): array
    {
        return [
            'ref' => AppDatabase::ref($c['id']),
            'name' => TransactionService::shortName($c['full_name']),
            'orders' => $c['orders'],
            'bookings' => $c['bookings'],
            'redemptions' => $c['redemptions'],
            'visits' => $c['visits'],
            'spent' => intdiv($c['spent'], 100),
            'saved' => intdiv($c['saved_minor'], 100),
            'first_at' => $c['first_at'],
            'last_at' => $c['last_at'],
            'last_branch' => $c['last_branch'],
        ];
    }
}
