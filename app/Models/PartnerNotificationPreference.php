<?php

namespace App\Models;

use App\Models\Concerns\StoredInSystemSettings;
use Illuminate\Database\Eloquent\Model;

/**
 * How a partner (owner or team member) wants portal updates: they always appear in the portal and the
 * RAVU app; an email copy is sent unless turned off. Kept as the system_settings row
 * "website.partner.notify.<user id>".
 */
class PartnerNotificationPreference extends Model
{
    use StoredInSystemSettings;

    public const KEY_PREFIX = 'website.partner.notify.';

    public const SINGLETON = false;

    protected $fillable = ['key', 'email_updates'];

    protected function jsonAttributes(): array
    {
        return ['email_updates' => ['value', 'email_updates']];
    }

    protected function jsonAttributeCasts(): array
    {
        return ['email_updates' => 'boolean'];
    }

    public static function keyFor(int $userId): string
    {
        return self::KEY_PREFIX.$userId;
    }

    /** Whether this person gets email copies of portal updates; on unless they turned it off. */
    public static function emailsUpdates(User $user): bool
    {
        return rescue(fn () => static::query()->where('key', static::keyFor($user->id))->first()?->email_updates ?? true, true, report: false);
    }

    public static function setEmailUpdates(User $user, bool $on): void
    {
        $preference = static::query()->firstOrNew(['key' => static::keyFor($user->id)]);
        $preference->email_updates = $on;
        $preference->save();
    }
}
