<?php

namespace App\Console\Commands;

use App\Models\PartnerLicence;
use App\Services\LicenceVerification\LicenceVerifier;
use Illuminate\Console\Command;

/** Checks licences still PENDING: an upload whose check did not finish, or one the OCR engine failed on. */
class VerifyPartnerLicences extends Command
{
    protected $signature = 'partner:verify-licences';

    protected $description = 'Check uploaded partner business licences that are still waiting';

    public function handle(LicenceVerifier $verifier): int
    {
        if (! config('partner.licence_verification.enabled')) {
            return self::SUCCESS;
        }
        $pending = PartnerLicence::all()->filter(fn (PartnerLicence $licence) => $licence->status === PartnerLicence::PENDING
            // Leave a fresh upload to its own after-response check.
            && $licence->updated_at?->lt(now()->subMinutes(2)));

        foreach ($pending as $licence) {
            $result = $verifier->verify($licence);
            $this->line("{$licence->key}: {$result->status}".($result->last_error ? " ({$result->last_error})" : ''));
        }
        $this->info($pending->count().' licence(s) checked.');

        return self::SUCCESS;
    }
}
