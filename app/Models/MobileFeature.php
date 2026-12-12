<?php

namespace App\Models;

use App\Models\Concerns\StoredInSystemSettings;
use Illuminate\Database\Eloquent\Model;

/** A remote on/off switch the app checks before showing a feature (system_settings "website.mobile.feature.*"). */
class MobileFeature extends Model
{
    use StoredInSystemSettings;

    public const KEY_PREFIX = 'website.mobile.feature.';

    public const SINGLETON = false;

    public const PLATFORMS = ['all', 'ios', 'android'];

    protected $fillable = ['key', 'name', 'description', 'enabled', 'platforms', 'min_app_version', 'updated_by'];

    protected function jsonAttributes(): array
    {
        return [
            'name' => ['value', 'name'],
            'description' => ['value', 'description'],
            'enabled' => ['value', 'enabled'],
            'platforms' => ['value', 'platforms'],
            'min_app_version' => ['value', 'min_app_version'],
        ];
    }

    protected function jsonAttributeCasts(): array
    {
        return ['enabled' => 'boolean'];
    }

    /** The switch's key ("fleet_dashboard"), stored as the row key "website.mobile.feature.fleet_dashboard". */
    public function getKeyAttribute(): string
    {
        return \Illuminate\Support\Str::after((string) $this->getAttributeFromArray('key'), self::KEY_PREFIX);
    }

    public function setKeyAttribute($value): void
    {
        $this->attributes['key'] = str_starts_with((string) $value, self::KEY_PREFIX) ? $value : self::KEY_PREFIX.$value;
    }
}
