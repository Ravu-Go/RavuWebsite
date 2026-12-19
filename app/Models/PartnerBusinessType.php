<?php

namespace App\Models;

use App\Models\Concerns\StoredInSystemSettings;
use Illuminate\Database\Eloquent\Model;

/**
 * A business's type, the broad section it belongs to (e.g. "Maintenance & repairs"), above its business
 * category (e.g. "Car wash"): the system_settings row "website.partner.business_type.<business id>".
 *
 * The RAVU app's shops table only has the category. The types are the app's business_types (its partner
 * sections), managed by RAVU staff. Like what a business offers, the type does not send the business
 * back for review.
 */
class PartnerBusinessType extends Model
{
    use StoredInSystemSettings;

    public const KEY_PREFIX = 'website.partner.business_type.';

    public const SINGLETON = false;

    protected $fillable = ['key', 'business_id', 'type'];

    protected function jsonAttributes(): array
    {
        return [
            'business_id' => ['value', 'business_id'],
            'type' => ['value', 'type'],
        ];
    }

    protected function jsonAttributeCasts(): array
    {
        return ['business_id' => 'integer'];
    }

    public static function keyFor(int $businessId): string
    {
        return self::KEY_PREFIX.$businessId;
    }

    public static function forBusiness(int $businessId): ?string
    {
        return static::where('key', self::keyFor($businessId))->first()?->type;
    }

    /** Save the business's type; returns whether it changed. */
    public static function store(int $businessId, string $type): bool
    {
        $record = static::firstOrNew(['key' => self::keyFor($businessId)]);
        if ($record->exists && $record->type === $type) {
            return false;
        }
        $record->fill(['business_id' => $businessId, 'type' => $type])->save();

        return true;
    }
}
