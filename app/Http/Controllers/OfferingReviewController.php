<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Offering;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Super admins approve or reject each partner product or service on its own. Only approved offerings
 * reach members; a partner's later change to a reviewed detail sends it back here.
 */
class OfferingReviewController extends Controller
{
    public function approve(Request $request, int $offering): RedirectResponse
    {
        $record = $this->decide($request, $offering, 'approved', null);

        return back()->with('success', "{$record->name} approved.");
    }

    public function reject(Request $request, int $offering): RedirectResponse
    {
        $reason = $request->validate(
            ['reason' => ['required', 'string', 'max:300']],
            ['reason.required' => 'Tell the partner what to change, so they can fix it and send it again.'],
        )['reason'];
        $record = $this->decide($request, $offering, 'rejected', trim($reason));

        return back()->with('success', "{$record->name} not approved. The partner sees your reason.");
    }

    /** The offering's picture, for the reviewer. */
    public function image(int $offering): StreamedResponse
    {
        abort_unless(Offering::available(), 404);
        $record = Offering::whereKey($offering)->firstOrFail();
        $disk = Storage::disk(config('partner.documents_disk'));
        abort_unless($record->image_path && $disk->exists($record->image_path), 404);

        return $disk->response($record->image_path, null, [
            'Content-Type' => $record->image_mime,
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; sandbox",
            'Cache-Control' => 'private, max-age=86400',
        ], 'inline');
    }

    private function decide(Request $request, int $offering, string $status, ?string $reason): Offering
    {
        abort_unless(Offering::available(), 404);
        $version = (int) $request->validate(['version' => ['required', 'integer', 'min:1']])['version'];

        $record = DB::transaction(function () use ($request, $offering, $status, $reason, $version) {
            $record = Offering::whereKey($offering)->lockForUpdate()->firstOrFail();
            // The reviewer decides on what they saw: a partner edit since then needs a fresh look.
            if ($record->version !== $version) {
                throw ValidationException::withMessages(['offering' => "{$record->name} changed since you opened it. Look at the new details, then decide."]);
            }
            if ($record->status === 'archived') {
                throw ValidationException::withMessages(['offering' => "{$record->name} is archived. The partner has to restore it first."]);
            }
            $record->forceFill([
                'review_status' => $status,
                'review_reason' => $reason,
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
            ])->save();

            return $record;
        });

        ActivityLog::record('partner', 'offering_reviewed', [
            'business' => $record->business?->name, 'offering' => $record->name, 'status' => $status, 'reason' => $reason,
        ], $record);

        return $record;
    }
}
