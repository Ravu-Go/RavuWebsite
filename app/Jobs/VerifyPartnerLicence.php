<?php

namespace App\Jobs;

use App\Models\PartnerLicence;
use App\Services\LicenceVerification\LicenceVerifier;
use Illuminate\Foundation\Bus\Dispatchable;

/**
 * Checks one uploaded licence. Dispatched ->afterResponse(), so it runs in the web process
 * once the partner has their answer and needs no queue worker. A check that did not finish
 * (OCR missing, server restarted) stays PENDING and `partner:verify-licences` picks it up.
 */
class VerifyPartnerLicence
{
    use Dispatchable;

    public function __construct(public string $licenceKey) {}

    public function handle(LicenceVerifier $verifier): void
    {
        $licence = PartnerLicence::where('key', $this->licenceKey)->first();
        if ($licence) {
            $verifier->verify($licence);
        }
    }
}
