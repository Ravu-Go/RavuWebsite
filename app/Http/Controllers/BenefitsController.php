<?php

namespace App\Http\Controllers;

use App\Models\Offering;
use App\Models\PartnerBusiness;
use App\Models\PartnerLogo;
use App\Services\MemberDirectoryService;
use App\Services\SiteContentService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The public Benefits page: its CMS copy plus the live directory of partner discounts. */
class BenefitsController extends Controller
{
    public function __construct(private readonly MemberDirectoryService $directory) {}

    public function index(Request $request, SiteContentService $content): Response
    {
        return Inertia::render('Website/Benefits', [
            'content' => $content->forRequest('benefits', $request),
            'directory' => fn () => $this->directory->listing(),
        ]);
    }

    /** An approved offering's picture, for members. Anything not listed in the directory is not found. */
    public function image(int $offering): StreamedResponse
    {
        abort_unless(Offering::available(), 404);
        $record = Offering::with('business')->whereKey($offering)->first();
        abort_unless($record && $this->directory->shows($record), 404);
        $disk = Storage::disk(config('partner.documents_disk'));
        abort_unless($record->image_path && $disk->exists($record->image_path), 404);

        return $disk->response($record->image_path, null, [
            'Content-Type' => $record->image_mime,
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; sandbox",
            'Cache-Control' => 'public, max-age=3600',
        ], 'inline');
    }

    /** A listed business's logo, for members. A business that is not approved is not found. */
    public function logo(int $business): StreamedResponse
    {
        $record = PartnerBusiness::whereKey($business)->first();
        abort_unless($record && $this->directory->showsBusiness($record), 404);

        return PartnerBusinessController::streamLogo(PartnerLogo::forBusiness($record->id), 'public, max-age=3600');
    }
}
