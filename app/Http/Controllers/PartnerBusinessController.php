<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\BusinessTypeList;
use App\Models\PartnerBranchProfile;
use App\Models\PartnerBusiness;
use App\Models\PartnerBusinessLocation;
use App\Models\PartnerBusinessProfile;
use App\Models\PartnerBusinessType;
use App\Models\PartnerDocument;
use App\Models\PartnerLicence;
use App\Models\PartnerLogo;
use App\Models\PartnerOfferTypes;
use App\Models\User;
use App\Services\BusinessIdentity;
use App\Services\LicenceVerification\LicenceVerifier;
use App\Services\RavuApp\AppDatabase;
use App\Support\AppSchema;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Partner business registration in the partner portal.
 *
 * Business details and branches are the RAVU app's shop and shop_locations rows, checked with
 * the same rules as the RAVU API's merchant endpoints. Documents are private files on the
 * website (see config partner.documents), one per type.
 */
class PartnerBusinessController extends Controller
{
    /** The RAVU API's file types for private uploads: images or PDF. */
    private const FILE_TYPES = 'mimetypes:image/jpeg,image/png,image/webp,application/pdf';

    private const EXTENSIONS = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'application/pdf' => 'pdf'];

    /** A logo is a picture only (no SVG: it could carry script), up to 2 MB. */
    private const LOGO_TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];

    private const LOGO_MAX_KB = 2048;

    /** Create the partner's business, or update it. */
    public function save(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $business = PartnerBusiness::ownedBy($user);
        $this->ensureEditable($business);

        $request->merge([
            'tin' => preg_replace('/[\s-]/', '', (string) $request->input('tin')),
            'phone' => AppDatabase::phone((string) $request->input('phone')) ?? $request->input('phone'),
            // BRELA numbers are shown in capitals; spaces around the parts don't matter.
            'brela_number' => Str::upper(trim(preg_replace('/\s+/', ' ', (string) $request->input('brela_number')))),
            'operating_hours' => self::tidyHours($request->input('operating_hours')),
        ]);
        $regions = self::regions();
        $bounds = config('tanzania.bounds');
        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'business_type' => ['required', 'string', Rule::in(self::businessTypeOptions())],
            'business_category' => ['required', 'string', 'max:60'],
            'description' => ['nullable', 'string', 'max:4000'],
            'offer_types' => ['required', 'array', 'min:1'],
            'offer_types.*' => ['string', 'in:'.implode(',', array_keys(PartnerOfferTypes::TYPES))],
            'phone' => ['required', 'regex:/^\+255[67][0-9]{8}$/'],
            'address' => ['required', 'string', 'max:255'],
            'area_code' => $this->areaRules(),
            'tin' => ['required', 'regex:/^[0-9]{9}$/'],
            // The licence number and expiry are read from the uploaded business licence, not typed.
            // They stay accepted as an optional pair (both or neither) for older clients and tests.
            'business_licence_number' => ['nullable', 'required_with:business_licence_expires_on', 'string', 'max:50'],
            'business_licence_expires_on' => ['nullable', 'required_with:business_licence_number', 'date_format:Y-m-d', 'after:today'],
            'consent_confirmed' => ['accepted'],
            'brela_number' => ['required', 'string', 'max:30', 'regex:/^[A-Z0-9][A-Z0-9\/.\- ]*$/'],
            'region' => ['required', 'string', Rule::in(array_keys($regions))],
            'district' => ['required', 'string', Rule::in(is_string($request->input('region')) ? ($regions[$request->input('region')] ?? []) : [])],
            'latitude' => ['nullable', 'required_with:longitude', 'numeric', 'between:'.implode(',', $bounds['lat'])],
            'longitude' => ['nullable', 'required_with:latitude', 'numeric', 'between:'.implode(',', $bounds['lng'])],
            'coverage' => ['nullable', 'string', Rule::in(array_keys(PartnerBusinessProfile::COVERAGE))],
            'coverage_regions' => ['nullable', 'array', 'required_if:coverage,regions'],
            'coverage_regions.*' => ['string', 'distinct', Rule::in(array_keys($regions))],
            'operating_hours' => ['nullable', 'array:'.implode(',', array_keys(PartnerBusinessProfile::DAYS))],
            'operating_hours.*.mode' => ['required', Rule::in(PartnerBusinessProfile::DAY_MODES)],
            'operating_hours.*.opens' => ['nullable', 'required_if:operating_hours.*.mode,open', 'date_format:H:i'],
            'operating_hours.*.closes' => ['nullable', 'required_if:operating_hours.*.mode,open', 'date_format:H:i', 'different:operating_hours.*.opens'],
        ], [
            'phone.regex' => 'Enter a Tanzanian mobile number, e.g. 0712 345 678.',
            'tin.regex' => 'A TIN has 9 digits, e.g. 123-456-789.',
            'business_licence_expires_on.after' => 'This licence has expired. Renew it, then enter the new expiry date.',
            'consent_confirmed.accepted' => 'Confirm the details are correct and that RAVU may review them.',
            'offer_types.required' => 'Choose products, services or both.',
            'offer_types.min' => 'Choose products, services or both.',
            'offer_types.*.in' => 'Choose products, services or both.',
            'business_type.required' => 'Choose your business category.',
            'business_type.in' => 'Choose a business category from the list.',
            'brela_number.required' => 'Enter your BRELA registration number.',
            'brela_number.regex' => 'Use only the letters, numbers, dashes and slashes on your BRELA certificate.',
            'region.required' => 'Choose your region.',
            'region.in' => 'Choose a region from the list.',
            'district.required' => 'Choose your district.',
            'district.in' => 'Choose a district in the region you chose.',
            'latitude.between' => 'This point is outside Tanzania. Check the latitude (it starts with a minus, e.g. -6.7924).',
            'longitude.between' => 'This point is outside Tanzania. Check the longitude, e.g. 39.2083.',
            'latitude.required_with' => 'Enter both the latitude and the longitude, or neither.',
            'longitude.required_with' => 'Enter both the latitude and the longitude, or neither.',
            'coverage_regions.required_if' => 'Choose the regions you serve.',
            'operating_hours.*.opens.required_if' => 'Enter the opening time.',
            'operating_hours.*.closes.required_if' => 'Enter the closing time.',
            'operating_hours.*.closes.different' => 'The closing time must differ from the opening time.',
        ], [
            // On the form the broad section is the "Business category" and the specific kind the "Business type".
            'business_category' => 'business type',
            'description' => 'business description',
            'brela_number' => 'BRELA registration number',
        ]);
        $profile = self::profileFrom($data);
        $data = array_diff_key($data, array_flip(PartnerBusinessProfile::FIELDS));
        $data['consent_confirmed'] = true;
        // A partner may type a type that isn't listed; one that matches a listed type takes its spelling.
        $data['business_category'] = BusinessTypeList::canonical($data['business_category']);
        // Kept beside the business (the shops table has no column for it), and not reviewed by RAVU.
        $offerTypes = $data['offer_types'];
        $businessType = $data['business_type'];
        unset($data['offer_types'], $data['business_type']);
        // The partner doesn't type the licence number/expiry; an empty value means "not set", so
        // store null (keeping the both-null pair) rather than an empty string. An absent value is
        // left untouched, so a licence already read and locked in is not wiped on an edit.
        foreach (['business_licence_number', 'business_licence_expires_on'] as $field) {
            if (array_key_exists($field, $data) && $data[$field] === '') {
                $data[$field] = null;
            }
        }

        $created = ! $business;
        $changed = false;
        $typesChanged = false;
        DB::transaction(function () use (&$business, &$changed, &$typesChanged, $user, $data, $offerTypes, $businessType, $profile) {
            BusinessIdentity::lock();
            $business = $business ? PartnerBusiness::whereKey($business->id)->lockForUpdate()->firstOrFail() : new PartnerBusiness;
            $this->ensureEditable($business);
            $business->fill($data);
            BusinessIdentity::validate($business, []);
            // Checked under the same lock as the TIN, so two partners can't claim one number at once.
            if (PartnerBusinessProfile::brelaTaken($profile['brela_number'], $business->id)) {
                throw ValidationException::withMessages(['brela_number' => 'Another business is already registered with this BRELA number.']);
            }
            if (! $business->exists) {
                $business->forceFill(['owner_id' => $user->id, 'status' => 'pending', 'created_by' => $user->id]);
            }
            if ($business->exists) {
                $profileChanged = PartnerBusinessProfile::store($business->id, $profile);
                if (! $business->isDirty() && ! $profileChanged['reviewed']) {
                    $typesChanged = PartnerOfferTypes::store($business->id, $offerTypes);
                    $typesChanged = PartnerBusinessType::store($business->id, $businessType) || $typesChanged || $profileChanged['other'];

                    return;
                }
            }
            $business->markChanged($user);
            $business->save();
            $changed = true;
            PartnerOfferTypes::store($business->id, $offerTypes);
            PartnerBusinessType::store($business->id, $businessType);
            PartnerBusinessProfile::store($business->id, $profile);

            // Like the RAVU API: a new business operates from its registered address until branches are added.
            if (! $business->locations()->exists()) {
                $business->locations()->create([
                    'label' => 'Main location', 'address' => $business->address, 'area_code' => $business->area_code,
                    'phone' => $business->phone, 'is_primary' => true,
                ]);
            }
        });

        if (! $changed && ! $typesChanged) {
            return back()->with('success', 'No changes to save.');
        }
        ActivityLog::record('partner', 'business_profile_saved', ['business' => $business->name, 'created' => $created], $user);

        return back()->with('success', match (true) {
            $created => 'Business registered. Next, upload your documents, then add your offerings.',
            $changed => 'Business details saved. RAVU will review the changes.',
            // Only products/services changed: that is the partner's own description, not reviewed.
            default => 'Business details saved.',
        });
    }

    /** Replace the business's branches (at least one, exactly one primary). */
    public function saveLocations(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $business = $this->business($user);

        $locations = collect((array) $request->input('locations'))->map(fn ($location) => is_array($location) ? array_merge($location, [
            'phone' => filled($location['phone'] ?? null) ? (AppDatabase::phone((string) $location['phone']) ?? $location['phone']) : null,
            'tin' => filled($location['tin'] ?? null) ? preg_replace('/[\s-]/', '', (string) $location['tin']) : null,
        ]) : $location)->values()->all();
        $request->merge(['locations' => $locations]);
        $regions = self::regions();
        $bounds = config('tanzania.bounds');
        // A district must be one of its own row's region.
        $districtRules = collect($locations)->mapWithKeys(fn ($location, $i) => ["locations.{$i}.district" => ['required', 'string', Rule::in(
            is_array($location) && is_string($location['region'] ?? null) ? ($regions[$location['region']] ?? []) : []
        )]])->all();

        $data = $request->validate([
            'locations' => ['required', 'array', 'min:1', 'max:50'],
            // A saved branch keeps its id, so whatever belongs to it (its licence document) stays with it.
            'locations.*.id' => ['nullable', 'integer', 'distinct', Rule::in($business->locations->pluck('id')->all())],
            'locations.*.label' => ['required', 'string', 'max:120'],
            'locations.*.address' => ['required', 'string', 'max:255'],
            'locations.*.area_code' => $this->areaRules(),
            'locations.*.phone' => ['nullable', 'regex:/^\+255[67][0-9]{8}$/'],
            'locations.*.is_primary' => ['boolean'],
            'locations.*.uses_business_tin' => ['boolean'],
            'locations.*.tin' => ['nullable', 'required_if:locations.*.uses_business_tin,false', 'regex:/^[0-9]{9}$/'],
            'locations.*.uses_business_licence' => ['boolean'],
            'locations.*.business_licence_number' => ['nullable', 'required_if:locations.*.uses_business_licence,false', 'string', 'max:50'],
            'locations.*.business_licence_expires_on' => ['nullable', 'required_if:locations.*.uses_business_licence,false', 'date_format:Y-m-d', 'after:today'],
            'locations.*.region' => ['required', 'string', Rule::in(array_keys($regions))],
            ...$districtRules,
            'locations.*.latitude' => ['nullable', 'required_with:locations.*.longitude', 'numeric', 'between:'.implode(',', $bounds['lat'])],
            'locations.*.longitude' => ['nullable', 'required_with:locations.*.latitude', 'numeric', 'between:'.implode(',', $bounds['lng'])],
        ], [
            'locations.*.phone.regex' => 'Enter a Tanzanian mobile number, e.g. 0712 345 678.',
            'locations.*.tin.regex' => 'A TIN has 9 digits.',
            'locations.*.tin.required_if' => 'Enter this branch’s TIN, or tick “Same TIN as the business”.',
            'locations.*.business_licence_number.required_if' => 'Enter this branch’s licence number, or tick “Same licence as the business”.',
            'locations.*.business_licence_expires_on.required_if' => 'Enter this branch’s licence expiry date.',
            'locations.*.business_licence_expires_on.after' => 'This licence has expired.',
            'locations.*.region.required' => 'Choose this branch’s region.',
            'locations.*.region.in' => 'Choose a region from the list.',
            'locations.*.district.required' => 'Choose this branch’s district.',
            'locations.*.district.in' => 'Choose a district in the region you chose.',
            'locations.*.latitude.between' => 'This point is outside Tanzania. Check the latitude (it starts with a minus, e.g. -6.7924).',
            'locations.*.longitude.between' => 'This point is outside Tanzania. Check the longitude, e.g. 39.2083.',
            'locations.*.latitude.required_with' => 'Enter both the latitude and the longitude, or neither.',
            'locations.*.longitude.required_with' => 'Enter both the latitude and the longitude, or neither.',
        ]);

        $rows = collect($data['locations'])->map(function (array $location) {
            $sharesTin = (bool) ($location['uses_business_tin'] ?? true);
            $sharesLicence = (bool) ($location['uses_business_licence'] ?? true);

            return [
                'id' => isset($location['id']) ? (int) $location['id'] : null,
                'label' => trim($location['label']), 'address' => trim($location['address']), 'area_code' => $location['area_code'],
                'phone' => $location['phone'] ?? null, 'is_primary' => (bool) ($location['is_primary'] ?? false),
                // Shared details are never stored twice: a sharing branch keeps its own fields empty.
                'uses_business_tin' => $sharesTin, 'tin' => $sharesTin ? null : $location['tin'],
                'uses_business_licence' => $sharesLicence,
                'business_licence_number' => $sharesLicence ? null : $location['business_licence_number'],
                'business_licence_expires_on' => $sharesLicence ? null : $location['business_licence_expires_on'],
                // Kept beside the branch (see PartnerBranchProfile), not in shop_locations.
                'profile' => [
                    'region' => $location['region'], 'district' => $location['district'],
                    'latitude' => filled($location['latitude'] ?? null) ? round((float) $location['latitude'], 6) : null,
                    'longitude' => filled($location['longitude'] ?? null) ? round((float) $location['longitude'], 6) : null,
                ],
            ];
        });
        if ($rows->where('is_primary', true)->count() > 1) {
            throw ValidationException::withMessages(['locations' => 'Mark only one branch as the main location.']);
        }
        if ($rows->where('is_primary', true)->isEmpty()) {
            $rows->transform(fn ($row, $i) => $i === 0 ? ['is_primary' => true] + $row : $row);
        }

        $keptIds = $rows->pluck('id')->filter()->all();
        $removed = $business->locations->pluck('id')->diff($keptIds)->values();
        // A branch that now shares the business licence, or is removed, no longer has a licence document.
        $staleDocuments = PartnerDocument::whereIn('key', $removed
            ->merge($rows->filter(fn ($row) => $row['id'] && $row['uses_business_licence'])->pluck('id'))
            ->map(fn ($id) => PartnerDocument::keyForBranch($business->id, (int) $id))->all())->get();

        DB::transaction(function () use ($business, $rows, $removed, $staleDocuments, $user) {
            BusinessIdentity::lock();
            $business = PartnerBusiness::whereKey($business->id)->lockForUpdate()->firstOrFail();
            $this->ensureEditable($business);
            BusinessIdentity::validate($business, $rows->all());
            // Clear the main flag first and save the main branch last, so the API's
            // "one primary per business" index never sees two at once.
            $business->locations()->update(['is_primary' => false]);
            if ($removed->isNotEmpty()) {
                $business->locations()->whereIn('id', $removed->all())->delete();
            }
            $existing = $business->locations()->get()->keyBy('id');
            foreach ($rows->sortBy('is_primary') as $row) {
                $attributes = collect($row)->except(['id', 'profile'])->all();
                if ($row['id']) {
                    $location = $existing->get($row['id']);
                    $location->fill($attributes)->save();
                } else {
                    $location = $business->locations()->create($attributes);
                }
                PartnerBranchProfile::store($business->id, $location->id, $row['profile']);
            }
            PartnerBranchProfile::forget($removed->all());
            $staleDocuments->each->delete();
            // Their licence checks go with them (no reminders for a licence that is gone).
            PartnerLicence::whereIn('key', $staleDocuments->map(fn (PartnerDocument $document) => PartnerLicence::keyFor($business->id, $document->location_id))->all())->delete();
            $business->markChanged($user);
            $business->save();
        });
        $disk = Storage::disk(config('partner.documents_disk'));
        $staleDocuments->each(fn (PartnerDocument $document) => $document->path && $disk->delete($document->path));
        ActivityLog::record('partner', 'primary_location_saved', ['business' => $business->name, 'branches' => $rows->count()], $user);

        return back()->with('success', $rows->count() === 1 ? 'Branch saved.' : "{$rows->count()} branches saved.");
    }

    /** Upload (or replace) one registration document. */
    public function upload(Request $request, string $type, LicenceVerifier $verifier): RedirectResponse|JsonResponse
    {
        $types = config('partner.documents');
        abort_unless(isset($types[$type]), 404);
        /** @var User $user */
        $user = $request->user();
        $business = $this->business($user);
        $this->validateFile($request);

        $label = $types[$type]['label'];
        $document = $this->storeDocument($request, $business, PartnerDocument::keyFor($business->id, $type), ['type' => $type], $type);
        ActivityLog::record('partner', 'document_uploaded', ['business' => $business->name, 'type' => $type, 'filename' => $label], $user);
        $licence = $type === 'business_licence' ? $verifier->queue($document) : null;

        // The portal uploads with a plain request so it can show its own message for any
        // server error (a web server's 413, for one); a form post still gets a redirect.
        if ($request->wantsJson()) {
            return response()->json(['message' => "{$label} uploaded.", 'file' => $document->summary(), 'licence_check' => $licence?->summary()]);
        }

        return back()->with('success', "{$label} uploaded.");
    }

    /**
     * Upload (or replace) the business's optional logo. It is not a registration document: the
     * business does not go back for review, but the upload is logged for RAVU.
     */
    public function uploadLogo(Request $request): RedirectResponse|JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $business = $this->business($user);
        $request->validate(['file' => ['required', 'file', 'mimetypes:'.implode(',', array_keys(self::LOGO_TYPES)), 'max:'.self::LOGO_MAX_KB]], [
            'file.required' => 'Choose a picture for your logo.',
            'file.uploaded' => 'The logo must be 2 MB or smaller.',
            'file.mimetypes' => 'Upload the logo as a JPG, PNG or WebP picture.',
            'file.max' => 'The logo must be 2 MB or smaller.',
        ]);

        $file = $request->file('file');
        $mime = $file->getMimeType();
        $disk = Storage::disk(config('partner.documents_disk'));
        $path = $disk->putFileAs("partner-logos/{$business->id}", $file, Str::lower((string) Str::ulid()).'.'.self::LOGO_TYPES[$mime], 'private');
        if (! $path) {
            throw ValidationException::withMessages(['file' => 'The logo could not be saved. Please try again.']);
        }

        $previous = null;
        try {
            DB::transaction(function () use ($business, $file, $path, $mime, $user, &$previous) {
                $business = PartnerBusiness::whereKey($business->id)->lockForUpdate()->firstOrFail();
                $this->ensureEditable($business);
                $logo = PartnerLogo::firstOrNew(['key' => PartnerLogo::keyFor($business->id)]);
                $previous = $logo->path;
                $logo->fill([
                    'business_id' => $business->id, 'path' => $path, 'mime' => $mime, 'size' => $file->getSize(),
                    'sha256' => hash_file('sha256', $file->getRealPath()), 'uploaded_by' => $user->id, 'uploaded_at' => now(),
                ])->save();
            });
        } catch (\Throwable $e) {
            $disk->delete($path);
            throw $e;
        }
        if ($previous && $previous !== $path) {
            $disk->delete($previous);
        }
        ActivityLog::record('partner', 'business_logo_saved', ['business' => $business->name, 'removed' => false], $user);

        if ($request->wantsJson()) {
            return response()->json(['message' => 'Logo saved.']);
        }

        return back()->with('success', 'Logo saved.');
    }

    public function destroyLogo(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $business = $this->business($user);
        $logo = PartnerLogo::forBusiness($business->id);
        if (! $logo) {
            return back()->with('success', 'No logo to remove.');
        }
        $path = $logo->path;
        $logo->delete();
        if ($path) {
            Storage::disk(config('partner.documents_disk'))->delete($path);
        }
        ActivityLog::record('partner', 'business_logo_saved', ['business' => $business->name, 'removed' => true], $user);

        return back()->with('success', 'Logo removed.');
    }

    /** The partner sees their own logo. */
    public function showLogo(Request $request): StreamedResponse
    {
        $business = PartnerBusiness::ownedBy($request->user());
        abort_unless($business, 404);

        return self::streamLogo(PartnerLogo::forBusiness($business->id), 'private, max-age=86400');
    }

    /** Stream a logo picture inline, or 404 when there is none. */
    public static function streamLogo(?PartnerLogo $logo, string $cacheControl): StreamedResponse
    {
        $disk = Storage::disk(config('partner.documents_disk'));
        abort_unless($logo && $logo->path && isset(self::LOGO_TYPES[$logo->mime]) && $disk->exists($logo->path), 404);

        return $disk->response($logo->path, null, [
            'Content-Type' => $logo->mime,
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; sandbox",
            'Cache-Control' => $cacheControl,
        ], 'inline');
    }

    /** Upload (or replace) the business licence of a branch that has its own licence. */
    public function uploadBranchLicence(Request $request, int $location, LicenceVerifier $verifier): RedirectResponse|JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $business = $this->business($user);
        $branch = $business->locations->firstWhere('id', $location);
        abort_unless($branch, 404);
        if ($branch->uses_business_licence) {
            throw ValidationException::withMessages(['file' => 'This branch uses the business licence. Choose “Own licence” for it and save, then attach its licence.']);
        }
        $this->validateFile($request);

        $document = $this->storeDocument($request, $business, PartnerDocument::keyForBranch($business->id, $branch->id),
            ['type' => PartnerDocument::BRANCH_LICENCE, 'location_id' => $branch->id], "branch-{$branch->id}-licence");
        ActivityLog::record('partner', 'document_uploaded', ['business' => $business->name, 'type' => PartnerDocument::BRANCH_LICENCE, 'filename' => "Licence for {$branch->label}"], $user);
        $licence = $verifier->queue($document);

        $message = "Licence for {$branch->label} uploaded.";
        if ($request->wantsJson()) {
            return response()->json(['message' => $message, 'file' => $document->summary(), 'licence_check' => $licence->summary()]);
        }

        return back()->with('success', $message);
    }

    /** The partner opens the licence of one of their own branches. */
    public function showBranchLicence(Request $request, int $location): StreamedResponse
    {
        $business = PartnerBusiness::ownedBy($request->user());
        abort_unless($business, 404);
        $branch = $business->locations->firstWhere('id', $location);
        abort_unless($branch, 404);

        return $this->streamBranchLicence($business, $branch);
    }

    /** A super admin opens a branch's licence; every access is logged. */
    public function showBranchLicenceForAdmin(Request $request, PartnerBusiness $business, int $location): StreamedResponse
    {
        $branch = $business->locations->firstWhere('id', $location);
        abort_unless($branch, 404);
        $response = $this->streamBranchLicence($business, $branch);
        ActivityLog::record('access', 'partner_document_opened', ['business' => $business->name, 'type' => PartnerDocument::BRANCH_LICENCE, 'branch' => $branch->label], $business);

        return $response;
    }

    private function streamBranchLicence(PartnerBusiness $business, PartnerBusinessLocation $branch): StreamedResponse
    {
        $document = PartnerDocument::where('key', PartnerDocument::keyForBranch($business->id, $branch->id))->first();

        return $this->streamDocument($document, "Business licence - {$branch->label}", $business->name);
    }

    private function validateFile(Request $request): void
    {
        $limitKb = self::uploadLimitKb();
        $request->validate(['file' => ['required', 'file', self::FILE_TYPES, "max:{$limitKb}"]], [
            'file.required' => 'Choose a PDF or a photo to upload.',
            'file.uploaded' => 'This file exceeds the maximum size of '.self::formatKb($limitKb).'. Choose a smaller file.',
            'file.mimetypes' => 'Upload a PDF or a photo (JPG, PNG or WebP).',
            'file.max' => 'This file exceeds the maximum size of '.self::formatKb($limitKb).'. Choose a smaller file.',
        ]);
    }

    /**
     * Store the uploaded file privately and record it under $key, replacing any earlier file.
     * A new document is new information for RAVU, so the business goes back for review.
     */
    private function storeDocument(Request $request, PartnerBusiness $business, string $key, array $attributes, string $fileStem): PartnerDocument
    {
        /** @var User $user */
        $user = $request->user();
        $file = $request->file('file');
        $mime = $file->getMimeType();
        $disk = Storage::disk(config('partner.documents_disk'));
        $path = $disk->putFileAs("partner-documents/{$business->id}", $file, $fileStem.'-'.Str::lower((string) Str::ulid()).'.'.(self::EXTENSIONS[$mime] ?? 'pdf'), 'private');
        if (! $path) {
            throw ValidationException::withMessages(['file' => 'The file could not be saved. Please try again.']);
        }

        $previous = null;
        try {
            $document = DB::transaction(function () use ($key, $business, $attributes, $file, $path, $mime, $user, &$previous) {
                $business = PartnerBusiness::whereKey($business->id)->lockForUpdate()->firstOrFail();
                $this->ensureEditable($business);
                $document = PartnerDocument::firstOrNew(['key' => $key]);
                $previous = $document->path;
                $document->fill([
                    'business_id' => $business->id, ...$attributes, 'path' => $path, 'mime' => $mime,
                    'original_name' => Str::limit($file->getClientOriginalName(), 150, ''),
                    'size' => $file->getSize(), 'sha256' => hash_file('sha256', $file->getRealPath()),
                    'uploaded_by' => $user->id, 'uploaded_at' => now(),
                ])->save();
                $business->markChanged($user);
                $business->save();

                return $document;
            });
        } catch (\Throwable $e) {
            $disk->delete($path);
            throw $e;
        }
        if ($previous && $previous !== $path) {
            $disk->delete($previous);
        }

        return $document;
    }

    /**
     * The largest document this server accepts, in KB: the configured limit, capped by PHP's
     * upload_max_filesize and post_max_size (less room for the rest of the form).
     */
    public static function uploadLimitKb(): int
    {
        $configured = max(1, (int) config('partner.documents_max_kb', 5120));
        $php = UploadedFile::getMaxFilesize();
        $phpKb = is_finite($php) && $php > 0 ? (int) floor($php / 1024) - 16 : PHP_INT_MAX;

        return max(1, min($configured, $phpKb));
    }

    private static function formatKb(int $kb): string
    {
        return $kb >= 1024 ? rtrim(rtrim(number_format($kb / 1024, 1), '0'), '.').' MB' : "{$kb} KB";
    }

    /** The partner opens one of their own documents. */
    public function show(Request $request, string $type): StreamedResponse
    {
        $business = PartnerBusiness::ownedBy($request->user());
        abort_unless($business, 404);

        return $this->stream($business, $type);
    }

    /** A super admin opens a partner's document; every access is logged. */
    public function showForAdmin(Request $request, PartnerBusiness $business, string $type): StreamedResponse
    {
        $response = $this->stream($business, $type);
        ActivityLog::record('access', 'partner_document_opened', ['business' => $business->name, 'type' => $type], $business);

        return $response;
    }

    public function destroyForAdmin(Request $request, PartnerBusiness $business, int $document): RedirectResponse
    {
        $data = $request->validate([
            'version' => ['required', 'integer', 'min:1'],
            'current_password' => ['required', 'current_password'],
            'confirmed' => ['accepted'],
        ]);
        $find = fn () => PartnerDocument::where('key', 'like', PartnerDocument::KEY_PREFIX.$business->id.'.%')->whereKey($document);
        $entry = $find()->firstOrFail();
        abort_unless((int) $entry->version === (int) $data['version'], 409, 'The upload changed. Refresh and select it again.');
        $details = ['document_id' => $document, 'document_version' => (int) $entry->version, 'type' => $entry->type, 'branch_id' => $entry->location_id];

        // Record the intent before touching storage so an interrupted deletion is still traceable.
        $intent = ActivityLog::record('partner', 'partner_document_deletion_requested', $details, $business);
        DB::transaction(function () use ($request, $business, $find, $data, $details, $intent) {
            BusinessIdentity::lock();
            $business = PartnerBusiness::whereKey($business->id)->lockForUpdate()->firstOrFail();
            $entry = $find()->lockForUpdate()->firstOrFail();
            abort_unless((int) $entry->version === (int) $data['version'], 409, 'The upload changed. Refresh and select it again.');
            $path = (string) $entry->path;
            abort_unless(preg_match('~^partner-documents/'.$business->id.'/[a-z0-9_-]+\.(?:pdf|png|jpe?g|webp)$~D', $path), 409, 'This upload has an unexpected storage path.');

            $disk = Storage::disk(config('partner.documents_disk'));
            if (! $disk->delete($path)) {
                throw ValidationException::withMessages(['confirmed' => 'The file could not be deleted. Try again.']);
            }
            $entry->delete();
            if (in_array($entry->type, ['business_licence', PartnerDocument::BRANCH_LICENCE], true)) {
                PartnerLicence::where('key', PartnerLicence::keyFor($business->id, $entry->location_id))->delete();
            }
            $business->markChanged($request->user());
            $business->save();
            ActivityLog::record('partner', 'partner_document_deleted', $details + ['request_audit_id' => $intent->id], $business);
        });

        return back()->with('success', 'Partner document deleted.');
    }

    private function stream(PartnerBusiness $business, string $type): StreamedResponse
    {
        $label = config("partner.documents.{$type}.label");
        abort_unless($label, 404);
        $document = PartnerDocument::where('key', PartnerDocument::keyFor($business->id, $type))->first();

        return $this->streamDocument($document, $label, $business->name);
    }

    private function streamDocument(?PartnerDocument $document, string $label, string $businessName): StreamedResponse
    {
        $disk = Storage::disk(config('partner.documents_disk'));
        abort_unless($document && $document->path && $disk->exists($document->path), 404);

        return $disk->response($document->path, $document->downloadName($label, $businessName), [
            'Content-Type' => $document->mime,
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; img-src 'self'; object-src 'self'; sandbox",
            'Cache-Control' => 'private, no-store',
        ], 'inline');
    }

    private function business(User $user): PartnerBusiness
    {
        $business = PartnerBusiness::ownedBy($user);
        if (! $business) {
            throw ValidationException::withMessages(['business' => 'Register your business details first.']);
        }
        $this->ensureEditable($business);

        return $business;
    }

    private function ensureEditable(?PartnerBusiness $business): void
    {
        if ($business?->isLocked()) {
            throw ValidationException::withMessages(['business' => 'This business is '.$business->status.'. Contact RAVU to make changes.']);
        }
    }

    /** @return array<string, list<string>> Tanzania's regions, each with its districts. */
    public static function regions(): array
    {
        return config('tanzania.regions', []);
    }

    /** The details kept in the business profile, from validated input. */
    private static function profileFrom(array $data): array
    {
        $coverage = $data['coverage'] ?? null;

        return [
            'brela_number' => $data['brela_number'],
            'region' => $data['region'],
            'district' => $data['district'],
            'latitude' => filled($data['latitude'] ?? null) ? round((float) $data['latitude'], 6) : null,
            'longitude' => filled($data['longitude'] ?? null) ? round((float) $data['longitude'], 6) : null,
            'coverage' => $coverage,
            // Regions are listed only for "In selected regions", in the list's order.
            'coverage_regions' => $coverage === 'regions'
                ? array_values(array_intersect(array_keys(self::regions()), (array) ($data['coverage_regions'] ?? [])))
                : [],
            'operating_hours' => $data['operating_hours'] ?? null,
        ];
    }

    /**
     * Operating hours as the form sends them, reduced to the days that are set, each with only
     * the times its mode needs. A week with no day set is no hours at all (null).
     */
    private static function tidyHours(mixed $hours): ?array
    {
        if (! is_array($hours)) {
            return null;
        }
        $days = [];
        // In week order, so the same hours always compare equal.
        $hours = array_replace(array_intersect_key(array_fill_keys(array_keys(PartnerBusinessProfile::DAYS), null), $hours), $hours);
        foreach ($hours as $day => $value) {
            $mode = is_array($value) ? ($value['mode'] ?? '') : '';
            if ($mode === '' || $mode === null) {
                continue;
            }
            $days[$day] = $mode === 'open'
                ? ['mode' => $mode, 'opens' => $value['opens'] ?? null, 'closes' => $value['closes'] ?? null]
                : ['mode' => $mode];
        }

        return $days ?: null;
    }

    /** Active RAVU operating areas when the app has any; otherwise the area as typed. */
    private function areaRules(): array
    {
        $codes = self::areaOptions()->pluck('code')->all();

        return $codes ? ['required', 'string', Rule::in($codes)] : ['required', 'string', 'max:50'];
    }

    /** @return Collection<int, array{code: string, name: string}> */
    public static function areaOptions(): Collection
    {
        // The RAVU app owns operating_areas (in the `public` schema; AppSchema resolves it across
        // the search_path). If its database is behind this release and the table is not there yet,
        // offer no areas rather than failing the whole page.
        if (! AppSchema::hasTable('operating_areas')) {
            return collect();
        }

        $query = DB::table('operating_areas');
        // Accept either availability flag when reading the shared app's operating areas.
        if (AppSchema::hasColumn('operating_areas', 'active')) {
            $query->where('active', true);
        } elseif (AppSchema::hasColumn('operating_areas', 'is_active')) {
            $query->where('is_active', true);
        }

        return $query->orderBy('code')->get(['code', 'name'])
            ->map(function ($area) {
                $name = json_decode((string) $area->name, true);

                return ['code' => $area->code, 'name' => is_array($name) ? ($name['en'] ?? reset($name) ?: $area->code) : ($area->name ?: $area->code)];
            });
    }

    /** @return list<string> The business types partners see, as super admins manage them. */
    public static function categoryOptions(): array
    {
        return BusinessTypeList::suggestions();
    }

    /** @return list<string> The business types partners choose from: the RAVU app's business_types, in its order. */
    public static function businessTypeOptions(): array
    {
        try {
            if (AppSchema::hasTable('business_types')) {
                $names = DB::table(AppSchema::publicTable('business_types'))->orderBy('id')->pluck('name')
                    ->map(fn ($name) => trim((string) $name))->filter()->unique()->values()->all();
                if ($names) {
                    return $names;
                }
            }
        } catch (\Throwable $exception) {
            // An unreadable table must not leave partners without a list.
            report($exception);
        }

        return config('partner.business_types', []);
    }

    /**
     * Which business type each category belongs to, where the RAVU app's catalogue says so
     * (partner_categories.business_type_id), keyed by the category's name in lower case.
     *
     * @return array<string, string>
     */
    public static function categoryTypes(): array
    {
        try {
            $categories = AppSchema::publicTable('partner_categories');
            if (! AppSchema::hasTable('business_types') || ! AppSchema::hasColumn($categories, 'business_type_id')) {
                return [];
            }

            return DB::table($categories.' as c')->join(AppSchema::publicTable('business_types').' as t', 't.id', '=', 'c.business_type_id')
                ->get(['c.name', 't.name as type'])
                ->mapWithKeys(function ($row) {
                    $name = json_decode((string) $row->name, true);
                    $name = is_array($name) ? ($name['en'] ?? reset($name) ?: '') : (string) $row->name;

                    return [mb_strtolower(BusinessTypeList::tidy($name)) => (string) $row->type];
                })->filter(fn ($type, $name) => $name !== '')->all();
        } catch (\Throwable $exception) {
            report($exception);

            return [];
        }
    }
}
