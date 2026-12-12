<?php

namespace App\Models;

use App\Models\Concerns\StoredInSystemSettings;
use Illuminate\Database\Eloquent\Model;

/**
 * What a business offers members, products, services or both: the system_settings row
 * "website.partner.offer_types.<business id>".
 *
 * The RAVU app's shops table has no column for it. It is the partner's own description of the
 * business, so it does not send the business back for review, and it never limits what the
 * partner can add in My Offerings: it only picks the type a new offering starts on.
 */
class PartnerOfferTypes extends Model
{
    use StoredInSystemSettings;

    public const KEY_PREFIX = 'website.partner.offer_types.';

    public const SINGLETON = false;

    /** In the order the form shows them. */
    public const TYPES = ['product' => 'Products', 'service' => 'Services'];

    protected $fillable = ['key', 'business_id', 'types'];

    protected function jsonAttributes(): array
    {
        return [
            'business_id' => ['value', 'business_id'],
            'types' => ['value', 'types'],
        ];
    }

    protected function jsonAttributeCasts(): array
    {
        return ['business_id' => 'integer', 'types' => 'array'];
    }

    public static function keyFor(int $businessId): string
    {
        return self::KEY_PREFIX.$businessId;
    }

    /** @return list<string> The business's types in form order, or none when it has not said. */
    public static function forBusiness(int $businessId): array
    {
        return self::normalise(static::where('key', self::keyFor($businessId))->first()?->types ?? []);
    }

    /** Save the business's types; returns whether they changed. */
    public static function store(int $businessId, array $types): bool
    {
        $types = self::normalise($types);
        $record = static::firstOrNew(['key' => self::keyFor($businessId)]);
        if ($record->exists && self::normalise($record->types ?? []) === $types) {
            return false;
        }
        $record->fill(['business_id' => $businessId, 'types' => $types])->save();

        return true;
    }

    /** @return list<string> */
    private static function normalise(array $types): array
    {
        return array_values(array_intersect(array_keys(self::TYPES), $types));
    }
}
