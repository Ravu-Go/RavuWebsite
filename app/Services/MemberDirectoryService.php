<?php

namespace App\Services;

use App\Models\Offering;
use App\Models\OfferRequest;
use App\Models\PartnerBusiness;
use App\Models\PartnerLogo;
use App\Support\AppSchema;
use App\Support\DiscountCalculator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The public member directory on /benefits: where RAVU members save today.
 *
 * Only approved, unlocked businesses with a discount live right now are listed, and only their active,
 * approved offerings. Member prices are worked out here, on the server, and only for fixed prices: a
 * "from", range, quotation or free service shows the discount, never a made-up final price.
 */
class MemberDirectoryService
{
    private const MAX_BUSINESSES = 60;

    private const MAX_OFFERINGS = 12;

    public function listing(): array
    {
        if (! OfferRequest::available() || ! AppSchema::hasTable('shops')) {
            return ['available' => false, 'businesses' => []];
        }

        $now = now();
        $targeting = OfferRequest::targetingAvailable();
        $partners = AppSchema::publicTable('partners');
        $offers = DB::table('partner_offers')
            ->join("{$partners} as partners", 'partners.id', '=', 'partner_offers.partner_id')
            ->where('partner_offers.status', 'published')
            ->where('partner_offers.starts_at', '<=', $now)->where('partner_offers.ends_at', '>', $now)
            ->whereNotNull('partners.shop_id')
            ->orderBy('partner_offers.ends_at')
            ->get(['partner_offers.*', 'partners.shop_id']);
        if ($offers->isEmpty()) {
            return ['available' => true, 'businesses' => []];
        }

        $businesses = PartnerBusiness::with('locations')
            ->whereIn('id', $offers->pluck('shop_id')->unique()->all())
            ->where('status', 'approved')
            ->orderBy('name')->limit(self::MAX_BUSINESSES)->get();
        $offerings = Offering::available()
            ? Offering::whereIn('shop_id', $businesses->pluck('id')->all())->active()->where('review_status', 'approved')
                ->where('availability', '!=', 'unavailable')->orderBy('name')->get()->groupBy('shop_id')
            : collect();
        $logos = PartnerLogo::forBusinesses($businesses->pluck('id')->all());
        $byShop = $offers->groupBy('shop_id');
        $targets = app(DiscountTargeting::class);

        return [
            'available' => true,
            'businesses' => $businesses->map(function (PartnerBusiness $business) use ($byShop, $offerings, $targeting, $targets, $logos) {
                $own = $offerings->get($business->id, collect())->keyBy('id');
                $discounts = $byShop->get($business->id, collect())->map(fn ($offer) => $this->discount($offer, $targeting, $business));

                return [
                    'id' => $business->id,
                    'name' => $business->name,
                    'category' => $business->business_category,
                    'logo_url' => ($logo = $logos->get($business->id))
                        ? route('benefits.businesses.logo', ['business' => $business->id, 'v' => $logo->cacheKey()]) : null,
                    'discounts' => $discounts->map(fn (array $d) => collect($d)->except('terms')->all())->values()->all(),
                    'offerings' => $this->offerings($own, $discounts, $targets),
                ];
            })->values()->all(),
        ];
    }

    /** Whether members may see this offering's picture: the same rule as the listing. */
    public function shows(Offering $offering): bool
    {
        if ($offering->status !== 'active' || $offering->review_status !== 'approved') {
            return false;
        }

        return $offering->business && $this->showsBusiness($offering->business);
    }

    /** Whether members may see this business's logo: an approved, unlocked business. */
    public function showsBusiness(PartnerBusiness $business): bool
    {
        return $business->status === 'approved' && ! $business->isLocked();
    }

    private function discount(object $offer, bool $targeting, PartnerBusiness $business): array
    {
        $json = fn ($value) => is_string($value) ? json_decode($value, true) : $value;
        $terms = [
            'discount_type' => $targeting ? ($offer->discount_type ?? 'percent') : 'percent',
            'discount_percent' => $offer->discount_percent !== null ? (int) $offer->discount_percent : null,
            'discount_amount_tzs' => $targeting && $offer->discount_amount_tzs !== null ? (int) $offer->discount_amount_tzs : null,
            'target_type' => $targeting ? ($offer->target_type ?? 'business') : 'business',
            'target_offering_ids' => $targeting ? $json($offer->target_offering_ids) : null,
            'target_category' => $targeting ? $offer->target_category : null,
            'excluded_offering_ids' => $targeting ? $json($offer->excluded_offering_ids) : null,
            'location_ids' => $targeting ? $json($offer->location_ids) : null,
            'min_purchase_tzs' => $targeting && $offer->min_purchase_tzs !== null ? (int) $offer->min_purchase_tzs : null,
            'max_discount_tzs' => $targeting && $offer->max_discount_tzs !== null ? (int) $offer->max_discount_tzs : null,
        ];
        $title = $json($offer->title) ?: [];
        $branches = $terms['location_ids']
            ? $business->locations->whereIn('id', array_map('intval', $terms['location_ids']))->pluck('label')->filter()->values()->all()
            : [];

        return [
            'id' => (int) $offer->id,
            'title' => ['en' => $title['en'] ?? null, 'sw' => $title['sw'] ?? null],
            'label' => DiscountCalculator::label($terms),
            'applies_to' => match ($terms['target_type']) {
                'category' => $terms['target_category'],
                'offering' => 'selected',
                default => 'all',
            },
            'branches' => $branches,
            'min_purchase_tzs' => $terms['min_purchase_tzs'],
            'ends_at' => (string) $offer->ends_at,
            'terms' => $terms,
        ];
    }

    /**
     * The business's approved offerings, discounted ones first, each with the one discount that covers it
     * (a business never has two on the same offering at once).
     */
    private function offerings(Collection $own, Collection $discounts, DiscountTargeting $targets): array
    {
        $covering = [];
        foreach ($discounts as $discount) {
            foreach ($targets->covered($discount['terms'], $own)->keys() as $id) {
                $covering[$id] ??= $discount;
            }
        }

        return $own->sortBy(fn (Offering $o) => isset($covering[$o->id]) ? 0 : 1, SORT_NUMERIC)->take(self::MAX_OFFERINGS)
            ->map(function (Offering $o) use ($covering) {
                $discount = $covering[$o->id] ?? null;

                return [
                    'id' => $o->id,
                    'kind' => $o->kind,
                    'name' => $o->name,
                    'category' => $o->category,
                    'description' => $o->description,
                    'price_label' => $o->priceLabel(),
                    'availability' => $o->availability,
                    'image_url' => $o->image_path ? route('benefits.offerings.image', ['offering' => $o->id, 'v' => substr((string) $o->image_sha256, 0, 12)]) : null,
                    'discount' => $discount ? $discount['label'] : null,
                    // Only a fixed price has a member price; the rest show the discount alone.
                    'member_price' => $discount ? DiscountCalculator::apply($o->knownPrice(), $discount['terms']) : null,
                ];
            })->values()->all();
    }
}
