<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Offering;
use App\Models\PartnerBusiness;
use App\Models\User;
use App\Services\PartnerWorkspace\OfferingBranches;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * "My Offerings": the products and services a partner business offers.
 *
 * A partner can add offerings as soon as their business is registered, whatever its review status. Each
 * offering waits for RAVU's review on its own; editing what members would see (name, price, picture...)
 * sends an approved offering back for review, while changing availability does not. Offerings are
 * archived rather than deleted, and can be restored.
 */
class PartnerOfferingController extends Controller
{
    private const IMAGE_TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];

    private const IMAGE_MAX_KB = 2048;

    public function store(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $business = $this->business($user);
        $data = $this->validated($request);
        $branches = app(OfferingBranches::class)->validated($request->all(), $business, $data['kind']);
        $image = $this->storeImage($request, $business);

        $offering = DB::transaction(function () use ($business, $data, $image, $user, $branches) {
            $offering = new Offering([...$data, ...($image ?? []), 'created_by' => $user->id, 'updated_by' => $user->id]);
            $offering->shop_id = $business->id;
            $offering->save();
            if ($branches !== null) {
                app(OfferingBranches::class)->save($offering, $business, $branches);
            }

            return $offering;
        });
        ActivityLog::record('partner', 'offering_added', ['business' => $business->name, 'offering' => $offering->name, 'kind' => $offering->kind], $offering, $user);

        return back()->with('success', "{$offering->name} added. RAVU will review it before members see it.");
    }

    public function update(Request $request, int $offering): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $business = $this->business($user);
        $data = $this->validated($request);
        $request->validate(['version' => ['required', 'integer', 'min:1']]);
        $branches = app(OfferingBranches::class)->validated($request->all(), $business, $data['kind']);
        $image = $this->storeImage($request, $business);
        $previousImage = null;

        try {
            $record = $this->saveChanges($business, $offering, $data, $image, $user, $request, $previousImage, $branches);
        } catch (\Throwable $e) {
            $this->deleteImage($image['image_path'] ?? null);

            throw $e;
        }
        $this->deleteImage($previousImage);
        ActivityLog::record('partner', 'offering_updated', ['business' => $business->name, 'offering' => $record->name], $record, $user);

        $message = $record->review_status === 'pending' ? "{$record->name} saved. RAVU will review the changes." : "{$record->name} saved.";

        return back()->with('success', $message);
    }

    /**
     * @param  array<string, mixed>|null  $image
     * @param  list<array<string, mixed>>|null  $branches
     */
    private function saveChanges(PartnerBusiness $business, int $offering, array $data, ?array $image, User $user, Request $request, ?string &$previousImage, ?array $branches = null): Offering
    {
        return DB::transaction(function () use ($business, $offering, $data, $image, $user, $request, &$previousImage, $branches) {
            $record = $this->owned($business, $offering, lock: true);
            if ($record->status === 'archived') {
                throw ValidationException::withMessages(['offering' => 'Restore this offering before editing it.']);
            }
            if ($record->version !== (int) $request->input('version')) {
                throw ValidationException::withMessages(['offering' => 'This offering changed since you opened it. Reload the page and try again.']);
            }
            if ($request->boolean('remove_image') && ! $image) {
                $image = ['image_path' => null, 'image_mime' => null, 'image_size' => null, 'image_sha256' => null];
            }
            if ($image !== null) {
                $previousImage = $record->image_path;
            }
            $record->fill([...$data, ...($image ?? []), 'updated_by' => $user->id]);
            if ($record->isDirty(Offering::REVIEWED_FIELDS) && $record->review_status !== 'pending') {
                // Members must only see what RAVU approved: changed details go back for review.
                $record->forceFill(['review_status' => 'pending', 'reviewed_by' => null, 'reviewed_at' => null, 'review_reason' => null]);
            }
            // Where it is sold is availability, not what members see: it never sends the offering back for review.
            $branchesChanged = $branches !== null && app(OfferingBranches::class)->save($record, $business, $branches);
            if ($record->isDirty() || $branchesChanged) {
                $record->version++;
                $record->save();
            }

            return $record;
        });
    }

    public function archive(Request $request, int $offering): RedirectResponse
    {
        return $this->setStatus($request, $offering, 'archived', 'offering_archived', 'archived. Members no longer see it.');
    }

    public function restore(Request $request, int $offering): RedirectResponse
    {
        return $this->setStatus($request, $offering, 'active', 'offering_restored', 'restored.');
    }

    /** The partner sees their own offering's picture. */
    public function image(Request $request, int $offering): StreamedResponse
    {
        $business = PartnerBusiness::ownedBy($request->user());
        abort_unless($business, 404);
        $record = $this->owned($business, $offering);
        $disk = Storage::disk(config('partner.documents_disk'));
        abort_unless($record->image_path && $disk->exists($record->image_path), 404);

        return $disk->response($record->image_path, null, [
            'Content-Type' => $record->image_mime,
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; sandbox",
            'Cache-Control' => 'private, max-age=86400',
        ], 'inline');
    }

    private function setStatus(Request $request, int $offering, string $status, string $action, string $message): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $business = $this->business($user);
        $record = DB::transaction(function () use ($business, $offering, $status, $user) {
            $record = $this->owned($business, $offering, lock: true);
            if ($record->status !== $status) {
                $record->forceFill(['status' => $status, 'updated_by' => $user->id, 'version' => $record->version + 1])->save();
            }

            return $record;
        });
        ActivityLog::record('partner', $action, ['business' => $business->name, 'offering' => $record->name], $record, $user);

        return back()->with('success', "{$record->name} {$message}");
    }

    /** @return array<string, mixed> */
    private function validated(Request $request): array
    {
        $kind = $request->input('kind');
        $models = $kind === 'product' ? ['fixed'] : array_keys(Offering::PRICING_MODELS);
        $model = $kind === 'product' ? 'fixed' : $request->input('pricing_model');
        $priced = in_array($model, ['starting_from', 'range'], true);
        $unpriced = in_array($model, ['quote', 'free'], true);

        $data = $request->validate([
            'kind' => ['required', Rule::in(array_keys(Offering::KINDS))],
            'name' => ['required', 'string', 'max:160'],
            'category' => ['required', 'string', 'max:60'],
            'description' => ['nullable', 'string', 'max:2000'],
            'pricing_model' => [$kind === 'service' ? 'required' : 'nullable', Rule::in($models)],
            'price_tzs' => [$priced ? 'required' : 'nullable', $unpriced ? 'prohibited' : 'nullable', 'integer', 'between:1,1000000000'],
            'price_max_tzs' => [$model === 'range' ? 'required' : 'prohibited', 'nullable', 'integer', 'between:1,1000000000', 'gt:price_tzs'],
            'availability' => ['required', Rule::in(array_keys(Offering::AVAILABILITY))],
            'image' => ['nullable', 'file', 'mimetypes:'.implode(',', array_keys(self::IMAGE_TYPES)), 'max:'.self::IMAGE_MAX_KB],
        ], [
            'pricing_model.required' => 'Choose how this service is priced.',
            'price_tzs.required' => 'Enter the price in TZS.',
            'price_tzs.prohibited' => 'A service on quotation or free has no price.',
            'price_max_tzs.required' => 'Enter the highest price of the range.',
            'price_max_tzs.gt' => 'The highest price must be more than the lowest.',
            'image.mimetypes' => 'Upload a photo (JPG, PNG or WebP).',
            'image.max' => 'The photo must be 2 MB or smaller.',
        ], [
            'price_tzs' => 'price', 'price_max_tzs' => 'highest price', 'pricing_model' => 'pricing model',
        ]);

        unset($data['image']);
        $data['pricing_model'] = $model;
        $data['name'] = trim($data['name']);
        $data['category'] = trim($data['category']);
        $data['description'] = isset($data['description']) ? trim($data['description']) : null;
        $data['price_tzs'] = $unpriced ? null : ($data['price_tzs'] ?? null);
        $data['price_max_tzs'] = $model === 'range' ? $data['price_max_tzs'] : null;

        return $data;
    }

    /** @return array<string, mixed>|null */
    private function storeImage(Request $request, PartnerBusiness $business): ?array
    {
        $file = $request->file('image');
        if (! $file) {
            return null;
        }
        $mime = $file->getMimeType();
        $path = Storage::disk(config('partner.documents_disk'))
            ->putFileAs("partner-offerings/{$business->id}", $file, Str::lower((string) Str::ulid()).'.'.(self::IMAGE_TYPES[$mime] ?? 'jpg'), 'private');
        if (! $path) {
            throw ValidationException::withMessages(['image' => 'The photo could not be saved. Please try again.']);
        }

        return ['image_path' => $path, 'image_mime' => $mime, 'image_size' => $file->getSize(), 'image_sha256' => hash_file('sha256', $file->getRealPath())];
    }

    private function deleteImage(?string $path): void
    {
        if ($path) {
            Storage::disk(config('partner.documents_disk'))->delete($path);
        }
    }

    private function owned(PartnerBusiness $business, int $id, bool $lock = false): Offering
    {
        $query = Offering::where('shop_id', $business->id)->whereKey($id);

        return ($lock ? $query->lockForUpdate() : $query)->firstOr(fn () => abort(404));
    }

    private function business(User $user): PartnerBusiness
    {
        abort_unless(Offering::available(), 404);
        $business = PartnerBusiness::ownedBy($user);
        if (! $business) {
            throw ValidationException::withMessages(['business' => 'Register your business first, then add its products and services.']);
        }
        if ($business->isLocked()) {
            throw ValidationException::withMessages(['business' => 'This business is '.$business->status.'. Contact RAVU to make changes.']);
        }

        return $business;
    }
}
