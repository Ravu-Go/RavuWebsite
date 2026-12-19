<?php

namespace App\Services\PartnerWorkspace;

use App\Models\Offering;
use App\Models\PartnerBusiness;
use App\Support\AppSchema;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Where an offering is sold: one row per branch in shop_offering_locations, read by the RAVU app and by
 * the portal's orders (an item must be offered at the order's branch, branch stock is held per order and
 * a service's capacity limits overlapping bookings).
 *
 * No rows means "every branch, stock counted for the business as a whole". The form saves no rows while
 * every branch is ticked and nothing is counted per branch, so a branch opened later sells the item too.
 */
class OfferingBranches
{
    public static function available(): bool
    {
        return AppSchema::hasTable('shop_offering_locations');
    }

    /** @return list<array{id:int,label:string}> */
    public function branches(PartnerBusiness $business): array
    {
        return $business->locations->map(fn ($l) => ['id' => (int) $l->id, 'label' => (string) ($l->label ?: 'Branch '.$l->id)])->values()->all();
    }

    /**
     * Each offering's branch rows, by offering id. An offering missing from the map is sold everywhere.
     *
     * @param  list<int>  $offeringIds
     * @return array<int, list<array{location_id:int,available:bool,stock_quantity:?int,capacity:?int}>>
     */
    public function forOfferings(array $offeringIds): array
    {
        if ($offeringIds === [] || ! self::available()) {
            return [];
        }

        return DB::table('shop_offering_locations')->whereIn('shop_offering_id', $offeringIds)->orderBy('shop_location_id')
            ->get(['shop_offering_id', 'shop_location_id', 'available', 'stock_quantity', 'capacity'])
            ->groupBy('shop_offering_id')
            ->map(fn ($rows) => $rows->map(fn ($r) => [
                'location_id' => (int) $r->shop_location_id,
                'available' => (bool) $r->available,
                'stock_quantity' => $r->stock_quantity === null ? null : (int) $r->stock_quantity,
                'capacity' => $r->capacity === null ? null : (int) $r->capacity,
            ])->values()->all())
            ->all();
    }

    /**
     * The branch settings sent with the offering form, checked against the business's branches.
     *
     * @return list<array{location_id:int,available:bool,stock_quantity:?int,capacity:?int}>|null null when the form sent none
     */
    public function validated(array $input, PartnerBusiness $business, string $kind): ?array
    {
        if (! array_key_exists('branches', $input) || ! is_array($input['branches'])) {
            return null;
        }
        $owned = collect($this->branches($business))->pluck('id')->all();
        $rows = [];
        $errors = [];
        foreach (array_values($input['branches']) as $i => $row) {
            $id = (int) ($row['location_id'] ?? 0);
            if (! in_array($id, $owned, true) || isset($rows[$id])) {
                $errors["branches.$i.location_id"] = 'Choose one of your branches.';

                continue;
            }
            $available = filter_var($row['available'] ?? false, FILTER_VALIDATE_BOOLEAN);
            $stock = $this->count($row['stock_quantity'] ?? null, 0, 1000000);
            $capacity = $this->count($row['capacity'] ?? null, 1, 1000);
            if ($stock === false) {
                $errors["branches.$i.stock_quantity"] = 'Enter a whole number of items, or leave it empty.';
            }
            if ($capacity === false) {
                $errors["branches.$i.capacity"] = 'Enter how many bookings fit at once (1 to 1000), or leave it empty.';
            }
            $rows[$id] = [
                'location_id' => $id,
                'available' => $available,
                'stock_quantity' => $kind === 'product' && $available && is_int($stock) ? $stock : null,
                'capacity' => $kind === 'service' && $available && is_int($capacity) ? $capacity : null,
            ];
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
        if ($rows !== [] && ! collect($rows)->contains('available', true)) {
            throw ValidationException::withMessages(['branches' => 'Offer it at one branch at least, or mark it unavailable instead.']);
        }

        return array_values($rows);
    }

    /**
     * Saves the branch rows for an offering, inside the caller's transaction. Branches left out of the
     * form keep their row; with every branch ticked and nothing counted per branch the rows are removed.
     *
     * @param  list<array{location_id:int,available:bool,stock_quantity:?int,capacity:?int}>  $rows
     */
    public function save(Offering $offering, PartnerBusiness $business, array $rows): bool
    {
        if (! self::available()) {
            return false;
        }
        $before = $this->forOfferings([$offering->id])[$offering->id] ?? [];
        $all = collect($this->branches($business))->pluck('id');
        $byId = collect($rows)->keyBy('location_id');
        $everywhere = $all->every(fn ($id) => ($byId[$id]['available'] ?? true) === true)
            && $byId->every(fn ($r) => $r['stock_quantity'] === null && $r['capacity'] === null)
            && collect($before)->every(fn ($r) => $byId->has($r['location_id']) || ($r['available'] && $r['stock_quantity'] === null && $r['capacity'] === null));

        if ($everywhere) {
            DB::table('shop_offering_locations')->where('shop_offering_id', $offering->id)->delete();
        } else {
            $now = now();
            foreach ($all as $id) {
                $row = $byId[$id] ?? null;
                if ($row === null && collect($before)->contains('location_id', $id)) {
                    continue;
                }
                $row ??= ['available' => true, 'stock_quantity' => null, 'capacity' => null];
                DB::table('shop_offering_locations')->updateOrInsert(
                    ['shop_offering_id' => $offering->id, 'shop_location_id' => $id],
                    ['available' => $row['available'], 'stock_quantity' => $row['stock_quantity'], 'capacity' => $row['capacity'], 'updated_at' => $now],
                );
                DB::table('shop_offering_locations')->where('shop_offering_id', $offering->id)->where('shop_location_id', $id)->whereNull('created_at')->update(['created_at' => $now]);
            }
        }

        return $before !== ($this->forOfferings([$offering->id])[$offering->id] ?? []);
    }

    private function count(mixed $value, int $min, int $max): int|null|false
    {
        if ($value === null || $value === '') {
            return null;
        }
        if (! is_numeric($value) || (int) $value != $value || (int) $value < $min || (int) $value > $max) {
            return false;
        }

        return (int) $value;
    }
}
