<?php

namespace App\Console\Commands;

use App\Models\ActivityLog;
use App\Models\PartnerLicence;
use App\Services\LicenceVerification\LicenceMessages;
use App\Services\LicenceVerification\LicenceVerifier;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;

/**
 * Daily (08:00 Dar es Salaam): reminds partners 30, 14 and 7 days before a verified licence
 * expires, and marks it EXPIRED once its expiry date has passed.
 *
 * Safe to run more than once a day: each reminder is recorded against the licence's
 * version_number before it is sent, so it goes out once per verified version. A missed run
 * sends only the nearest reminder due (14 days, not also 30). A new verified version starts
 * the reminders again.
 */
class SendLicenceReminders extends Command
{
    protected $signature = 'partner:licence-reminders';

    protected $description = 'Send business licence expiry reminders and mark expired licences';

    public function handle(LicenceVerifier $verifier): int
    {
        $today = $verifier->today();
        $thresholds = collect(config('partner.licence_verification.reminder_days'))->map(fn ($days) => (int) $days)->sort()->values();
        $sent = $expired = 0;

        $licences = PartnerLicence::all()->filter(fn (PartnerLicence $licence) => $licence->status === PartnerLicence::VERIFIED && $licence->expiry_date);
        foreach ($licences as $licence) {
            $business = $licence->business();
            if (! $business) {
                continue;
            }
            if ((int) $licence->reminders_version !== (int) $licence->version_number) {
                $licence->fill(['reminders_version' => $licence->version_number, 'reminders_sent' => []]);
            }
            $done = $licence->reminders_sent ?? [];
            $expiry = CarbonImmutable::parse($licence->expiry_date->toDateString(), config('partner.licence_verification.timezone'));
            $days = (int) $today->diffInDays($expiry, false);
            $which = $verifier->which($licence, $business);

            // Valid through its expiry date (as the upload check says); expired the day after.
            if ($days < 0) {
                $licence->fill(['status' => PartnerLicence::EXPIRED, 'reason_code' => PartnerLicence::LICENSE_EXPIRED,
                    'reminders_sent' => [...$done, 'expired' => now()->toIso8601String()]]);
                $licence->remember(PartnerLicence::EXPIRED, PartnerLicence::LICENSE_EXPIRED);
                $licence->save();
                ActivityLog::record('partner', 'licence_expired', ['business' => $business->name, 'licence' => $which, 'expiry_date' => $expiry->toDateString(), 'version_number' => $licence->version_number], $business, $business->owner);
                $verifier->notifyOwner($business, LicenceMessages::expired(ucfirst($which), $expiry));
                $expired++;

                continue;
            }

            $due = $thresholds->first(fn (int $threshold) => $days <= $threshold);
            if ($due === null || isset($done[(string) $due])) {
                $licence->isDirty() && $licence->save();

                continue;
            }
            // Record first, so a second run cannot send it again; the nearer reminder covers the ones before it.
            foreach ($thresholds->filter(fn (int $threshold) => $threshold >= $due) as $threshold) {
                $done[(string) $threshold] ??= $threshold === $due ? now()->toIso8601String() : 'skipped';
            }
            $licence->reminders_sent = $done;
            $licence->save();
            $verifier->notifyOwner($business, LicenceMessages::reminder(ucfirst($which), $expiry, $days));
            $sent++;
        }

        $this->info("{$sent} reminder(s) sent, {$expired} licence(s) marked expired.");

        return self::SUCCESS;
    }
}
