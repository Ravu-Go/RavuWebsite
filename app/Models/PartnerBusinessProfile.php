<?php

namespace App\Models;

use App\Models\Concerns\StoredInSystemSettings;
use Illuminate\Database\Eloquent\Model;

/**
 * Business details the RAVU app's shops table has no columns for: the BRELA registration number,
 * the region and district, the GPS point, the service coverage area and the operating hours. Kept
 * as the system_settings row "website.partner.profile.<business id>".
 *
 * The registration number, region, district and GPS point are registered details: changing them
 * sends a reviewed business back for review. Coverage and hours are the partner's own description
 * of how they work, like what the business offers, and are not reviewed.
 */
class PartnerBusinessProfile extends Model
{
    use StoredInSystemSettings;

    public const KEY_PREFIX = 'website.partner.profile.';

    public const SINGLETON = false;

    /** Fields RAVU reviews: a change sends the business back for review. */
    public const REVIEWED = ['brela_number', 'region', 'district', 'latitude', 'longitude'];

    public const FIELDS = ['brela_number', 'region', 'district', 'latitude', 'longitude', 'coverage', 'coverage_regions', 'operating_hours'];

    /** Where the business serves members, in the order the form shows them. */
    public const COVERAGE = [
        'premises' => 'At our premises only',
        'district' => 'Across our district',
        'region' => 'Across our region',
        'regions' => 'In selected regions',
        'nationwide' => 'Nationwide',
    ];

    public const DAYS = ['mon' => 'Monday', 'tue' => 'Tuesday', 'wed' => 'Wednesday', 'thu' => 'Thursday', 'fri' => 'Friday', 'sat' => 'Saturday', 'sun' => 'Sunday'];

    /** How a day is kept: closed, open between two times, or open all day and night. */
    public const DAY_MODES = ['closed', 'open', '24h'];

    protected $fillable = ['key', 'business_id', ...self::FIELDS];

    protected function jsonAttributes(): array
    {
        return ['business_id' => ['value', 'business_id']]
            + collect(self::FIELDS)->mapWithKeys(fn ($field) => [$field => ['value', $field]])->all();
    }

    protected function jsonAttributeCasts(): array
    {
        return ['business_id' => 'integer', 'coverage_regions' => 'array', 'operating_hours' => 'array'];
    }

    public static function keyFor(int $businessId): string
    {
        return self::KEY_PREFIX.$businessId;
    }

    /** @return array<string, mixed> The business's details, each null (or empty) when not given yet. */
    public static function forBusiness(int $businessId): array
    {
        return self::values(static::where('key', self::keyFor($businessId))->first());
    }

    /** Whether another business already uses this registration number. */
    public static function brelaTaken(string $number, ?int $exceptBusinessId): bool
    {
        return static::query()
            ->when($exceptBusinessId, fn ($query) => $query->where('key', '!=', self::keyFor($exceptBusinessId)))
            ->where('value->brela_number', $number)
            ->exists();
    }

    /**
     * Save the business's details.
     *
     * @return array{reviewed: bool, other: bool} Which kinds of detail changed.
     */
    public static function store(int $businessId, array $values): array
    {
        $record = static::firstOrNew(['key' => self::keyFor($businessId)]);
        $before = self::values($record->exists ? $record : null);
        $after = array_merge($before, array_intersect_key($values, array_flip(self::FIELDS)));
        $changedFields = array_values(array_filter(self::FIELDS, fn ($field) => $before[$field] !== $after[$field]));
        if (! $changedFields) {
            return ['reviewed' => false, 'other' => false];
        }
        $record->fill(['business_id' => $businessId, ...$after])->save();

        return [
            'reviewed' => (bool) array_intersect($changedFields, self::REVIEWED),
            'other' => (bool) array_diff($changedFields, self::REVIEWED),
        ];
    }

    /** @return array<string, mixed> */
    private static function values(?self $record): array
    {
        $values = [];
        foreach (self::FIELDS as $field) {
            $values[$field] = $record?->{$field};
        }
        $values['latitude'] = $values['latitude'] === null ? null : round((float) $values['latitude'], 6);
        $values['longitude'] = $values['longitude'] === null ? null : round((float) $values['longitude'], 6);
        $values['coverage_regions'] = array_values((array) ($values['coverage_regions'] ?? []));
        $values['operating_hours'] = $values['operating_hours'] ? (array) $values['operating_hours'] : null;

        return $values;
    }
}
