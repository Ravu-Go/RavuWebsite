<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A partner's registered business: the RAVU app's "shop", owned by a merchant account.
 *
 * The RAVU API owns this table. The website follows its rules: TIN and business licence are
 * required, a new or changed business waits for review ("pending"), and RAVU staff approve,
 * reject or suspend it in the RAVU Admin console.
 */
class PartnerBusiness extends Model
{
    protected $table = 'shops';

    /** Review states set by the RAVU Admin console. */
    public const STATUSES = ['pending', 'approved', 'rejected', 'suspended', 'archived'];

    /** States in which the partner can no longer edit the business here. */
    public const LOCKED = ['suspended', 'archived'];

    protected $fillable = [
        'name', 'business_category', 'description', 'phone', 'address', 'area_code', 'consent_confirmed',
        'tin', 'business_licence_number', 'business_licence_expires_on',
    ];

    protected $attributes = ['status' => 'pending', 'consent_confirmed' => false, 'version' => 1];

    protected function casts(): array
    {
        return [
            'consent_confirmed' => 'boolean',
            'business_licence_expires_on' => 'date:Y-m-d',
            'reviewed_at' => 'datetime',
            'version' => 'integer',
        ];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function locations(): HasMany
    {
        return $this->hasMany(PartnerBusinessLocation::class, 'shop_id')->orderByDesc('is_primary')->orderBy('id');
    }

    /**
     * The business the partner manages on the website: their newest one that isn't archived.
     * Archived is the API's "deleted", so a partner who deleted theirs can register a new one.
     */
    public static function ownedBy(User $user): ?self
    {
        return static::where('owner_id', $user->id)->where('status', '!=', 'archived')->latest('id')->first();
    }

    public function isLocked(): bool
    {
        return in_array($this->status, self::LOCKED, true);
    }

    /** Supporting documents may follow within a week of business registration. */
    public function supportingDocumentsDueAt(): ?\Illuminate\Support\Carbon
    {
        return $this->created_at?->copy()->addWeek();
    }

    /**
     * Any change to registered details sends a reviewed business back for review, as the
     * RAVU API does for owner edits.
     */
    public function markChanged(User $by): void
    {
        if (in_array($this->status, ['approved', 'rejected'], true)) {
            $this->forceFill(['status' => 'pending', 'review_reason' => null, 'verification_evidence' => null, 'reviewed_by' => null, 'reviewed_at' => null]);
        }
        $this->forceFill(['version' => (int) $this->version + ($this->exists ? 1 : 0), 'updated_by' => $by->id]);
    }

    /** "123456789" → "123-456-789". */
    public static function formatTin(?string $tin): ?string
    {
        return $tin && strlen($tin) === 9 ? implode('-', str_split($tin, 3)) : $tin;
    }
}
