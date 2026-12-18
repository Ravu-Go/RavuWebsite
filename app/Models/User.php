<?php

namespace App\Models;

use App\Models\Concerns\BumpsAppVersion;
use App\Services\PartnerWorkspace\PartnerTeam;
use Illuminate\Auth\MustVerifyEmail as MustVerifyEmailTrait;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

/**
 * A sign-in account: a row of the RAVU app's users table (the website has no table of its own).
 *
 * Website names for app columns:
 *   password_change_required   console_password_change_required
 *   preferred_communication    whatsapp when whatsapp_opt_in, else email
 * Portal notifications are the app's user_notifications.
 */
#[Fillable(['name', 'email', 'password', 'role', 'phone', 'status', 'whatsapp_opt_in', 'preferred_communication', 'password_change_required'])]
#[Hidden(['password', 'remember_token', 'mfa_secret'])]
class User extends Authenticatable implements MustVerifyEmail
{
    use BumpsAppVersion;
    use Notifiable;
    use MustVerifyEmailTrait;

    private ?bool $partnerTeamMember = null;

    protected $attributes = ['status' => 'active', 'locale' => 'en', 'version' => 1];

    public function getPasswordChangeRequiredAttribute(): bool
    {
        return (bool) $this->getAttributeFromArray('console_password_change_required');
    }

    public function setPasswordChangeRequiredAttribute($value): void
    {
        $this->attributes['console_password_change_required'] = (bool) $value;
    }

    public function getPreferredCommunicationAttribute(): string
    {
        return $this->whatsapp_opt_in ? 'whatsapp' : 'email';
    }

    public function setPreferredCommunicationAttribute($value): void
    {
        $this->attributes['whatsapp_opt_in'] = $value === 'whatsapp';
    }

    /** Portal notifications, from the app's user_notifications. */
    public function notifications(): HasMany
    {
        return $this->hasMany(UserNotification::class)->latest('created_at')->latest('id');
    }

    public function unreadNotifications(): HasMany
    {
        return $this->notifications()->whereNull('read_at');
    }

    /** Users whose website portal role is one of the given roles. */
    public function scopeWithPortalRole(Builder $query, array $roles): Builder
    {
        $appRoles = $roles;
        if (in_array('super_admin', $roles, true)) {
            $appRoles = array_merge($appRoles, (array) config('ravu_app.super_admin_roles', []));
        }
        if (in_array('partner', $roles, true)) {
            $appRoles[] = config('ravu_app.partner_role', 'merchant');
        }

        return $query->whereIn('role', array_values(array_unique($appRoles)));
    }

    public function isSuperAdmin(): bool
    {
        return $this->portalRole() === 'super_admin';
    }

    /**
     * The web portal role for this user. RAVU app administrators (config
     * ravu_app.super_admin_roles) are website super admins; the app's partner role
     * (ravu_app.partner_role) is a website partner.
     */
    public function portalRole(): string
    {
        $role = (string) ($this->role ?? 'member');

        if ($role === 'super_admin' || in_array($role, (array) config('ravu_app.super_admin_roles', []), true)) {
            return 'super_admin';
        }

        if ($role === 'partner' || $role === config('ravu_app.partner_role', 'merchant')) {
            return 'partner';
        }

        // A member a business added to its team works in the partner portal too.
        if ($this->isPartnerTeamMember()) {
            return 'partner';
        }

        return $role ?: 'member';
    }

    /** Whether this account is an active member of a partner business's team (asked once per request). */
    public function isPartnerTeamMember(): bool
    {
        if (! $this->exists) {
            return false;
        }

        return $this->partnerTeamMember ??= rescue(
            fn () => app(PartnerTeam::class)->membershipFor($this) !== null,
            false,
            report: false,
        );
    }

    /** Whether the RAVU app still allows this account to sign in. */
    public function isActiveAccount(): bool
    {
        $status = $this->getAttributeFromArray('status');
        $closedAt = $this->getAttributeFromArray('closed_at');

        return ($status === null || $status === 'active') && $closedAt === null;
    }

    /** A partner is an active app account with the partner (merchant) role. */
    public function isPartnerUser(): bool
    {
        return $this->portalRole() === 'partner' && $this->isActiveAccount();
    }

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'phone_verified_at' => 'datetime',
            'password' => 'hashed',
            'whatsapp_opt_in' => 'boolean',
            'console_password_change_required' => 'boolean',
            'notification_preferences' => 'array',
        ];
    }
}
