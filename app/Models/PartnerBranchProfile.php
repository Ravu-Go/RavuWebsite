<?php

namespace App\Models;

use App\Models\Concerns\StoredInSystemSettings;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;

/**
 * A branch's region, district and GPS point, which the RAVU app's shop_locations table has no
 * columns for: the system_settings row "website.partner.branch_profile.<location id>". The business's
 * own location is in PartnerBusinessProfile.
 */
class PartnerBranchProfile extends Model
{
    use StoredInSystemSettings;

    public const KEY_PREFIX = 'website.partner.branch_profile.';

    public const SINGLETON = false;

    public const FIELDS = ['region', 'district', 'latitude', 'longitude'];

    protected $fillable = ['key', 'business_id', 'location_id', ...self::FIELDS];

    protected function jsonAttributes(): array
    {
        return ['business_id' => ['value', 'business_id'], 'location_id' => ['value', 'location_id']]
            + collect(self::FIELDS)->mapWithKeys(fn ($field) => [$field => ['value', $field]])->all();
    }

    protected function jsonAttributeCasts(): array
    {
        return ['business_id' => 'integer', 'location_id' => 'integer'];
    }

    public static function keyFor(int $locationId): string
    {
        return self::KEY_PREFIX.$locationId;
    }

    /** @return Collection<int, array{region: ?string, district: ?string, latitude: ?float, longitude: ?float}> keyed by location id */
    public static function forLocations(array $locationIds): Collection
    {
        if (! $locationIds) {
            return collect();
        }

        return static::whereIn('key', array_map(fn ($id) => self::keyFor((int) $id), $locationIds))->get()
            ->mapWithKeys(fn (self $profile) => [$profile->location_id => self::values($profile)]);
    }

    public static function store(int $businessId, int $locationId, array $values): void
    {
        $record = static::firstOrNew(['key' => self::keyFor($locationId)]);
        $values = array_intersect_key($values, array_flip(self::FIELDS));
        if ($record->exists && self::values($record) === self::values((new self)->fill($values))) {
            return;
        }
        $record->fill(['business_id' => $businessId, 'location_id' => $locationId, ...$values])->save();
    }

    /** Remove the details of branches that are gone. */
    public static function forget(array $locationIds): void
    {
        if ($locationIds) {
            static::whereIn('key', array_map(fn ($id) => self::keyFor((int) $id), $locationIds))->delete();
        }
    }

    /** @return array{region: ?string, district: ?string, latitude: ?float, longitude: ?float} */
    private static function values(self $record): array
    {
        return [
            'region' => $record->region,
            'district' => $record->district,
            'latitude' => $record->latitude === null ? null : round((float) $record->latitude, 6),
            'longitude' => $record->longitude === null ? null : round((float) $record->longitude, 6),
        ];
    }
}
