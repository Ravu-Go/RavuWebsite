<?php

namespace App\Services;

use App\Support\AppSchema;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** One identity per business; explicit shop/partner links and inherited branch details share it. */
final class BusinessIdentity
{
    public static function normalise(?string $value): string
    {
        return strtoupper(preg_replace('/[\s-]+/', '', $value ?? ''));
    }

    public static function lock(): void
    {
        DB::table('system_settings')->insertOrIgnore(['key' => 'marketplace.registration.guard', 'value' => '{}', 'version' => 1]);
        DB::table('system_settings')->where('key', 'marketplace.registration.guard')->lockForUpdate()->first();
    }

    public static function errors(Model $business, ?array $locations = null): array
    {
        $shopId = $business->getTable() === 'shops' ? $business->getKey() : $business->getAttribute('shop_id');
        $partnerIds = DB::table(AppSchema::publicTable('partners'))->when($shopId !== null, fn ($q) => $q->where('shop_id', $shopId), fn ($q) => $q->whereRaw('1 = 0'))->pluck('id')->all();
        if ($business->getTable() === 'partners' && $business->exists) {
            $partnerIds[] = $business->getKey();
        }
        $values = [['tin' => $business->getAttribute('tin'), 'business_licence_number' => $business->getAttribute('business_licence_number')]];
        foreach ($locations ?? $business->getRelationValue('locations')?->map(fn (Model $location): array => $location->getAttributes())->all() ?? [] as $row) {
            $values[] = ['tin' => ($row['uses_business_tin'] ?? true) ? null : ($row['tin'] ?? null),
                'business_licence_number' => ($row['uses_business_licence'] ?? true) ? null : ($row['business_licence_number'] ?? null)];
        }
        $errors = [];
        foreach ($values as $index => $value) {
            foreach (['tin', 'business_licence_number'] as $field) {
                $normal = self::normalise($value[$field]);
                if ($normal === '') {
                    continue;
                }
                foreach (['shops' => 'id', 'partners' => 'id', 'shop_locations' => 'shop_id', 'partner_locations' => 'partner_id'] as $table => $owner) {
                    $expression = $field;
                    $bindings = ['-', ' ', "\t", "\r", "\n"];
                    foreach ($bindings as $_) {
                        $expression = "REPLACE($expression, ?, '')";
                    }
                    // partners and partner_locations are the app's (`public`); old website tables shadow those names.
                    $query = DB::table(str_starts_with($table, 'partner') ? AppSchema::publicTable($table) : $table)->whereRaw("UPPER($expression) = ?", [...$bindings, $normal]);
                    if (str_starts_with($table, 'shop') && $shopId !== null) {
                        $query->where($owner, '!=', $shopId);
                    } elseif (str_starts_with($table, 'partner') && $partnerIds !== []) {
                        $query->whereNotIn($owner, $partnerIds);
                    }
                    if ($query->exists()) {
                        $key = ($index === 0 ? '' : 'locations.'.($index - 1).'.').$field;
                        $errors[$key] = $field === 'tin' ? 'TIN already in use. Another business is already using this TIN number.' : 'Business licence number already in use by another business.';
                        break;
                    }
                }
            }
        }

        return $errors;
    }

    public static function validate(Model $business, ?array $locations = null): void
    {
        self::lock();
        if ($errors = self::errors($business, $locations)) {
            throw ValidationException::withMessages($errors);
        }
    }
}
