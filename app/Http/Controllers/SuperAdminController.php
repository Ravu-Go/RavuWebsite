<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Offering;
use App\Models\OfferRequest;
use App\Models\PartnerBusiness;
use App\Models\PartnerBusinessProfile;
use App\Models\PartnerDocument;
use App\Models\PartnerLicence;
use App\Models\PartnerLicenceAccount;
use App\Models\SiteContent;
use App\Models\User;
use App\Services\ActivityLogService;
use App\Services\Membership\MembershipRevenueService;
use App\Services\MembershipPlanService;
use App\Services\MobileAppConfigService;
use App\Services\OfferingReviewService;
use App\Services\OfferTrackingService;
use App\Services\SiteContentService;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SuperAdminController extends Controller
{
    public function __construct(private readonly SiteContentService $content) {}

    public function index(Request $request): Response
    {
        $section = (string) $request->query('section', 'overview');
        $pageKeys = array_keys($this->content->pages());
        $editorKey = in_array($request->query('page'), $pageKeys, true) ? $request->query('page') : 'home';

        // Closures are only evaluated when a prop is actually sent, so a partial reload
        // (e.g. switching the page being edited) skips every other query.
        return Inertia::render('Website/SuperAdminDashboard', [
            'pages' => fn () => $this->pageSummaries(),
            // Only the draft being edited travels to the browser, never every page at once.
            'editor' => fn () => $section === 'content'
                ? ['key' => $editorKey, 'draft' => $this->content->draft($editorKey)]
                : null,
            'partnerSummary' => fn () => $this->partnerSummary(),
            'activity' => fn () => app(ActivityLogService::class)->recent(),
            'revenue' => fn () => $section === 'revenue'
                ? app(MembershipRevenueService::class)->build((string) $request->query('range', MembershipRevenueService::DEFAULT_RANGE))
                : null,
            'plans' => fn () => $section === 'plans' ? app(MembershipPlanService::class)->admin() : null,
            'mobile' => fn () => $section === 'mobile' ? app(MobileAppConfigService::class)->admin() : null,
            'activityLog' => fn () => $section === 'activity' ? app(ActivityLogService::class)->page($request) : null,
            'offers' => fn () => $section === 'offers' ? $this->offerTracking($request) : null,
            'offeringReviews' => fn () => $section === 'offerings' ? app(OfferingReviewService::class)->queue($request) : null,
            'businessTypes' => fn () => $section === 'business-types' ? BusinessTypeController::adminView() : null,
        ]);
    }

    private function pageSummaries(): array
    {
        $records = SiteContent::query()->get()->keyBy(fn (SiteContent $record) => $record->page);
        $names = User::query()
            ->whereIn('id', $records->flatMap(fn (SiteContent $r) => [$r->published_by, $r->draft_updated_by])->filter()->unique())
            ->pluck('name', 'id');

        return collect($this->content->pages())->map(function (array $page, string $key) use ($records, $names) {
            $record = $records->get($key);

            return [
                'key' => $key,
                'label' => $page['label'],
                'path' => $page['path'],
                'has_draft' => $record?->draft !== null,
                'published_at' => $record?->published_at?->toIso8601String(),
                'published_by' => $record?->published_by ? $names[$record->published_by] ?? null : null,
                'draft_updated_at' => $record?->draft_updated_at?->toIso8601String(),
                'draft_updated_by' => $record?->draft_updated_by ? $names[$record->draft_updated_by] ?? null : null,
                'is_customised' => $record?->published !== null,
            ];
        })->values()->all();
    }

    public function saveDraft(Request $request, string $key): RedirectResponse
    {
        $this->content->saveDraft($key, $request->input('content'), $request->user());
        ActivityLog::record('content', 'content_draft_saved', ['page' => $key]);

        return back()->with('success', 'Draft saved. Preview it, then publish when ready.');
    }

    public function publish(Request $request, string $key): RedirectResponse
    {
        if ($request->has('content')) {
            $this->content->saveDraft($key, $request->input('content'), $request->user());
        }
        $this->content->publish($key, $request->user());
        ActivityLog::record('content', 'content_published', ['page' => $key]);

        return back()->with('success', $this->content->pages()[$key]['label'].' is now live.');
    }

    public function discardDraft(string $key): RedirectResponse
    {
        $this->content->discardDraft($key);
        ActivityLog::record('content', 'content_draft_discarded', ['page' => $key]);

        return back()->with('success', 'Unpublished changes discarded.');
    }

    public function startPreview(Request $request, string $key): RedirectResponse
    {
        $request->session()->put(SiteContentService::PREVIEW_SESSION_KEY, true);

        return redirect($this->content->pages()[$key]['path']);
    }

    public function stopPreview(Request $request): RedirectResponse
    {
        $request->session()->forget(SiteContentService::PREVIEW_SESSION_KEY);

        return redirect('/super-admin');
    }

    /** The filtered activity log as a CSV download. */
    public function exportActivity(Request $request, ActivityLogService $log): StreamedResponse
    {
        $filters = $log->filters($request);
        $query = $log->query($filters);
        ActivityLog::record('access', 'activity_exported', [
            'filters' => collect($filters)->filter()->map(fn ($v, $k) => "{$k}={$v}")->values()->all() ?: ['none'],
        ]);

        return response()->streamDownload(function () use ($query, $log) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Time', 'Category', 'Activity', 'Person', 'Email', 'IP address', 'Details']);
            $query->lazy(500)->each(function (ActivityLog $entry) use ($out, $log) {
                $row = $log->present($entry);
                fputcsv($out, [
                    $entry->created_at?->toDateTimeString(),
                    $entry->category,
                    $row['description'],
                    $row['user']['name'] ?? 'System',
                    $row['user']['email'] ?? '',
                    $entry->ip_address,
                    collect($row['details'])->map(fn ($d) => "{$d['label']}: {$d['value']}")->implode('; '),
                ]);
            });
            fclose($out);
        }, 'ravu-activity-'.now()->format('Y-m-d-His').'.csv', ['Content-Type' => 'text/csv']);
    }

    /** Offer requests, offers by code and their redemptions, within the chosen period (by redemption date). */
    private function offerTracking(Request $request): array
    {
        [$from, $to, $period] = $this->offerPeriod($request);
        $search = trim((string) $request->query('q', '')) ?: null;
        if (! OfferRequest::available()) {
            return ['available' => false, 'filters' => ['period' => $period, 'q' => $search]];
        }

        return app(OfferTrackingService::class)->admin($from, $to, $search) + ['available' => true, 'filters' => ['period' => $period, 'q' => $search]];
    }

    /** @return array{0: ?CarbonImmutable, 1: ?CarbonImmutable, 2: string} */
    private function offerPeriod(Request $request): array
    {
        $period = (string) $request->query('period', 'all');
        $now = CarbonImmutable::now('Africa/Dar_es_Salaam');

        return match ($period) {
            'this_month' => [$now->startOfMonth()->utc(), null, $period],
            'last_month' => [$now->subMonthNoOverflow()->startOfMonth()->utc(), $now->startOfMonth()->utc(), $period],
            '30_days' => [$now->subDays(30)->utc(), null, $period],
            default => [null, null, 'all'],
        };
    }

    /** One row per redemption with its offer code and amounts in TZS, for reconciliation. */
    public function exportOffers(Request $request, OfferTrackingService $tracking): StreamedResponse
    {
        [$from, $to, $period] = $this->offerPeriod($request);
        abort_unless(OfferRequest::available(), 404);
        ActivityLog::record('access', 'offers_exported', ['period' => $period]);
        $rows = $tracking->redemptionRows($from, $to);
        $tzs = fn ($minor) => $minor === null ? '' : number_format(((int) $minor) / 100, 2, '.', '');

        return response()->streamDownload(function () use ($rows, $tzs) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Redemption ID', 'Date (UTC)', 'Discount code', 'Discount %', 'Offer', 'Business', 'Member account', 'Status',
                'Quoted (TZS)', 'Paid (TZS)', 'Saving (TZS)', 'Counts as confirmed saving']);
            foreach ($rows as $row) {
                $title = json_decode((string) $row->title, true);
                fputcsv($out, [$row->id, CarbonImmutable::parse($row->created_at)->toDateTimeString(), $row->discount_code ?? '', $row->discount_percent ?? '',
                    $title['en'] ?? '', $row->shop_name ?: $row->partner_name, $row->user_id, $row->status,
                    $tzs($row->quoted_minor), $tzs($row->paid_minor), $tzs($row->saving_minor), $row->status === 'confirmed' ? 'yes' : 'no']);
            }
            fclose($out);
        }, 'ravu-offer-redemptions-'.$period.'-'.now()->format('Y-m-d-His').'.csv', ['Content-Type' => 'text/csv']);
    }

    /** Partner accounts (app users with the merchant role), newest first. */
    private function partnerSummary(): array
    {
        $partners = User::query()->withPortalRole(['partner']);

        // Businesses whose licence needs a person (manual review or on hold) are always listed, first.
        $attention = PartnerLicence::all()->where('status', PartnerLicence::MANUAL_REVIEW)->pluck('business_id')
            ->merge(PartnerLicenceAccount::all()->filter->isOnHold()->pluck('business_id'))->unique();
        $attentionOwners = $attention->isEmpty() ? collect() : PartnerBusiness::whereIn('id', $attention->all())->pluck('owner_id');
        $columns = ['id', 'name', 'email', 'phone', 'status', 'created_at'];
        $recent = (clone $partners)->whereIn('id', $attentionOwners->all())->get($columns)
            ->concat((clone $partners)->whereNotIn('id', $attentionOwners->all())->latest('created_at')->latest('id')->limit(12)->get($columns));

        return [
            'total' => (clone $partners)->count(),
            'active' => (clone $partners)->where('status', 'active')->whereNull('closed_at')->count(),
            'new_this_month' => (clone $partners)->where('created_at', '>=', now()->startOfMonth())->count(),
            'businesses_pending' => PartnerBusiness::whereIn('owner_id', (clone $partners)->select('id'))->where('status', 'pending')->count(),
            'licences_to_review' => $attention->count(),
            'offerings_to_review' => Offering::available() ? Offering::query()->active()->where('review_status', 'pending')->count() : 0,
            'recent' => $this->withBusinesses($recent)->all(),
        ];
    }

    /**
     * Each partner with the business they registered (the newest) and its documents, so
     * staff can open the files the RAVU Admin console has no copy of.
     */
    private function withBusinesses(Collection $users): Collection
    {
        $businesses = PartnerBusiness::with('locations')->whereIn('owner_id', $users->pluck('id'))->orderBy('id')->get()->keyBy('owner_id');
        $documents = PartnerDocument::forBusinesses($businesses->pluck('id')->all())->get()->groupBy('business_id');
        $checks = PartnerLicence::forBusinesses($businesses->pluck('id')->all())->get()->groupBy('business_id');
        $accounts = PartnerLicenceAccount::whereIn('key', $businesses->pluck('id')->map(fn ($id) => PartnerLicenceAccount::KEY_PREFIX.$id)->all())->get()->keyBy('business_id');
        $types = config('partner.documents');
        $profiles = PartnerBusinessProfile::whereIn('key', $businesses->pluck('id')->map(fn ($id) => PartnerBusinessProfile::keyFor($id))->all())->get()->keyBy('business_id');

        return $users->map(function (User $user) use ($businesses, $documents, $checks, $accounts, $types, $profiles) {
            $business = $businesses->get($user->id);
            $all = $business ? $documents->get($business->id, collect()) : collect();
            $files = $all->whereNull('location_id')->keyBy('type');
            $branchFiles = $all->whereNotNull('location_id')->keyBy('location_id');

            return [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'status' => $user->getAttributes()['status'] ?? 'active',
                'created_at' => $user->created_at?->toIso8601String(),
                'business' => $business ? [
                    'id' => $business->id,
                    'name' => $business->name,
                    'category' => $business->business_category,
                    'status' => $business->status,
                    'tin' => PartnerBusiness::formatTin($business->tin),
                    'brela' => $profiles->get($business->id)?->brela_number,
                    'location' => collect([$profiles->get($business->id)?->district, $profiles->get($business->id)?->region])->filter()->join(', ') ?: null,
                    'licence' => $business->business_licence_number,
                    'licence_expires_on' => $business->business_licence_expires_on?->format('Y-m-d'),
                    'supporting_documents_due_at' => $business->supportingDocumentsDueAt()?->toDateString(),
                    'documents' => collect($types)->map(fn (array $type, string $key) => [
                        'type' => $key,
                        'label' => $type['label'],
                        'required' => (bool) $type['required'],
                        'uploaded_at' => $files->get($key)?->uploaded_at?->toIso8601String(),
                        'deletion' => $this->documentDeletion($business, $files->get($key)),
                        'url' => $files->has($key) ? route('super-admin.partner-businesses.documents.show', [$business->id, $key], false) : null,
                    ])->values(),
                    'branches' => $business->locations->count(),
                    // Branches with their own licence, each with its licence document.
                    'branch_licences' => $business->locations->where('uses_business_licence', false)->map(fn ($location) => [
                        'label' => $location->label,
                        'licence' => $location->business_licence_number,
                        'licence_expires_on' => $location->business_licence_expires_on?->format('Y-m-d'),
                        'deletion' => $this->documentDeletion($business, $branchFiles->get($location->id)),
                        'url' => $branchFiles->has($location->id)
                            ? route('super-admin.partner-businesses.branches.licence.show', [$business->id, $location->id], false) : null,
                    ])->values(),
                    // The automatic licence checks, for staff to follow up holds and manual reviews.
                    'licence_account' => ($accounts->get($business->id) ?? PartnerLicenceAccount::forBusiness($business->id))->summary(),
                    'licence_checks' => $checks->get($business->id, collect())->map(fn (PartnerLicence $licence) => [
                        'id' => $licence->id,
                        'label' => $licence->location_id
                            ? 'Licence for '.($business->locations->firstWhere('id', $licence->location_id)?->label ?? 'a branch')
                            : 'Business licence',
                        'tin' => PartnerBusiness::formatTin($licence->location_id
                            ? (($branch = $business->locations->firstWhere('id', $licence->location_id)) && ! $branch->uses_business_tin ? $branch->tin : $business->tin)
                            : $business->tin),
                    ] + $licence->summary(full: true))->sortBy('label')->values(),
                ] : null,
            ];
        });
    }

    private function documentDeletion(PartnerBusiness $business, ?PartnerDocument $document): ?array
    {
        return $document ? [
            'url' => route('super-admin.partner-businesses.documents.destroy', [$business->id, $document->id], false),
            'version' => (int) $document->version,
        ] : null;
    }
}
