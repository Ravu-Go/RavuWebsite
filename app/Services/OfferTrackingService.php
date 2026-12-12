<?php

namespace App\Services;

use App\Models\Offering;
use App\Models\OfferRequest;
use App\Support\AppSchema;
use App\Support\DiscountCalculator;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Offer tracking and reconciliation from the RAVU app's own tables (read-only).
 *
 * A redemption belongs to the offer of the member pass it used (redemptions → member_passes →
 * partner_offers). Amounts are TZS minor units (scale 100) as the app stores them, falling back to the
 * older whole-shilling columns for rows written before minor units existed. Only confirmed redemptions
 * count as confirmed savings, as in the admin console.
 */
class OfferTrackingService
{
    public const REDEMPTION_STATUSES = ['pending', 'confirmed', 'rejected', 'disputed'];

    /** Requests for one business, newest first, each with where it stands and its offer's redemptions. */
    public function forBusiness(int $shopId): array
    {
        // A withdrawn request is one the partner deleted: the app keeps it, the partner's lists do not show it.
        $requests = OfferRequest::where('shop_id', $shopId)->where('status', '!=', OfferRequest::WITHDRAWN)->latest('id')->limit(50)->get();
        $progress = $requests->mapWithKeys(fn (OfferRequest $r) => [$r->id => $r->progress()]);
        $stats = $this->statsByOffer($progress->pluck('offer_id')->filter()->values()->all());
        $actions = OfferRequest::lastStatusActions($requests->modelKeys());
        // Once a member has taken a pass the offer's terms are kept: it can no longer be edited or deleted.
        $offerIds = $progress->pluck('offer_id')->filter()->values()->all();
        $used = $offerIds ? DB::table('member_passes')->whereIn('partner_offer_id', $offerIds)->distinct()->pluck('partner_offer_id')->map(fn ($id) => (int) $id)->all() : [];
        $targeting = app(DiscountTargeting::class);
        $offerings = Offering::available() ? Offering::where('shop_id', $shopId)->active()->orderBy('name')->get()->keyBy('id') : collect();

        return $requests->map(fn (OfferRequest $r) => $this->requestRow($r, $progress[$r->id], $stats) + [
            'used' => in_array($progress[$r->id]['offer_id'], $used, true),
            'eligible_plans' => $r->eligible_plans ?? [],
            'vehicle_types' => $r->vehicle_types ?? [],
            'discount' => $this->discountView($r),
            // What the discount covers now, with member prices worked out here for offerings with a fixed price.
            'targets' => $targeting->covered($r->targeting(), $offerings)->take(50)->map(fn (Offering $o) => [
                'id' => $o->id, 'name' => $o->name, 'price_label' => $o->priceLabel(), 'review_status' => $o->review_status,
                'preview' => DiscountCalculator::apply($o->knownPrice(), $r->targeting()),
            ])->values()->all(),
            // A paused offer is the partner's to resume only if the partner paused it; otherwise RAVU did.
            'paused_by' => $progress[$r->id]['state'] === 'paused' ? (($actions[$r->id] ?? null) === 'offer_paused' ? 'partner' : 'ravu') : null,
        ])->values()->all();
    }

    /**
     * Everything the Super Admin reconciles: every request, every offer with its code, redemption counts and
     * amounts, and totals, optionally within a date range (by redemption date).
     */
    public function admin(?CarbonImmutable $from = null, ?CarbonImmutable $to = null, ?string $search = null): array
    {
        $requests = OfferRequest::query()->with('business:id,name')->latest('id')->limit(200)->get();
        $progress = $requests->mapWithKeys(fn (OfferRequest $r) => [$r->id => $r->progress()]);

        $offers = DB::table('partner_offers')
            ->leftJoin(AppSchema::publicTable('partners').' as partners', 'partners.id', '=', 'partner_offers.partner_id')
            ->leftJoin('shops', 'shops.id', '=', 'partners.shop_id')
            ->when($search, function (Builder $q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(fn (Builder $w) => $w->whereRaw('LOWER(partner_offers.discount_code) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(partners.name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(shops.name) LIKE ?', [$like]));
            })
            ->orderByDesc('partner_offers.starts_at')->orderByDesc('partner_offers.id')->limit(500)
            ->get(['partner_offers.id', 'partner_offers.title', 'partner_offers.discount_code', 'partner_offers.discount_percent', 'partner_offers.status',
                'partner_offers.starts_at', 'partner_offers.ends_at', 'partner_offers.redemption_limit', 'partners.name as partner_name', 'shops.name as shop_name']);
        $stats = $this->statsByOffer($offers->pluck('id')->all(), $from, $to);

        $rows = $offers->map(fn (object $o) => [
            'id' => (int) $o->id,
            'code' => $o->discount_code,
            'percent' => $o->discount_percent === null ? null : (int) $o->discount_percent,
            'title' => $this->english($o->title),
            'business' => $o->shop_name ?: $o->partner_name,
            'state' => $this->offerState($o->status, $o->ends_at),
            'starts_at' => CarbonImmutable::parse($o->starts_at)->toIso8601String(),
            'ends_at' => CarbonImmutable::parse($o->ends_at)->toIso8601String(),
            'redemption_limit' => $o->redemption_limit === null ? null : (int) $o->redemption_limit,
            'redemptions' => $stats[$o->id] ?? $this->emptyStats(),
        ])->values();

        return [
            'requests' => $requests->map(fn (OfferRequest $r) => $this->requestRow($r, $progress[$r->id], [], true))->values()->all(),
            'offers' => $rows->all(),
            'totals' => $this->totals($rows),
            'summary' => [
                // Offers go live on submit, so this counts any request not yet backed by a live offer.
                'awaiting_review' => $requests->filter(fn (OfferRequest $r) => ! in_array($progress[$r->id]['state'], ['live', 'paused', 'disabled', 'ended', 'withdrawn'], true))->count(),
                'live' => $rows->where('state', 'live')->count(),
                'with_code' => $rows->whereNotNull('code')->count(),
            ],
        ];
    }

    /** One row per redemption, for the reconciliation export. */
    public function redemptionRows(?CarbonImmutable $from = null, ?CarbonImmutable $to = null): Collection
    {
        return $this->redemptions($from, $to)
            ->join('partner_offers', 'partner_offers.id', '=', 'member_passes.partner_offer_id')
            ->leftJoin(AppSchema::publicTable('partners').' as partners', 'partners.id', '=', 'partner_offers.partner_id')
            ->leftJoin('shops', 'shops.id', '=', 'partners.shop_id')
            ->orderBy('redemptions.created_at')->orderBy('redemptions.id')
            ->get(['redemptions.id', 'redemptions.created_at', 'redemptions.status', 'redemptions.user_id', 'partner_offers.id as offer_id',
                'partner_offers.discount_code', 'partner_offers.discount_percent', 'partner_offers.title', 'partners.name as partner_name', 'shops.name as shop_name',
                DB::raw($this->minor('quoted_amount').' as quoted_minor'), DB::raw($this->minor('paid_amount').' as paid_minor'),
                DB::raw($this->minor('saving_amount').' as saving_minor')]);
    }

    /** The discount's value and targeting as the portal shows them. */
    private function discountView(OfferRequest $r): array
    {
        $t = $r->targeting();

        return [
            'type' => $t['discount_type'], 'percent' => $t['discount_percent'], 'amount_tzs' => $t['discount_amount_tzs'],
            'label' => DiscountCalculator::label($t), 'target_type' => $t['target_type'],
            'target_offering_ids' => $t['target_offering_ids'] ?? [], 'target_category' => $t['target_category'],
            'excluded_offering_ids' => $t['excluded_offering_ids'] ?? [], 'location_ids' => $t['location_ids'] ?? [],
            'min_purchase_tzs' => $t['min_purchase_tzs'], 'max_discount_tzs' => $t['max_discount_tzs'],
        ];
    }

    private function requestRow(OfferRequest $r, array $progress, array $stats, bool $admin = false): array
    {
        return [
            'id' => $r->id,
            'code' => $r->discount_code,
            'percent' => $r->discount_percent,
            'title' => $r->title,
            'terms' => $r->terms,
            'audience' => $r->audience,
            'starts_at' => $r->starts_at?->toIso8601String(),
            'ends_at' => $r->ends_at?->toIso8601String(),
            'redemption_limit' => $r->redemption_limit,
            'state' => $progress['state'],
            'decline_reason' => $r->decline_reason,
            'submitted_at' => $r->created_at?->toIso8601String(),
            'redemptions' => $progress['offer_id'] ? ($stats[$progress['offer_id']] ?? $this->emptyStats()) : null,
        ] + ($admin ? ['business' => $r->business?->name, 'offer_id' => $progress['offer_id']] : []);
    }

    /** @return array<int, array> per offer id */
    private function statsByOffer(array $offerIds, ?CarbonImmutable $from = null, ?CarbonImmutable $to = null): array
    {
        if ($offerIds === []) {
            return [];
        }
        $rows = $this->redemptions($from, $to)
            ->whereIn('member_passes.partner_offer_id', $offerIds)
            ->groupBy('member_passes.partner_offer_id', 'redemptions.status')
            ->get(['member_passes.partner_offer_id as offer_id', 'redemptions.status', DB::raw('COUNT(*) as n'),
                DB::raw('SUM('.$this->minor('quoted_amount').') as quoted'), DB::raw('SUM('.$this->minor('paid_amount').') as paid'),
                DB::raw('SUM('.$this->minor('saving_amount').') as saving')]);

        $stats = [];
        foreach ($rows as $row) {
            $s = $stats[$row->offer_id] ??= $this->emptyStats();
            $s['counts'][$row->status] = (int) $row->n;
            $s['counts']['total'] += (int) $row->n;
            // Confirmed money is what was actually saved; everything else is still a claim.
            $key = $row->status === 'confirmed' ? 'confirmed' : 'claimed';
            $s[$key]['quoted_minor'] += (int) $row->quoted;
            $s[$key]['paid_minor'] += (int) $row->paid;
            $s[$key]['saving_minor'] += (int) $row->saving;
            $stats[$row->offer_id] = $s;
        }

        return $stats;
    }

    private function redemptions(?CarbonImmutable $from, ?CarbonImmutable $to): Builder
    {
        return DB::table('redemptions')
            ->join('member_passes', 'member_passes.id', '=', 'redemptions.member_pass_id')
            ->when($from, fn (Builder $q) => $q->where('redemptions.created_at', '>=', $from))
            ->when($to, fn (Builder $q) => $q->where('redemptions.created_at', '<', $to));
    }

    private function emptyStats(): array
    {
        $money = ['quoted_minor' => 0, 'paid_minor' => 0, 'saving_minor' => 0];

        return ['counts' => array_fill_keys(self::REDEMPTION_STATUSES, 0) + ['total' => 0], 'confirmed' => $money, 'claimed' => $money];
    }

    private function totals(Collection $rows): array
    {
        $total = $this->emptyStats();
        foreach ($rows as $row) {
            foreach ($row['redemptions']['counts'] as $status => $n) {
                $total['counts'][$status] += $n;
            }
            foreach (['confirmed', 'claimed'] as $kind) {
                foreach ($row['redemptions'][$kind] as $field => $amount) {
                    $total[$kind][$field] += $amount;
                }
            }
        }

        return $total;
    }

    private function minor(string $column): string
    {
        return "COALESCE(redemptions.{$column}_minor, redemptions.{$column} * 100, 0)";
    }

    private function offerState(string $status, string $endsAt): string
    {
        return match (true) {
            $status === 'deleted' => 'deleted',
            $status === 'disabled' => 'disabled',
            $status === 'paused' => 'paused',
            $status === 'published' && now()->greaterThanOrEqualTo(CarbonImmutable::parse($endsAt)) => 'ended',
            $status === 'published' => 'live',
            default => 'draft',
        };
    }

    private function english(?string $json): string
    {
        $value = json_decode((string) $json, true);

        return (string) ($value['en'] ?? '');
    }
}
