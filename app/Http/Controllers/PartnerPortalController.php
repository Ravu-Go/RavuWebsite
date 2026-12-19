<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\MembershipPlan;
use App\Models\Offering;
use App\Models\OfferRequest;
use App\Models\PartnerBranchProfile;
use App\Models\PartnerBusiness;
use App\Models\PartnerBusinessLocation;
use App\Models\PartnerBusinessProfile;
use App\Models\PartnerBusinessType;
use App\Models\PartnerDocument;
use App\Models\PartnerLicence;
use App\Models\PartnerLicenceAccount;
use App\Models\PartnerLogo;
use App\Models\PartnerNotificationPreference;
use App\Models\PartnerOfferTypes;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\OfferTrackingService;
use App\Services\PartnerActivityService;
use App\Services\PartnerWorkspace\CustomerService;
use App\Services\PartnerWorkspace\OfferingBranches;
use App\Services\PartnerWorkspace\PartnerAccess;
use App\Services\PartnerWorkspace\PartnerTeam;
use App\Services\PartnerWorkspace\PaymentMethodService;
use App\Services\PartnerWorkspace\ReportService;
use App\Services\PartnerWorkspace\ReturnService;
use App\Services\PartnerWorkspace\RevenueService;
use App\Services\PartnerWorkspace\ReviewService;
use App\Services\PartnerWorkspace\TeamService;
use App\Services\PartnerWorkspace\TransactionService;
use App\Services\RavuApp\AppDatabase;
use App\Support\AppSchema;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * The partner portal. A partner is a RAVU app account with the merchant role
 * (config ravu_app.partner_role); the portal shows the account and its notifications.
 */
class PartnerPortalController extends Controller
{
    public function index(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();

        return Inertia::render('Website/PartnerDashboard', [
            'account' => [
                'name' => $user->name,
                'email' => $user->email,
                'email_verified' => $user->hasVerifiedEmail(),
                'phone' => $user->phone,
                'phone_verified' => $user->phone_verified_at !== null,
                'preferred_communication' => $user->preferred_communication,
                'status' => $user->getAttributes()['status'] ?? 'active',
                'member_since' => $user->created_at?->toIso8601String(),
                'email_updates' => PartnerNotificationPreference::emailsUpdates($user),
            ],
            'notifications' => $this->panel('notifications', fn () => $user->notifications()->limit(20)->get()->map(fn (UserNotification $notification) => [
                'id' => $notification->id,
                'data' => $notification->portalData(),
                'read_at' => $notification->read_at?->toIso8601String(),
                'created_at' => $notification->created_at?->toIso8601String(),
            ]), []),
            // This partner's own Member ID checks, from the activity log.
            'checks' => $this->panel('checks', fn () => $this->memberChecks($user)->latest('id')->limit(12)->get()->map(fn (ActivityLog $log) => [
                'id' => $log->id,
                'code' => $log->details['code'] ?? null,
                'name' => $log->details['name'] ?? null,
                'result' => $log->details['result'] ?? 'not_found',
                'checked_at' => $log->created_at?->toIso8601String(),
            ]), []),
            'recent_activity' => $this->panel('recent_activity', fn () => app(PartnerActivityService::class)->recent($user, PartnerBusiness::ownedBy($user)), []),
            'checks_last_30_days' => $this->panel('checks_last_30_days', fn () => $this->memberChecks($user)->where('created_at', '>=', now()->subDays(30))->count(), 0),
            'checks_last_7_days' => $this->panel('checks_last_7_days', fn () => $this->checksByDay($user), []),
            ...$this->panel('workspace', fn () => $this->workspaceProps($user), [
                'permissions' => [],
                'transactions_available' => false,
                'transactions_needing_action' => 0,
                'transaction_overview' => null,
                'returns_available' => false,
                'returns_open' => 0,
                'reviews_available' => false,
                'review_summary' => null,
                'customers_available' => false,
                'team_available' => false,
                'reports_available' => false,
                'payment_methods_available' => false,
                'workspace_setup_pending' => [],
                'workplace' => null,
            ]),
            ...$this->panel('offers', fn () => $this->offerProps($user), [
                'offers_available' => false,
                'offers' => [],
                'offer_plans' => [],
                'offer_audiences' => [],
                'offer_vehicle_types' => [],
                'can_propose_offers' => false,
                'offer_targeting_available' => false,
            ]),
            ...$this->panel('offerings', fn () => $this->offeringProps($user), [
                'offerings_available' => false,
                'offerings' => [],
                'offering_categories' => [],
                'offering_branches' => [],
                'can_manage_offerings' => false,
            ]),
            ...$this->panel('business', fn () => $this->businessProps($user), [
                'business' => null,
                'business_available' => false,
                'documents_available' => false,
                'branches_available' => false,
                'licence_account' => null,
                'documents' => $this->documentProps(collect(), collect()),
                'document_limit_kb' => 2048,
                'categories' => config('partner.default_categories', []),
                'business_types' => config('partner.business_types', []),
                'category_types' => [],
                'areas' => [],
            ]),
        ]);
    }

    /**
     * Build one dashboard panel without letting a single failing panel return a 500 for the
     * whole page. Any failure is reported to the log channel and also written to stderr (so it
     * reaches the container logs even when the configured channel is a file), and the panel
     * falls back to a safe, empty value.
     *
     * @template TValue
     *
     * @param  \Closure():TValue  $build
     * @param  TValue  $fallback
     * @return TValue
     */
    private function panel(string $name, \Closure $build, mixed $fallback): mixed
    {
        try {
            return $build();
        } catch (\Throwable $e) {
            error_log(sprintf(
                'RAVU_PORTAL_ERROR panel=%s %s: %s in %s:%d',
                $name,
                $e::class,
                $e->getMessage(),
                $e->getFile(),
                $e->getLine(),
            ));
            report($e);

            return $fallback;
        }
    }

    /**
     * What this account may do in the workspace, and the transaction figures the sidebar and Overview show.
     * Each part is read on its own: a page whose query fails (say, a database update that ran only in
     * part) is listed as waiting for setup instead of taking every workspace page out of the sidebar.
     */
    private function workspaceProps(User $user): array
    {
        $access = app(PartnerAccess::class);
        $business = $this->panel('workspace.business', fn () => $access->business($user), null);
        $can = fn (string $permission) => $business !== null && $this->panel('workspace.can', fn () => $access->can($user, $permission), false);
        $failed = [];
        $part = function (string $page, \Closure $build, mixed $fallback) use (&$failed) {
            try {
                return $build();
            } catch (\Throwable $e) {
                $failed[] = $page;

                return $this->panel('workspace.'.$page, fn () => throw $e, $fallback);
            }
        };

        $available = $part('transactions', fn () => TransactionService::available(), false) && $can('orders.view');
        $transactions = app(TransactionService::class);
        $returns = $part('returns', fn () => ReturnService::available(), false) && $can('returns.manage');
        $reviews = $part('reviews', fn () => ReviewService::available(), false) && $business !== null;
        $reports = $part('reports', fn () => ReportService::available(), false) && $can('reports.view');

        $props = [
            'permissions' => $this->panel('workspace.permissions', fn () => $access->permissions($user), []),
            'transactions_available' => $available,
            'transactions_needing_action' => $available ? $part('transactions', fn () => $transactions->needsAction($user), 0) : 0,
            'transaction_overview' => $available ? $part('transactions', fn () => $transactions->overview($user), null) : null,
            'returns_available' => $returns,
            'returns_open' => $returns ? $part('returns', fn () => app(ReturnService::class)->openCount($user), 0) : 0,
            'reviews_available' => $reviews,
            'review_summary' => $reviews ? $part('reviews', fn () => app(ReviewService::class)->summary($user), null) : null,
            'team_available' => $part('team', fn () => TeamService::available(), false) && $can('team.manage'),
            'reports_available' => $reports,
            'payment_methods_available' => $part('payments', fn () => PaymentMethodService::available(), false) && $can('payment_methods.manage'),
            'workplace' => $this->panel('workspace.workplace', fn () => $business && ! $access->isOwner($user) ? [
                'business' => $business->name,
                'role' => TeamService::ROLES[app(PartnerTeam::class)->membershipFor($user)?->role ?? 'custom'] ?? 'Team member',
            ] : null, null),
            'customers_available' => $part('customers', fn () => CustomerService::available(), false) && $can('customers.view'),
        ];
        $pending = $this->panel('workspace.pending', fn () => $this->setupPending($user, $access), []);
        if (in_array('reports', $failed, true) || in_array('transactions', $failed, true)) {
            $failed[] = 'revenue';
        }
        $props['workspace_setup_pending'] = array_values(array_unique([...$pending, ...array_filter($failed, fn ($page) => $business !== null)]));

        return $props;
    }

    /**
     * The workspace pages this account may open whose RAVU API tables are not in the database yet.
     * They stay in the sidebar with a notice, so a database update that has not run shows up as
     * such instead of the pages quietly disappearing.
     *
     * @return list<string>
     */
    private function setupPending(User $user, PartnerAccess $access): array
    {
        if ($access->business($user) === null) {
            return [];
        }

        $pages = [
            'transactions' => [TransactionService::available(), 'orders.view'],
            'returns' => [ReturnService::available(), 'returns.manage'],
            'reviews' => [ReviewService::available(), null],
            'customers' => [CustomerService::available(), 'customers.view'],
            'team' => [TeamService::available(), 'team.manage'],
            'revenue' => [RevenueService::available(), 'reports.view'],
            'reports' => [ReportService::available(), 'reports.view'],
            'payments' => [PaymentMethodService::available(), 'payment_methods.manage'],
        ];

        return array_keys(array_filter($pages, fn (array $page) => ! $page[0] && ($page[1] === null || $access->can($user, $page[1]))));
    }

    /**
     * What a team member sees of the business they work in: its name, status, what it offers and its
     * branches. Registration details and documents stay with the owner.
     */
    private function teamBusinessProps(PartnerBusiness $business): array
    {
        return [
            'business_available' => true,
            'documents_available' => false,
            'branches_available' => true,
            'business' => [
                'name' => $business->name,
                'business_category' => $business->business_category,
                'offer_types' => $this->panel('business.offer_types', fn () => PartnerOfferTypes::forBusiness($business->id), []),
                'status' => $business->status,
                'locked' => $business->isLocked(),
                'locations' => $business->locations->map(fn (PartnerBusinessLocation $location) => [
                    'id' => $location->id,
                    'label' => $location->label,
                    'address' => $location->address,
                    'is_primary' => $location->is_primary,
                ])->values(),
            ],
            'licence_account' => null,
            'documents' => $this->documentProps(collect(), collect()),
            'document_limit_kb' => 2048,
            'categories' => [],
            'business_types' => [],
            'category_types' => [],
            'areas' => [],
        ];
    }

    /** The business's products and services, and suggestions for the offering form's category field. */
    private function offeringProps(User $user): array
    {
        $business = PartnerBusiness::ownedBy($user);
        $available = Offering::available();
        // A team member sees the business's catalogue when allowed to; changing it stays with the owner.
        if (! $business && app(PartnerAccess::class)->can($user, 'products.view')) {
            $workplace = app(PartnerAccess::class)->business($user);
            $offerings = $available ? Offering::where('shop_id', $workplace->id)->orderByRaw("CASE WHEN status = 'active' THEN 0 ELSE 1 END")->latest('id')->get() : collect();

            return ['offerings_available' => $available, 'offerings' => $offerings->map->summary()->values(), 'offering_categories' => [], 'can_manage_offerings' => false];
        }
        $offerings = $business && $available
            ? Offering::where('shop_id', $business->id)->orderByRaw("CASE WHEN status = 'active' THEN 0 ELSE 1 END")->latest('id')->get()
            : collect();

        $places = app(OfferingBranches::class);
        $rows = $places->forOfferings($offerings->pluck('id')->all());

        return [
            'offerings_available' => $available,
            'offerings' => $offerings->map(fn (Offering $o) => [...$o->summary(), 'branches' => $rows[$o->id] ?? null])->values(),
            // Where each offering is sold, once the app's database has the table.
            'offering_branches' => $business && $available && OfferingBranches::available() ? $places->branches($business) : [],
            // RAVU's product categories from the app database, then any the partner already uses.
            'offering_categories' => collect(self::productCategories())
                ->merge($offerings->pluck('category'))
                ->filter()->unique(fn ($name) => mb_strtolower($name))->values(),
            'can_manage_offerings' => $available && $business !== null && ! $business->isLocked(),
        ];
    }

    /**
     * The active product categories in the RAVU app's catalogue (product_categories), by English name.
     * Empty when the table isn't there or can't be read, so the form falls back to its own suggestions.
     *
     * @return list<string>
     */
    public static function productCategories(): array
    {
        try {
            if (! AppSchema::hasTable('product_categories')) {
                return [];
            }

            return DB::table(AppSchema::publicTable('product_categories'))->where('active', true)->orderBy('slug')->pluck('name')
                ->map(function ($name) {
                    $decoded = json_decode((string) $name, true);
                    $name = is_array($decoded) ? ($decoded['en'] ?? reset($decoded) ?: '') : (string) $name;

                    return trim(mb_substr(trim((string) $name), 0, 60));
                })->filter()->unique(fn ($name) => mb_strtolower($name))->values()->all();
        } catch (\Throwable $exception) {
            // An unreadable table must not stop partners adding products.
            report($exception);

            return [];
        }
    }

    /** The business's offers with their codes and redemptions, and the choices for the offer form. */
    private function offerProps(User $user): array
    {
        $business = PartnerBusiness::ownedBy($user);
        $available = OfferRequest::available();

        return [
            'offers_available' => $available,
            'offers' => $business && $available ? app(OfferTrackingService::class)->forBusiness($business->id) : [],
            'offer_plans' => MembershipPlan::from(AppSchema::publicTable('membership_plans'))->where('active', true)->orderBy('code')->get(['code', 'name'])
                ->map(fn (MembershipPlan $plan) => ['code' => $plan->code, 'name' => $plan->name])->values(),
            'offer_audiences' => collect(OfferRequest::AUDIENCES)->map(fn ($label, $value) => ['value' => $value, 'label' => $label])->values(),
            'offer_vehicle_types' => collect(OfferRequest::VEHICLE_TYPES)->map(fn ($label, $value) => ['value' => $value, 'label' => $label])->values(),
            'can_propose_offers' => $available && $business !== null && $business->status === 'approved' && ! $business->isLocked(),
            // Discounts can target offerings, a category or the whole business once the app's database has the columns.
            'offer_targeting_available' => $available && OfferRequest::targetingAvailable(),
        ];
    }

    /** The partner's business registration: details, branches, documents and the choices for the forms. */
    private function businessProps(User $user): array
    {
        // Business registration lives in the RAVU app's shops/shop_locations tables (in the `public`
        // schema; AppSchema resolves them across the search_path). When its database is behind this
        // release those are absent, so skip the business reads (they would hit a missing table) and
        // let the partner see the rest of the portal.
        $registrationReady = AppSchema::hasTable('shops');
        $business = $registrationReady ? PartnerBusiness::ownedBy($user) : null;
        if ($registrationReady && ! $business && ($workplace = app(PartnerAccess::class)->business($user))) {
            return $this->teamBusinessProps($workplace);
        }
        $files = $this->panel('business.documents', fn () => $business ? PartnerDocument::forBusinesses([$business->id])->get() : collect(), null);
        $documentsAvailable = $files !== null;
        $files ??= collect();
        $documents = $files->whereNull('location_id')->keyBy('type');
        $branchLicences = $files->whereNotNull('location_id')->keyBy('location_id');
        $checks = $this->panel('business.licence_checks', fn () => $business ? PartnerLicence::forBusinesses([$business->id])->get()->keyBy(fn (PartnerLicence $licence) => $licence->location_id ?: 'main') : collect(), collect());
        $locations = $this->panel('business.locations', fn () => $business ? $business->locations : collect(), null);
        $branchesAvailable = $locations !== null;
        $locations ??= collect();
        $logo = $this->panel('business.logo', fn () => $business ? PartnerLogo::forBusiness($business->id) : null, null);
        $profile = $this->panel('business.profile', fn () => $business ? PartnerBusinessProfile::forBusiness($business->id) : null, null)
            ?? array_fill_keys(PartnerBusinessProfile::FIELDS, null);
        $branchProfiles = $this->panel('business.branch_profiles', fn () => PartnerBranchProfile::forLocations($locations->pluck('id')->all()), collect());
        // The main location starts from the business's own location until its branch details are saved.
        $branchProfile = fn (PartnerBusinessLocation $location) => $branchProfiles->get($location->id)
            ?? ($location->is_primary ? array_intersect_key($profile, array_flip(PartnerBranchProfile::FIELDS)) : array_fill_keys(PartnerBranchProfile::FIELDS, null));
        $documentProps = $this->panel('business.document_summaries', fn () => $this->documentProps($documents, $checks), null);

        return [
            'business_available' => $registrationReady,
            'documents_available' => $documentsAvailable && $documentProps !== null,
            'branches_available' => $branchesAvailable,
            'business' => $business ? [
                'name' => $business->name,
                'business_type' => $this->panel('business.business_type', fn () => PartnerBusinessType::forBusiness($business->id), null),
                'business_category' => $business->business_category,
                'description' => $business->description,
                'offer_types' => $this->panel('business.offer_types', fn () => PartnerOfferTypes::forBusiness($business->id), []),
                'logo_url' => $logo ? route('partner.business.logo.show', ['v' => $logo->cacheKey()]) : null,
                'phone' => $business->phone,
                'address' => $business->address,
                'area_code' => $business->area_code,
                'tin' => PartnerBusiness::formatTin($business->tin),
                // BRELA number, region and district, GPS point, coverage and hours.
                ...$profile,
                'business_licence_number' => $business->business_licence_number,
                'business_licence_expires_on' => $business->business_licence_expires_on?->format('Y-m-d'),
                'status' => $business->status,
                'review_reason' => $business->review_reason,
                'reviewed_at' => $business->reviewed_at?->toIso8601String(),
                'locked' => $business->isLocked(),
                'submitted_at' => $business->created_at?->toIso8601String(),
                'supporting_documents_due_at' => $business->supportingDocumentsDueAt()?->toIso8601String(),
                'locations' => $this->panel('business.location_summaries', fn () => $locations->map(fn (PartnerBusinessLocation $location) => [
                    'id' => $location->id,
                    'label' => $location->label,
                    'address' => $location->address,
                    'area_code' => $location->area_code,
                    ...$branchProfile($location),
                    'phone' => $location->phone,
                    'is_primary' => $location->is_primary,
                    'uses_business_tin' => $location->uses_business_tin,
                    'tin' => PartnerBusiness::formatTin($location->tin),
                    'uses_business_licence' => $location->uses_business_licence,
                    'business_licence_number' => $location->business_licence_number,
                    'business_licence_expires_on' => $location->business_licence_expires_on?->format('Y-m-d'),
                    // A branch with its own licence attaches that licence too.
                    'licence_file' => $location->uses_business_licence ? null : $branchLicences->get($location->id)?->summary(),
                    'licence_check' => $location->uses_business_licence ? null : $checks->get($location->id)?->summary(),
                ])->values(), collect()),
            ] : null,
            'licence_account' => $this->panel('business.licence_account', fn () => $business ? PartnerLicenceAccount::forBusiness($business->id)->summary() : null, null),
            'documents' => $documentProps ?? $this->documentProps(collect(), collect()),
            'document_limit_kb' => PartnerBusinessController::uploadLimitKb(),
            'business_types' => $this->panel('business.business_types', fn () => PartnerBusinessController::businessTypeOptions(), config('partner.business_types', [])),
            'category_types' => $this->panel('business.category_types', fn () => PartnerBusinessController::categoryTypes(), []),
            'categories' => $this->panel('business.categories', fn () => PartnerBusinessController::categoryOptions(), config('partner.default_categories', [])),
            'areas' => $this->panel('business.areas', fn () => PartnerBusinessController::areaOptions()->values(), collect()),
            'regions' => PartnerBusinessController::regions(),
        ];
    }

    private function documentProps(Collection $documents, Collection $checks): Collection
    {
        return collect(config('partner.documents'))->map(fn (array $type, string $key) => [
            'type' => $key,
            'label' => $type['label'],
            'hint' => $type['hint'],
            'required' => (bool) $type['required'],
            'file' => $documents->get($key)?->summary(),
            'licence_check' => $key === 'business_licence' ? $checks->get('main')?->summary() : null,
        ])->values();
    }

    /**
     * This partner's Member ID checks per day for the last 7 days, oldest first, counted in
     * Tanzania time (the "checks" list above is only the latest 12, too few for a chart).
     *
     * @return list<array{date: string, total: int, active: int}>
     */
    private function checksByDay(User $user): array
    {
        $zone = 'Africa/Dar_es_Salaam';
        $today = now($zone)->startOfDay();
        $days = [];
        for ($ago = 6; $ago >= 0; $ago--) {
            $date = $today->copy()->subDays($ago)->toDateString();
            $days[$date] = ['date' => $date, 'total' => 0, 'active' => 0];
        }

        $this->memberChecks($user)
            ->where('created_at', '>=', $today->copy()->subDays(6)->utc())
            ->get(['created_at', 'changes']) // "details" is read from the changes JSON
            ->each(function (ActivityLog $log) use (&$days, $zone) {
                $date = $log->created_at->copy()->setTimezone($zone)->toDateString();
                if (isset($days[$date])) {
                    $days[$date]['total']++;
                    $days[$date]['active'] += ($log->details['result'] ?? null) === 'active' ? 1 : 0;
                }
            });

        return array_values($days);
    }

    private function memberChecks(User $user)
    {
        return ActivityLog::category('partner')->where('action', 'member_checked')->where('actor_id', $user->id);
    }

    public function saveAccount(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'max:50'],
            'preferred_communication' => ['required', 'in:email,whatsapp'],
        ]);

        $phone = AppDatabase::phone($data['phone']);
        if (! $phone) {
            throw ValidationException::withMessages(['phone' => 'Enter a Tanzanian mobile number, e.g. 0712 345 678.']);
        }
        if (User::where('phone', $phone)->whereKeyNot($user->id)->exists()) {
            throw ValidationException::withMessages(['phone' => 'This phone number belongs to another RAVU account.']);
        }

        $user->fill(['name' => trim($data['name']), 'preferred_communication' => $data['preferred_communication']]);
        if ($phone !== $user->phone) {
            // A new number has to be confirmed again in the app.
            $user->forceFill(['phone' => $phone, 'phone_verified_at' => null]);
        }
        $changed = array_keys($user->getDirty());
        $user->save();
        if ($changed) {
            ActivityLog::record('partner', 'partner_contact_updated', ['changed' => $changed], $user);
        }

        return back()->with('success', 'Account details updated.');
    }

    /**
     * Check a member number ("RAVU-00042", or the app's QR payload) at the counter.
     * Read-only. Shows only what a counter needs to match the person in front of them:
     * first name and last initial, membership status and end date, vehicle type and the
     * last characters of the plate. Accounts that are not members (partners, staff,
     * closed accounts) read as "not found", so the check reveals nothing about them.
     */
    public function verifyMember(Request $request, AppDatabase $app): JsonResponse
    {
        // Team members check members only when their role allows it; owners always can.
        $access = app(PartnerAccess::class);
        abort_if($access->business($request->user()) && ! $access->can($request->user(), 'benefits.redeem'), 403, 'You do not have permission to check members.');
        $code = trim((string) $request->validate(['code' => ['required', 'string', 'max:60']])['code']);
        $id = AppDatabase::idFromRef($code);
        $db = $app->connection();

        $member = $id ? $db->table('users')->where('id', $id)->first(['id', 'name', 'role', 'status', 'closed_at']) : null;
        $portalRoles = array_merge([config('ravu_app.partner_role', 'merchant'), 'partner', 'super_admin'], (array) config('ravu_app.super_admin_roles', []));
        // Staff and partner accounts are not members: they read as not found, as before.
        if ($member && in_array($member->role, $portalRoles, true)) {
            $member = null;
        }
        // A suspended or closed account exists but gets no member benefits; say so plainly, nothing more.
        if ($member && ($member->status !== 'active' || $member->closed_at)) {
            $ref = AppDatabase::ref($member->id);
            ActivityLog::record('partner', 'member_checked', ['code' => $ref, 'result' => 'inactive']);

            return response()->json(['result' => 'inactive', 'code' => $ref, 'name' => null]);
        }

        if (! $member) {
            ActivityLog::record('partner', 'member_checked', ['code' => mb_substr($code, 0, 60), 'result' => 'not_found']);

            return response()->json(['result' => 'not_found', 'code' => $id ? AppDatabase::ref($id) : mb_strtoupper(mb_substr($code, 0, 60))]);
        }

        $membership = $db->table('memberships as m')
            ->join('membership_plans as p', 'p.id', '=', 'm.membership_plan_id')
            ->where('m.user_id', $member->id)
            ->orderByDesc('m.ends_at')
            ->first(['m.status', 'm.ends_at', 'p.name as plan']);
        $vehicle = $db->table('driver_profiles')->where('user_id', $member->id)->first(['vehicle_type', 'vehicle_plate']);

        $endsAt = $membership ? CarbonImmutable::parse($membership->ends_at, 'UTC') : null;
        $result = match (true) {
            ! $membership => 'no_membership',
            $membership->status === 'active' && $endsAt->isFuture() => 'active',
            default => 'expired',
        };
        $ref = AppDatabase::ref($member->id);
        ActivityLog::record('partner', 'member_checked', ['code' => $ref, 'name' => $this->shortName($member->name), 'result' => $result]);

        return response()->json([
            'result' => $result,
            'code' => $ref,
            'name' => $this->shortName($member->name),
            'plan' => $membership?->plan,
            'valid_until' => $endsAt?->setTimezone(config('app.timezone'))->toIso8601String(),
            'vehicle' => AppDatabase::vehicle($vehicle?->vehicle_type),
            'plate' => $this->plateEnding($vehicle?->vehicle_plate),
        ]);
    }

    /** "Juma Ally Mwakasege" → "Juma M." */
    private function shortName(?string $name): string
    {
        $parts = preg_split('/\s+/', trim((string) $name), -1, PREG_SPLIT_NO_EMPTY);
        if (! $parts) {
            return 'RAVU member';
        }
        $first = array_shift($parts);

        return $parts ? $first.' '.mb_strtoupper(mb_substr(end($parts), 0, 1)).'.' : $first;
    }

    /** "MC 482 DKL" → "•••• DKL": enough to match the vehicle at the counter. */
    private function plateEnding(?string $plate): ?string
    {
        $plate = preg_replace('/\s+/', '', (string) $plate);

        return strlen($plate) >= 3 ? '•••• '.mb_strtoupper(substr($plate, -3)) : null;
    }

    /**
     * The newest updates, for an open portal to check every half minute: it alerts the partner to a new
     * order from the RAVU app at once instead of on their next page load.
     */
    public function latestNotifications(Request $request): JsonResponse
    {
        $after = (int) ($request->validate(['after' => ['nullable', 'integer', 'min:0']])['after'] ?? 0);
        $user = $request->user();

        return response()->json([
            'notifications' => $user->notifications()->where('id', '>', $after)->limit(20)->get()->map(fn (UserNotification $notification) => [
                'id' => $notification->id,
                'type' => $notification->type,
                'data' => $notification->portalData(),
                'read_at' => $notification->read_at?->toIso8601String(),
                'created_at' => $notification->created_at?->toIso8601String(),
            ])->values(),
        ]);
    }

    public function markAllNotificationsRead(Request $request): RedirectResponse
    {
        UserNotification::query()->where('user_id', $request->user()->id)->whereNull('read_at')->update(['read_at' => now()]);

        return back();
    }

    public function updateNotificationPreferences(Request $request): RedirectResponse
    {
        $data = $request->validate(['email_updates' => ['required', 'boolean']]);
        PartnerNotificationPreference::setEmailUpdates($request->user(), (bool) $data['email_updates']);

        return back()->with('success', $data['email_updates'] ? 'Updates will be emailed to you too.' : 'Updates will show here and in the RAVU app only.');
    }

    public function markNotificationRead(Request $request, string $notification): RedirectResponse
    {
        $request->user()->notifications()->whereKey($notification)->firstOrFail()->markAsRead();

        return back();
    }
}
