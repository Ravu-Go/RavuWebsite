<?php

namespace App\Models;

use App\Models\Concerns\StoredInSystemSettings;
use App\Services\LicenceVerification\LicenceMessages;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * The automatic check of one uploaded business licence: the business's own, or a branch's.
 *
 * A system_settings row "website.partner.licence.<business id>.main" or
 * "website.partner.licence.<business id>.branch.<location id>", next to the licence's
 * PartnerDocument. It keeps the fields read from the licence, the check's outcome, the
 * reminders sent for the current verified version and a short history of attempts.
 */
class PartnerLicence extends Model
{
    use StoredInSystemSettings;

    public const KEY_PREFIX = 'website.partner.licence.';

    public const SINGLETON = false;

    // Outcomes.
    public const PENDING = 'PENDING';

    public const FILE_UNAVAILABLE = 'DOCUMENT_FILE_UNAVAILABLE';

    public const VERIFIED = 'VERIFIED';

    public const REJECTED = 'REJECTED';

    public const MANUAL_REVIEW = 'MANUAL_REVIEW';

    public const EXPIRED = 'EXPIRED';

    // Reason codes.
    public const LAYOUT_MISMATCH = 'AUTO_REJECTED_LAYOUT_MISMATCH';

    public const INACTIVE_BUSINESS = 'REJECTED_INACTIVE_BUSINESS';

    public const DUPLICATE_REGISTRATION = 'DUPLICATE_REGISTRATION';

    public const TIN_MISMATCH = 'REJECTED_TIN_MISMATCH';

    public const INVALID_LICENSE_NUMBER = 'REJECTED_INVALID_LICENSE_NUMBER';

    public const EXPIRED_LICENSE = 'REJECTED_EXPIRED_LICENSE';

    public const INVALID_DATE = 'REJECTED_INVALID_DATE';

    public const REJECTED_BY_REVIEWER = 'REJECTED_BY_REVIEWER';

    /** The account is on hold: a person checks the licence. */
    public const ON_HOLD_REVIEW = 'ON_HOLD_MANUAL_REVIEW';

    /** A paper licence whose handwritten fields OCR could not read: a person reads them. */
    public const HANDWRITING_REVIEW = 'HANDWRITTEN_FIELDS_UNREADABLE';

    /** The TIN read is one digit off the business's: likely an OCR misread, so a person checks it. */
    public const TIN_UNCLEAR = 'TIN_POSSIBLY_MISREAD';

    /** The licence's expiry date has passed (set by the daily reminder run). */
    public const LICENSE_EXPIRED = 'LICENSE_EXPIRED';

    /** Attempts kept in the record's history. */
    private const HISTORY = 10;

    protected $fillable = [
        'key', 'business_id', 'location_id', 'document_key', 'document_sha256', 'status', 'reason_code', 'reason_detail',
        'layout', 'layout_validation_status', 'license_number', 'license_tin', 'issue_date', 'expiry_date', 'anomalies',
        'version_number', 'verified_at', 'checked_at', 'last_error', 'reminders_version', 'reminders_sent', 'history',
    ];

    protected function jsonAttributes(): array
    {
        return collect($this->fillable)->reject(fn ($field) => $field === 'key')
            ->mapWithKeys(fn ($field) => [$field => ['value', $field]])->all();
    }

    protected function jsonAttributeCasts(): array
    {
        return [
            'business_id' => 'integer', 'location_id' => 'integer', 'version_number' => 'integer', 'reminders_version' => 'integer',
            'issue_date' => 'date', 'expiry_date' => 'date', 'verified_at' => 'datetime', 'checked_at' => 'datetime',
            'anomalies' => 'array', 'reminders_sent' => 'array', 'history' => 'array',
        ];
    }

    public static function keyFor(int $businessId, ?int $locationId = null): string
    {
        return self::KEY_PREFIX.$businessId.($locationId ? '.branch.'.$locationId : '.main');
    }

    /** The licence record for an uploaded licence document. */
    public static function forDocument(PartnerDocument $document): self
    {
        $branch = $document->type === PartnerDocument::BRANCH_LICENCE ? $document->location_id : null;

        return static::firstOrNew(['key' => self::keyFor($document->business_id, $branch)], [
            'business_id' => $document->business_id, 'location_id' => $branch, 'version_number' => 0,
        ]);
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

    public function document(): ?PartnerDocument
    {
        return $this->document_key ? PartnerDocument::where('key', $this->document_key)->first() : null;
    }

    public function business(): ?PartnerBusiness
    {
        return PartnerBusiness::find($this->business_id);
    }

    public function isActive(): bool
    {
        return $this->status === self::VERIFIED;
    }

    /** Keep the attempt in the record's history (newest first, last few only). */
    public function remember(string $status, ?string $reason, ?string $by = 'system'): void
    {
        $this->history = array_slice([[
            'at' => now()->toIso8601String(), 'status' => $status, 'reason' => $reason,
            'sha256' => $this->document_sha256 ? substr($this->document_sha256, 0, 12) : null, 'by' => $by,
        ], ...($this->history ?? [])], 0, self::HISTORY);
    }

    /** "145-098-947" → "***-***-947" for logs and messages. */
    public static function maskTin(?string $tin): ?string
    {
        return $tin ? '***-***-'.substr($tin, -3) : null;
    }

    /** What the partner portal and Super Admin show. */
    public function summary(bool $full = false): array
    {
        return [
            'status' => $this->status,
            'retrying' => $this->status === self::PENDING && filled($this->last_error),
            'reason_code' => $this->reason_code,
            'reason' => LicenceMessages::reason($this->reason_code, $this->reason_detail),
            'layout' => $this->layout,
            'license_number' => $this->license_number,
            'license_tin' => $full ? PartnerBusiness::formatTin($this->license_tin) : self::maskTin($this->license_tin),
            'issue_date' => $this->issue_date?->toDateString(),
            'expiry_date' => $this->expiry_date?->toDateString(),
            'anomalies' => $this->anomalies ?? [],
            'version_number' => $this->version_number,
            'checked_at' => $this->checked_at?->toIso8601String(),
            'verified_at' => $this->verified_at?->toIso8601String(),
        ] + ($full ? ['history' => $this->history ?? [], 'last_error' => $this->last_error] : []);
    }
}
