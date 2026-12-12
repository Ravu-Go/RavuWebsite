<?php

namespace App\Models;

use App\Models\Concerns\HasJsonAttributes;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * The website's activity log, stored in the RAVU app's audit_entries.
 *
 * Website entries have subject_type "website.<category>" (website.auth, website.account, ...)
 * so they never mix with the app's own audit trail. subject_id is the subject, else the
 * actor, else 0 (the column is required). The details, IP address, browser and the real
 * subject are in the changes JSON.
 *
 * Categories: partner, content, media, settings, account, auth (sign-ins & security),
 * access (data access), mobile, membership.
 */
class ActivityLog extends Model
{
    use HasJsonAttributes;

    public const CATEGORIES = ['partner', 'content', 'media', 'settings', 'account', 'auth', 'access', 'mobile', 'membership'];

    public const PREFIX = 'website.';

    protected $table = 'audit_entries';

    // Listed (not just "guarded") so the website fields kept in changes can be mass-assigned too.
    protected $fillable = [
        'actor_id', 'action', 'subject_type', 'subject_id', 'reason', 'changes', 'request_id',
        'category', 'user_id', 'details', 'ip_address', 'user_agent', 'related_type', 'related_id',
    ];

    protected static function booted(): void
    {
        static::addGlobalScope('website', fn (Builder $query) => $query->where('subject_type', 'like', self::PREFIX.'%'));
        static::creating(function (self $log) {
            $log->attributes['subject_type'] ??= self::PREFIX.'settings';
            $log->attributes['subject_id'] ??= $log->attributes['actor_id'] ?? 0;
        });
    }

    protected function casts(): array
    {
        return ['changes' => 'array'];
    }

    protected function jsonAttributes(): array
    {
        return [
            'details' => ['changes', 'details'],
            'ip_address' => ['changes', 'ip_address'],
            'user_agent' => ['changes', 'user_agent'],
            'related_type' => ['changes', 'subject_type'],
            'related_id' => ['changes', 'subject_id'],
        ];
    }

    protected function jsonAttributeCasts(): array
    {
        return ['details' => 'array'];
    }

    /** "auth" from "website.auth". */
    public function getCategoryAttribute(): string
    {
        return Str::after((string) $this->getAttributeFromArray('subject_type'), self::PREFIX);
    }

    /** ActivityLog::create(['category' => 'auth', ...]) */
    public function setCategoryAttribute($value): void
    {
        $this->attributes['subject_type'] = self::PREFIX.$value;
    }

    /** ActivityLog::create(['user_id' => ...]): the actor. */
    public function setUserIdAttribute($value): void
    {
        $this->attributes['actor_id'] = $value;
    }

    public function getUserIdAttribute(): ?int
    {
        $id = $this->getAttributeFromArray('actor_id');

        return $id === null ? null : (int) $id;
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }

    public function scopeCategory(Builder $query, string $category): Builder
    {
        return $query->where('subject_type', self::PREFIX.$category);
    }

    /**
     * Record an event for the current request. The actor defaults to the signed-in user.
     */
    public static function record(string $category, string $action, array $details = [], ?Model $subject = null, ?User $user = null): self
    {
        $request = request();
        $actor = $user ?? auth()->user();
        $subjectId = $subject?->getKey() ?? $actor?->getKey() ?? 0;

        return self::create([
            'actor_id' => $actor?->getKey(),
            'action' => $action,
            'subject_type' => self::PREFIX.$category,
            'subject_id' => is_numeric($subjectId) ? (int) $subjectId : 0,
            'request_id' => $request?->attributes->get('request_id'),
            'changes' => [
                'details' => array_filter($details, fn ($value) => $value !== null && $value !== ''),
                'ip_address' => $request?->ip(),
                'user_agent' => $request?->userAgent() ? Str::limit($request->userAgent(), 250, '') : null,
                'subject_type' => $subject ? class_basename($subject) : null,
                'subject_id' => $subject?->getKey(),
            ],
        ]);
    }
}
