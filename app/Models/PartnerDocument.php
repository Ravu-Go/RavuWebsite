<?php

namespace App\Models;

use App\Models\Concerns\StoredInSystemSettings;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * A business registration document a partner uploaded (TIN certificate, licence, ...).
 *
 * The record is a system_settings row "website.partner.document.<business id>.<type>", one
 * per document type: uploading again replaces it. The file itself is on the private
 * partner.documents_disk; the RAVU app's tables have no place for these files.
 */
class PartnerDocument extends Model
{
    use StoredInSystemSettings;

    public const KEY_PREFIX = 'website.partner.document.';

    public const SINGLETON = false;

    protected $fillable = ['key', 'business_id', 'type', 'original_name', 'path', 'mime', 'size', 'sha256', 'uploaded_by', 'uploaded_at'];

    protected function jsonAttributes(): array
    {
        return [
            'business_id' => ['value', 'business_id'],
            'type' => ['value', 'type'],
            'original_name' => ['value', 'original_name'],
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

    public static function keyFor(int $businessId, string $type): string
    {
        return self::KEY_PREFIX.$businessId.'.'.$type;
    }

    /** @param  list<int>  $businessIds */
    public function scopeForBusinesses(Builder $query, array $businessIds): Builder
    {
        return $query->where(function (Builder $query) use ($businessIds) {
            foreach ($businessIds ?: [0] as $id) {
                $query->orWhere('key', 'like', self::KEY_PREFIX.((int) $id).'.%');
            }
        });
    }

    /** What the portal and Super Admin show; never the storage path or hash. */
    public function summary(): array
    {
        return [
            'type' => $this->type,
            'name' => $this->original_name,
            'mime' => $this->mime,
            'size' => $this->size,
            'uploaded_at' => $this->uploaded_at?->toIso8601String(),
        ];
    }

    /** A safe download name: "TIN certificate - Juma Garage.pdf". */
    public function downloadName(string $label, string $business): string
    {
        $extension = Str::lower(pathinfo((string) $this->path, PATHINFO_EXTENSION)) ?: 'pdf';

        return Str::of("{$label} - {$business}")->replaceMatches('/[^\pL\pN \-_.()]+/u', '')->limit(120, '')->trim()->append('.'.$extension)->toString();
    }
}
