<?php

namespace App\Models;

use App\Models\Concerns\StoredInSystemSettings;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;

/**
 * A business's optional logo: the system_settings row "website.partner.logo.<business id>".
 *
 * The picture is on the private partner.documents_disk, like the registration documents; the RAVU
 * app's shops table has no column for it. Members see it in the /benefits directory once the
 * business is listed there.
 */
class PartnerLogo extends Model
{
    use StoredInSystemSettings;

    public const KEY_PREFIX = 'website.partner.logo.';

    public const SINGLETON = false;

    protected $fillable = ['key', 'business_id', 'path', 'mime', 'size', 'sha256', 'uploaded_by', 'uploaded_at'];

    protected function jsonAttributes(): array
    {
        return [
            'business_id' => ['value', 'business_id'],
            'path' => ['value', 'path'],
            'mime' => ['value', 'mime'],
            'size' => ['value', 'size'],
            'sha256' => ['value', 'sha256'],
            'uploaded_by' => ['value', 'uploaded_by'],
            'uploaded_at' => ['value', 'uploaded_at'],
        ];
    }

    protected function jsonAttributeCasts(): array
    {
        return ['business_id' => 'integer', 'size' => 'integer', 'uploaded_by' => 'integer', 'uploaded_at' => 'datetime'];
    }

    public static function keyFor(int $businessId): string
    {
        return self::KEY_PREFIX.$businessId;
    }

    public static function forBusiness(int $businessId): ?self
    {
        return static::where('key', self::keyFor($businessId))->first();
    }

    /** @param  list<int>  $businessIds  @return \Illuminate\Support\Collection<int, self> keyed by business id */
    public static function forBusinesses(array $businessIds): Collection
    {
        if (! $businessIds) {
            return collect();
        }

        return static::whereIn('key', array_map(fn ($id) => self::keyFor((int) $id), $businessIds))->get()->keyBy('business_id');
    }

    /** A short fingerprint for the picture's URL, so a new logo is not served from a cache. */
    public function cacheKey(): string
    {
        return substr((string) $this->sha256, 0, 12);
    }
}
