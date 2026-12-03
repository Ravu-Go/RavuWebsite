<?php

namespace App\Models;

use App\Models\Concerns\StoredInSystemSettings;
use Illuminate\Database\Eloquent\Model;

/**
 * A business's licence-check standing: "website.partner.licence-account.<business id>".
 *
 * Failed automatic checks are counted across all of the business's licences. One more than
 * partner.licence_verification.max_failed_attempts puts the account ON_HOLD: new licences
 * then go to a person, until a super admin releases the hold. A verified licence resets the count.
 */
class PartnerLicenceAccount extends Model
{
    use StoredInSystemSettings;

    public const KEY_PREFIX = 'website.partner.licence-account.';

    public const SINGLETON = false;

    public const ACTIVE = 'ACTIVE';

    public const ON_HOLD = 'ON_HOLD';

    protected $fillable = ['key', 'business_id', 'account_verification_state', 'failed_retry_count', 'held_at', 'hold_reason', 'released_by', 'released_at'];

    protected function jsonAttributes(): array
    {
        return [
            'business_id' => ['value', 'business_id'],
            'account_verification_state' => ['value', 'account_verification_state'],
            'failed_retry_count' => ['value', 'failed_retry_count'],
            'held_at' => ['value', 'held_at'],
            'hold_reason' => ['value', 'hold_reason'],
            'released_by' => ['value', 'released_by'],
            'released_at' => ['value', 'released_at'],
        ];
    }

    protected function jsonAttributeCasts(): array
    {
        return ['business_id' => 'integer', 'failed_retry_count' => 'integer', 'released_by' => 'integer', 'held_at' => 'datetime', 'released_at' => 'datetime'];
    }

    public static function forBusiness(int $businessId): self
    {
        return static::firstOrNew(['key' => self::KEY_PREFIX.$businessId], [
            'business_id' => $businessId, 'account_verification_state' => self::ACTIVE, 'failed_retry_count' => 0,
        ]);
    }

    public static function maxFailed(): int
    {
        return (int) config('partner.licence_verification.max_failed_attempts', 5);
    }

    public function isOnHold(): bool
    {
        return $this->account_verification_state === self::ON_HOLD || (int) $this->failed_retry_count > self::maxFailed();
    }

    /** Failed checks left before the account goes on hold. */
    public function attemptsLeft(): int
    {
        return max(0, self::maxFailed() + 1 - (int) $this->failed_retry_count);
    }

    public function summary(): array
    {
        return [
            'state' => $this->isOnHold() ? self::ON_HOLD : self::ACTIVE,
            'failed_retry_count' => (int) $this->failed_retry_count,
            'attempts_left' => $this->attemptsLeft(),
            'held_at' => $this->held_at?->toIso8601String(),
        ];
    }
}
