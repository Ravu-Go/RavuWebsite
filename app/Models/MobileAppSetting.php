<?php

namespace App\Models;

use App\Models\Concerns\StoredInSystemSettings;
use Illuminate\Database\Eloquent\Model;

/**
 * The mobile app settings (versions, maintenance, support, links): one system_settings row,
 * key "website.mobile.settings". "revision" counts saves, so the app can tell what changed.
 */
class MobileAppSetting extends Model
{
    use StoredInSystemSettings;

    public const KEY_PREFIX = 'website.mobile.settings';

    public const SINGLETON = true;

    protected $fillable = ['key', 'value', 'data', 'revision'];

    protected function jsonAttributes(): array
    {
        return ['data' => ['value', 'data'], 'revision' => ['value', 'revision']];
    }

    protected function jsonAttributeCasts(): array
    {
        return ['data' => 'array', 'revision' => 'integer'];
    }
}
