<?php

namespace App\Models\Concerns;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * A website record kept as one row of the RAVU app's system_settings table: the key is
 * static::KEY_PREFIX plus a unique suffix, and the fields live in the JSON value.
 */
trait StoredInSystemSettings
{
    use HasJsonAttributes;

    public static function bootStoredInSystemSettings(): void
    {
        static::addGlobalScope('website', fn (Builder $query) => $query->where('key', 'like', static::KEY_PREFIX.'%'));
        static::creating(function (self $model) {
            if (! $model->getAttributeFromArray('key')) {
                $model->attributes['key'] = static::KEY_PREFIX.(static::SINGLETON ? '' : Str::lower((string) Str::ulid()));
            }
            $model->created_by ??= auth()->id();
        });
        static::saving(function (self $model) {
            if (! $model->getAttributeFromArray('value')) {
                $model->attributes['value'] = '{}';
            }
            $model->updated_by = auth()->id() ?? $model->updated_by;
            if ($model->exists && $model->isDirty('value')) {
                $model->version = (int) $model->version + 1;
            }
        });
    }

    public function initializeStoredInSystemSettings(): void
    {
        $this->table = 'system_settings';
        $this->mergeCasts(['value' => 'array']);
        $this->attributes['version'] ??= 1;
    }

    public function editor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
