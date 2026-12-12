<?php

namespace App\Services\LicenceVerification;

use App\Jobs\VerifyPartnerLicence;
use App\Models\ActivityLog;
use App\Models\PartnerBusiness;
use App\Models\PartnerDocument;
use App\Models\PartnerLicence as L;
use App\Models\PartnerLicenceAccount;
use App\Models\User;
use App\Notifications\PartnerPortalNotification;
use App\Services\BusinessIdentity;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * The automatic licence check. Steps run in a fixed order and the first failure decides:
 *
 *  0. hold gate      account ON_HOLD (or over the failure limit) → a person reviews it
 *  1. layout         the page matches a reference licence layout   → AUTO_REJECTED_LAYOUT_MISMATCH
 *  2. business       not suspended or archived, owner active       → REJECTED_INACTIVE_BUSINESS
 *  3. number, TIN    a valid licence number, TIN = business TIN    → REJECTED_INVALID_LICENSE_NUMBER / REJECTED_TIN_MISMATCH
 *  4. dates          expiry readable and not before today           → REJECTED_INVALID_DATE / REJECTED_EXPIRED_LICENSE
 *  5. retry limit    each failure counts; past the limit → ON_HOLD
 *
 * An OCR engine failure is not a failed check: the licence stays PENDING and is tried again.
 */
class LicenceVerifier
{
    /** A digital licence number: "BL" + digits, often "-" + more digits. A paper one: "B" + 6-8 digits. */
    private const NUMBER_FORMATS = ['digital' => '/^BL\d{6,16}(-\d{4,14})?$/', 'paper' => '/^B\d{6,8}$/'];

    public function __construct(private LicenceTextReader $reader, private LicenceParser $parser) {}

    /**
     * Start checking a newly uploaded licence. Uploading the same file again keeps its result
     * (and does not count as another attempt).
     */
    public function queue(PartnerDocument $document): L
    {
        $licence = L::forDocument($document);
        if ($licence->exists && $licence->document_sha256 === $document->sha256 && $licence->status !== L::PENDING) {
            return $licence;
        }

        $licence->fill([
            'document_key' => $document->key, 'document_sha256' => $document->sha256, 'status' => L::PENDING,
            'reason_code' => null, 'reason_detail' => null, 'layout' => null, 'layout_validation_status' => null,
            'license_number' => null, 'license_tin' => null, 'issue_date' => null, 'expiry_date' => null,
            'anomalies' => [], 'last_error' => null, 'checked_at' => null,
        ])->save();

        if (config('partner.licence_verification.enabled')) {
            VerifyPartnerLicence::dispatch($licence->key)->afterResponse();
        }

        return $licence;
    }

    /** Run the check on a PENDING licence. */
    public function verify(L $licence): L
    {
        $document = $licence->document();
        $business = $licence->business();
        if (! $document || ! $business || $licence->status !== L::PENDING || $document->sha256 !== $licence->document_sha256) {
            return $licence; // removed, replaced or already decided
        }
        $which = $this->which($licence, $business);
        $account = PartnerLicenceAccount::forBusiness($business->id);

        // 0. Hold gate: no automatic decision. What can be read is kept for the reviewer.
        if ($account->isOnHold()) {
            try {
                $this->keepRead($licence, $this->read($document));
            } catch (LicenceReadFailed) {
                // The reviewer reads the file itself.
            }

            return $this->toReviewer($licence, $business, L::ON_HOLD_REVIEW);
        }

        // 1. Layout.
        try {
            $parsed = $this->read($document);
        } catch (LicenceReadFailed $e) {
            Log::warning('Licence OCR failed', ['licence' => $licence->key, 'error' => $e->getMessage()]);
            $licence->fill([
                'last_error' => mb_substr($e->getMessage(), 0, 300), 'checked_at' => now(),
                'reason_code' => $e->getCode() === 404 ? L::FILE_UNAVAILABLE : null,
            ])->save();

            return $licence;
        }
        $this->keepRead($licence, $parsed);
        if (! $parsed->compliant()) {
            // Only a page that partly looked like a licence gets the "too small" hint.
            if ($this->tooSmall && $parsed->anchorScore >= 3) {
                $licence->reason_detail = 'The photo is too small to read: take it closer, with the whole licence filling the frame, or upload the PDF.';
            }

            return $this->fail($licence, $business, $account, L::LAYOUT_MISMATCH);
        }

        // 2. Business status.
        if (! $this->businessActive($business)) {
            return $this->fail($licence, $business, $account, L::INACTIVE_BUSINESS);
        }

        // The paper form's TIN and dates are handwritten: when OCR cannot read them a person does.
        if ($parsed->layout === 'paper' && (! $parsed->tin || ! $parsed->expiryDate)) {
            return $this->toReviewer($licence, $business, L::HANDWRITING_REVIEW);
        }

        // 3-4. Number, TIN, dates.
        if ($problem = $this->fieldProblem($licence, $business, $parsed->layout, $parsed->licenceNumber, $parsed->tin, $parsed->issueDate, $parsed->expiryDate)) {
            // OCR misreads a digit now and then (small or blurred photos); a TIN one digit off is
            // more likely that than a different business, so a person looks instead of a failure.
            if ($problem === L::TIN_MISMATCH && self::oneDigitOff($parsed->tin, $this->systemTin($licence, $business))) {
                return $this->toReviewer($licence, $business, L::TIN_UNCLEAR);
            }

            return $this->fail($licence, $business, $account, $problem);
        }

        return $this->pass($licence, $business, $account, $which, 'system');
    }

    /**
     * A super admin records the fields of a licence a person had to read (handwriting, hold)
     * and verifies it. The same checks apply; a problem is shown to the admin, not counted.
     *
     * @param  array{license_number: string, license_tin: string, issue_date: ?string, expiry_date: string}  $fields
     */
    public function verifyByReviewer(L $licence, array $fields, User $admin): L
    {
        $business = $licence->business();
        abort_unless($business && $licence->document(), 404);

        $layout = $licence->layout ?? (str_starts_with(LicenceParser::normaliseNumber($fields['license_number']), 'BL') ? 'digital' : 'paper');
        $tin = LicenceParser::normaliseTin($fields['license_tin']);
        $issue = $fields['issue_date'] ? CarbonImmutable::parse($fields['issue_date'], config('partner.licence_verification.timezone')) : null;
        $expiry = CarbonImmutable::parse($fields['expiry_date'], config('partner.licence_verification.timezone'));
        $licence->fill([
            'layout' => $layout, 'layout_validation_status' => 'COMPLIANT', 'license_tin' => $tin,
            'license_number' => LicenceParser::cleanNumber($fields['license_number']),
            'issue_date' => $issue?->toDateString(), 'expiry_date' => $expiry->toDateString(),
        ]);

        if (! $this->businessActive($business)) {
            throw ValidationException::withMessages(['license_number' => LicenceMessages::reason(L::INACTIVE_BUSINESS)]);
        }
        if ($problem = $this->fieldProblem($licence, $business, $layout, $licence->license_number, $tin, $issue, $expiry)) {
            $field = match ($problem) {
                L::TIN_MISMATCH => 'license_tin', L::INVALID_LICENSE_NUMBER, L::DUPLICATE_REGISTRATION => 'license_number', default => 'expiry_date'
            };
            throw ValidationException::withMessages([$field => LicenceMessages::reason($problem)]);
        }

        return $this->pass($licence, $business, PartnerLicenceAccount::forBusiness($business->id), $this->which($licence, $business), 'reviewer:'.$admin->id);
    }

    /** A super admin turns a licence down. Not counted as a failed attempt. */
    public function rejectByReviewer(L $licence, ?string $note, User $admin): L
    {
        $business = $licence->business();
        abort_unless($business, 404);
        $licence->fill(['status' => L::REJECTED, 'reason_code' => L::REJECTED_BY_REVIEWER, 'reason_detail' => $note ?: null, 'checked_at' => now()]);
        $licence->remember(L::REJECTED, L::REJECTED_BY_REVIEWER, 'reviewer:'.$admin->id);
        $licence->save();

        $business->markChanged($admin);
        $business->save();

        $which = $this->which($licence, $business);
        ActivityLog::record('partner', 'licence_rejected_by_reviewer', ['business' => $business->name, 'licence' => $which, 'note' => $note], $business, $admin);
        $this->notifyOwner($business, [ucfirst($which).' not accepted', LicenceMessages::reason(L::REJECTED_BY_REVIEWER, $note).' Please upload it again.']);

        return $licence;
    }

    /** A super admin takes the account off hold; licences waiting because of the hold are checked again. */
    public function release(PartnerBusiness $business, User $admin): void
    {
        $account = PartnerLicenceAccount::forBusiness($business->id);
        $account->fill([
            'account_verification_state' => PartnerLicenceAccount::ACTIVE, 'failed_retry_count' => 0,
            'released_by' => $admin->id, 'released_at' => now(), 'hold_reason' => null,
        ])->save();
        ActivityLog::record('partner', 'licence_hold_released', ['business' => $business->name], $business, $admin);
        $this->notifyOwner($business, LicenceMessages::released());

        L::forBusinesses([$business->id])->get()
            ->filter(fn (L $licence) => $licence->status === L::MANUAL_REVIEW && $licence->reason_code === L::ON_HOLD_REVIEW)
            ->each(function (L $licence) {
                $licence->fill(['status' => L::PENDING, 'reason_code' => null, 'reason_detail' => null])->save();
                VerifyPartnerLicence::dispatch($licence->key)->afterResponse();
            });
    }

    /** "business licence" or "licence for Kariakoo branch". */
    public function which(L $licence, PartnerBusiness $business): string
    {
        if (! $licence->location_id) {
            return 'business licence';
        }
        $label = $business->locations->firstWhere('id', $licence->location_id)?->label;

        return $label ? "licence for {$label}" : 'branch licence';
    }

    /** Photos narrower than this (shorter side, pixels) seldom read: the partner is told why. */
    private const SMALL_IMAGE = 650;

    /** Whether the licence being read is a small photo. */
    private bool $tooSmall = false;

    /** Red-channel cut-offs tried when the plain read does not match a layout (pink paper form). */
    private const RED_CUTOFFS = [125, 140, 110];

    /**
     * Read the file: turn it upright, read it as it is, and when that does not match a layout
     * read it again with the paper form's pink pattern filtered out at a few levels. Keeps the
     * read that matched best.
     */
    private function read(PartnerDocument $document): ParsedLicence
    {
        $disk = Storage::disk(config('partner.documents_disk'));
        if (! $disk->exists($document->path)) {
            throw new LicenceReadFailed('The stored licence file is missing.', code: 404);
        }
        $local = tempnam(sys_get_temp_dir(), 'licence');
        file_put_contents($local, $disk->get($document->path));
        $mime = (string) $document->mime;
        $size = $mime === 'application/pdf' ? false : @getimagesize($local);
        $this->tooSmall = $size && min($size[0], $size[1]) < self::SMALL_IMAGE;

        try {
            try {
                $rotation = $this->reader->orientation($local, $mime);
            } catch (LicenceReadFailed) {
                $rotation = 0; // read it as it is
            }
            $best = null;
            foreach ([null, ...self::RED_CUTOFFS] as $cutoff) {
                $parsed = $this->parser->parse($this->reader->read($local, $mime, $rotation, $cutoff));
                if ($parsed->compliant() && ($parsed->tin || $parsed->layout === 'digital')) {
                    return $parsed;
                }
                if (! $best || $parsed->quality() > $best->quality()) {
                    $best = $parsed;
                }
            }

            return $best;
        } finally {
            @unlink($local);
        }
    }

    /** The TIN the licence must carry: the branch's own TIN when it has one, otherwise the business's. */
    private function systemTin(L $licence, PartnerBusiness $business): ?string
    {
        $branch = $licence->location_id ? $business->locations->firstWhere('id', $licence->location_id) : null;

        return LicenceParser::normaliseTin($branch && ! $branch->uses_business_tin ? $branch->tin : $business->tin);
    }

    private static function oneDigitOff(?string $a, ?string $b): bool
    {
        if (! $a || ! $b || strlen($a) !== strlen($b)) {
            return false;
        }

        return count(array_diff_assoc(str_split($a), str_split($b))) === 1;
    }

    private function keepRead(L $licence, ParsedLicence $parsed): void
    {
        $licence->fill([
            'layout' => $parsed->layout, 'layout_validation_status' => $parsed->compliant() ? 'COMPLIANT' : 'NON_COMPLIANT',
            'license_number' => $parsed->licenceNumber, 'license_tin' => $parsed->tin,
            'issue_date' => $parsed->issueDate?->toDateString(), 'expiry_date' => $parsed->expiryDate?->toDateString(),
            'last_error' => null,
        ]);
    }

    /** Active: the business is not suspended or archived and its owner's account is open. */
    private function businessActive(PartnerBusiness $business): bool
    {
        return ! $business->isLocked() && (bool) $business->owner?->isActiveAccount();
    }

    /** The first problem with the licence's number, TIN or dates, as a reason code; null when fine. */
    private function fieldProblem(L $licence, PartnerBusiness $business, ?string $layout, ?string $number, ?string $tin, ?CarbonImmutable $issue, ?CarbonImmutable $expiry): ?string
    {
        $branch = $licence->location_id ? $business->locations->firstWhere('id', $licence->location_id) : null;

        // Licence number: readable, the right shape, and the number the partner entered (if any).
        $shape = LicenceParser::cleanNumber($number);
        $number = LicenceParser::normaliseNumber($number);
        $entered = LicenceParser::normaliseNumber($branch ? $branch->business_licence_number : $business->business_licence_number);
        $digits = fn (string $value) => preg_replace('/\D/', '', $value);
        if ($number === '' || ! preg_match(self::NUMBER_FORMATS[$layout ?? 'digital'] ?? '/^$/', $shape)
            || ($entered !== '' && $entered !== $number && $digits($entered) !== $digits($number))) {
            return L::INVALID_LICENSE_NUMBER;
        }

        $systemTin = $this->systemTin($licence, $business);
        if (! $tin || ! $systemTin || $tin !== $systemTin) {
            return L::TIN_MISMATCH;
        }

        $candidate = clone $business;
        $locations = $business->locations->toArray();
        if ($branch) {
            foreach ($locations as &$location) {
                if ($location['id'] === $branch->id) {
                    $location['business_licence_number'] = $number;
                }
            }
            unset($location);
        } else {
            $candidate->business_licence_number = $number;
        }
        if (BusinessIdentity::errors($candidate, $locations) !== []) {
            return L::DUPLICATE_REGISTRATION;
        }

        $today = $this->today();
        if (! $expiry || ($issue && $issue->greaterThan($expiry))) {
            return L::INVALID_DATE;
        }
        if ($expiry->lessThan($today)) {
            return L::EXPIRED_LICENSE;
        }

        // Not reasons to reject, but worth a reviewer's look.
        $anomalies = [];
        if ($issue) {
            $term = (int) $issue->diffInDays($expiry);
            if (abs($term - 365) > config('partner.licence_verification.term_tolerance_days')) {
                $anomalies[] = "Licence term is {$term} days, not about one year.";
            }
            if ($issue->greaterThan($today)) {
                $anomalies[] = 'Issue date is in the future.';
            }
        }
        $enteredExpiry = $branch ? $branch->business_licence_expires_on : $business->business_licence_expires_on;
        if ($enteredExpiry && $enteredExpiry->toDateString() !== $expiry->toDateString()) {
            $anomalies[] = 'Expiry date entered ('.$enteredExpiry->toDateString().') differs from the licence.';
        }
        $licence->anomalies = $anomalies;

        return null;
    }

    private function pass(L $licence, PartnerBusiness $business, PartnerLicenceAccount $account, string $which, string $by): L
    {
        DB::transaction(function () use ($licence, $account, $by, $business) {
            BusinessIdentity::lock();
            $candidate = clone $business;
            if (! $licence->location_id) {
                $candidate->business_licence_number = $licence->license_number;
            }
            $locations = $business->locations->toArray();
            foreach ($locations as &$location) {
                if ($licence->location_id && $location['id'] === $licence->location_id) {
                    $location['business_licence_number'] = $licence->license_number;
                }
            }
            unset($location);
            BusinessIdentity::validate($candidate, $locations);

            $version = (int) $licence->version_number + 1;
            $licence->fill([
                'status' => L::VERIFIED, 'reason_code' => null, 'reason_detail' => null, 'layout_validation_status' => 'COMPLIANT',
                'version_number' => $version, 'verified_at' => now(), 'checked_at' => now(),
                'reminders_version' => $version, 'reminders_sent' => [],
            ]);
            // The partner never types the licence number or expiry: they are read from the verified
            // business licence and filled in here, then locked (a re-upload must match them). A branch
            // keeps its own fields, and a business that already has them is left untouched.
            if (! $licence->location_id && ! $business->business_licence_number
                && $licence->license_number && $licence->expiry_date) {
                $business->forceFill([
                    'business_licence_number' => $licence->license_number,
                    'business_licence_expires_on' => $licence->expiry_date,
                ])->save();
            }

            $licence->remember(L::VERIFIED, null, $by);
            $licence->save();
            if ((int) $account->failed_retry_count !== 0 || ! $account->exists) {
                $account->failed_retry_count = 0;
                $account->save();
            }
        });

        ActivityLog::record('partner', 'licence_verified', [
            'business' => $business->name, 'licence' => $which, 'license_number' => $licence->license_number,
            'license_tin' => L::maskTin($licence->license_tin), 'expiry_date' => $licence->expiry_date?->toDateString(),
            'version_number' => $licence->version_number, 'layout' => $licence->layout,
            'source_file_ref' => $licence->document_key.'@'.substr((string) $licence->document_sha256, 0, 12), 'by' => $by,
        ], $business, $business->owner);
        $this->notifyOwner($business, LicenceMessages::verified($which, $licence->expiry_date));

        return $licence;
    }

    private function fail(L $licence, PartnerBusiness $business, PartnerLicenceAccount $account, string $reason): L
    {
        $held = DB::transaction(function () use ($licence, $account, $reason) {
            $account = $account->exists ? PartnerLicenceAccount::whereKey($account->getKey())->lockForUpdate()->first() : $account;
            $account->failed_retry_count = (int) $account->failed_retry_count + 1;
            $held = $account->failed_retry_count > PartnerLicenceAccount::maxFailed();
            if ($held) {
                $account->fill(['account_verification_state' => PartnerLicenceAccount::ON_HOLD, 'held_at' => now(), 'hold_reason' => $reason]);
            }
            $account->save();

            $licence->fill(['status' => L::REJECTED, 'reason_code' => $reason, 'checked_at' => now()]);
            $licence->remember(L::REJECTED, $reason);
            $licence->save();

            return $held ? false : $account->attemptsLeft();
        });

        $which = $this->which($licence, $business);
        ActivityLog::record('partner', 'licence_rejected', [
            'business' => $business->name, 'licence' => $which, 'reason_code' => $reason,
            'source_file_ref' => $licence->document_key.'@'.substr((string) $licence->document_sha256, 0, 12),
            'on_hold' => $held === false ? 'yes' : null,
        ], $business, $business->owner);

        if ($held === false) {
            $failed = PartnerLicenceAccount::forBusiness($business->id)->failed_retry_count;
            $this->notifyOwner($business, LicenceMessages::held($which));
            $this->notifyAdmins(LicenceMessages::adminHeld($business->name, $failed));
        } else {
            $this->notifyOwner($business, LicenceMessages::failed($which, LicenceMessages::reason($reason, $licence->reason_detail), $held));
        }

        return $licence;
    }

    private function toReviewer(L $licence, PartnerBusiness $business, string $reason): L
    {
        $licence->fill(['status' => L::MANUAL_REVIEW, 'reason_code' => $reason, 'checked_at' => now()]);
        $licence->remember(L::MANUAL_REVIEW, $reason);
        $licence->save();

        $which = $this->which($licence, $business);
        ActivityLog::record('partner', 'licence_sent_for_review', ['business' => $business->name, 'licence' => $which, 'reason_code' => $reason], $business, $business->owner);
        $this->notifyOwner($business, LicenceMessages::manualReview(ucfirst($which), LicenceMessages::reason($reason)));
        $this->notifyAdmins(LicenceMessages::adminReview($business->name, $which, LicenceMessages::reason($reason)));

        return $licence;
    }

    public function today(): CarbonImmutable
    {
        return CarbonImmutable::now(config('partner.licence_verification.timezone'))->startOfDay();
    }

    /** @param  array{0: string, 1: string}  $message */
    public function notifyOwner(PartnerBusiness $business, array $message): void
    {
        $this->send($business->owner, $message, '/partner-dashboard');
    }

    /** @param  array{0: string, 1: string}  $message */
    private function notifyAdmins(array $message): void
    {
        User::withPortalRole(['super_admin'])->get()->filter->isActiveAccount()
            ->each(fn (User $admin) => $this->send($admin, $message, '/super-admin'));
    }

    /** A notice that cannot be sent (mail down) is logged; it never undoes the check. */
    private function send(?User $user, array $message, string $url): void
    {
        if (! $user) {
            return;
        }
        try {
            $user->notify(new PartnerPortalNotification(ucfirst($message[0]), $message[1], $url));
        } catch (\Throwable $e) {
            Log::error('Licence notice not sent', ['user' => $user->id, 'subject' => $message[0], 'error' => $e->getMessage()]);
        }
    }
}
