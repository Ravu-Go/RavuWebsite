<?php

namespace App\Services;

use App\Models\Offering;
use App\Models\OfferRequest;
use App\Models\PartnerBusiness;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Which offerings a discount covers, and whether two discounts of a business would stack.
 *
 * A discount targets chosen offerings, every offering in a category, or the whole business (the only kind
 * before targeting existed), and category and business-wide discounts may exclude offerings. One offering
 * gets at most one RAVU discount at a time: a discount whose dates overlap another active discount of the
 * same business may not cover the same offering, and only one business-wide discount (or one per category)
 * can run at once. A partner who wants 5% off everything and 15% off oil changes excludes oil changes from
 * the 5%.
 */
class DiscountTargeting
{
    /** Request states in which a discount still counts: waiting, in review, live or paused. */
    private const ACTIVE_STATES = ['submitted', 'in_review', 'live', 'paused'];

    /** @return Collection<int, Offering> the business's active offerings, keyed by id */
    public function offerings(PartnerBusiness $business): Collection
    {
        if (! Offering::available()) {
            return collect();
        }

        return Offering::where('shop_id', $business->id)->active()->orderBy('name')->get()->keyBy('id');
    }

    /**
     * The offerings a discount covers.
     *
     * @param  array<string, mixed>  $terms  target_type, target_offering_ids, target_category, excluded_offering_ids
     * @param  Collection<int, Offering>  $offerings
     * @return Collection<int, Offering>
     */
    public function covered(array $terms, Collection $offerings): Collection
    {
        $excluded = array_map('intval', $terms['excluded_offering_ids'] ?? []);

        // Eloquent's only()/except() renumber the collection, so key the result by offering id again:
        // the stacking check compares discounts by these keys.
        return (match ($terms['target_type'] ?? 'business') {
            'offering' => $offerings->only(array_map('intval', $terms['target_offering_ids'] ?? [])),
            'category' => $offerings->filter(fn (Offering $o) => mb_strtolower($o->category) === mb_strtolower((string) ($terms['target_category'] ?? '')))->except($excluded),
            default => $offerings->except($excluded),
        })->keyBy('id');
    }

    /**
     * The first active discount of the business that would stack with these terms, with the offering they
     * share (null when the overlap is a second business-wide or same-category discount).
     *
     * @return array{code: string, offering: string|null}|null
     */
    public function conflict(PartnerBusiness $business, array $terms, CarbonImmutable $startsAt, CarbonImmutable $endsAt, ?int $ignoreId = null): ?array
    {
        $offerings = $this->offerings($business);
        $mine = $this->covered($terms, $offerings);
        $others = OfferRequest::where('shop_id', $business->id)
            ->whereIn('status', [OfferRequest::SUBMITTED, OfferRequest::PROPOSED])
            ->when($ignoreId, fn ($q) => $q->whereKeyNot($ignoreId))
            ->where('starts_at', '<', $endsAt)->where('ends_at', '>', $startsAt)
            ->get();

        foreach ($others as $other) {
            if (! in_array($other->progress()['state'], self::ACTIVE_STATES, true)) {
                continue;
            }
            $theirs = $other->targeting();
            $type = $terms['target_type'] ?? 'business';
            if ($type === 'business' && $theirs['target_type'] === 'business') {
                return ['code' => $other->discount_code, 'offering' => null];
            }
            if ($type === 'category' && $theirs['target_type'] === 'category'
                && mb_strtolower((string) $terms['target_category']) === mb_strtolower((string) $theirs['target_category'])) {
                return ['code' => $other->discount_code, 'offering' => null];
            }
            $shared = $mine->intersectByKeys($this->covered($theirs, $offerings))->first();
            if ($shared) {
                return ['code' => $other->discount_code, 'offering' => $shared->name];
            }
        }

        return null;
    }

    /** The business's branch ids, for the "applicable branches" choice. */
    public function branchIds(PartnerBusiness $business): array
    {
        return DB::table('shop_locations')->where('shop_id', $business->id)->pluck('id')->map(fn ($id) => (int) $id)->all();
    }
}
