<?php

namespace App\Models\Concerns;

/**
 * The RAVU app's tables carry a "version" (starting at 1) that its API uses to catch
 * concurrent edits. Every website update bumps it, and records who changed the row.
 */
trait BumpsAppVersion
{
    public static function bootBumpsAppVersion(): void
    {
        static::creating(function ($model) {
            if ($model->getAttributeFromArray('version') === null) {
                $model->attributes['version'] = 1;
            }
            if (in_array('created_by', static::auditColumns(), true) && $model->getAttributeFromArray('created_by') === null) {
                $model->attributes['created_by'] = auth()->id();
            }
        });
        static::updating(function ($model) {
            $model->attributes['version'] = (int) ($model->getOriginal('version') ?? 1) + 1;
        });
        static::saving(function ($model) {
            if (in_array('updated_by', static::auditColumns(), true) && auth()->id()) {
                $model->attributes['updated_by'] = auth()->id();
            }
        });
    }

    /** @return array<int, string> */
    protected static function auditColumns(): array
    {
        return ['created_by', 'updated_by'];
    }
}
