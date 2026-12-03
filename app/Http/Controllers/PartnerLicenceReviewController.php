<?php

namespace App\Http\Controllers;

use App\Models\PartnerBusiness;
use App\Models\PartnerLicence;
use App\Services\LicenceVerification\LicenceVerifier;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/** Super admins follow up licence checks a person has to finish: manual reviews and holds. */
class PartnerLicenceReviewController extends Controller
{
    public function __construct(private LicenceVerifier $verifier) {}

    /** Record the fields read from the licence by eye and verify it. */
    public function verify(Request $request, PartnerBusiness $business, int $licence): RedirectResponse
    {
        $record = $this->licence($business, $licence);
        $fields = $request->validate([
            'license_number' => ['required', 'string', 'max:50'],
            'license_tin' => ['required', 'string', 'max:20'],
            'issue_date' => ['nullable', 'date_format:Y-m-d'],
            'expiry_date' => ['required', 'date_format:Y-m-d'],
        ]);
        $this->verifier->verifyByReviewer($record, $fields + ['issue_date' => null], $request->user());

        return back()->with('success', 'Licence verified.');
    }

    public function reject(Request $request, PartnerBusiness $business, int $licence): RedirectResponse
    {
        $record = $this->licence($business, $licence);
        $note = $request->validate(['note' => ['nullable', 'string', 'max:300']])['note'] ?? null;
        $this->verifier->rejectByReviewer($record, $note, $request->user());

        return back()->with('success', 'Licence rejected. The partner was asked to upload it again.');
    }

    /** Take the business off hold: its count of failed checks starts again. */
    public function release(Request $request, PartnerBusiness $business): RedirectResponse
    {
        $this->verifier->release($business, $request->user());

        return back()->with('success', "{$business->name} is off hold.");
    }

    /** A licence check of this business (its key carries the business id), never another's. */
    private function licence(PartnerBusiness $business, int $id): PartnerLicence
    {
        $licence = PartnerLicence::whereKey($id)->first();
        abort_unless($licence && $licence->business_id === $business->id, 404);

        return $licence;
    }
}
