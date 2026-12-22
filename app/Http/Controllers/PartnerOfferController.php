<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\MembershipPlan;
use App\Models\OfferRequest;
use App\Models\PartnerBusiness;
use App\Models\User;
use App\Services\DiscountTargeting;
use App\Support\AppSchema;
use App\Support\DiscountCalculator;
use App\Support\DiscountCode;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Partner offers from the partner portal.
 *
 * A partner proposes an offer for their approved business. The website gives it a discount code from the
 * business name and percentage (JUMAD10) and saves it as an offer request in the RAVU app's database. From
 * there it follows the app's own rules: admin console staff turn it into a governed proposal (English and
 * Swahili review, approval, publication) or decline it. Nothing here publishes an offer.
 */
class PartnerOfferController extends Controller
{
    /** Offers run on Dar es Salaam days: a start date begins at local midnight, an end date ends at its last second. */
    private const ZONE = 'Africa/Dar_es_Salaam';

    /** The code this offer would get, so the partner sees it before submitting. */
    public function preview(Request $request): JsonResponse
    {
        $type = $request->input('type', 'percent') === 'amount' ? 'amount' : 'percent';
        $data = $request->validate($type === 'amount'
            ? ['value' => ['required', 'integer', 'between:1,1000000000']]
            : ['percent' => ['required_without:value', 'integer', 'between:1,100'], 'value' => ['nullable', 'integer', 'between:1,100']]);
        $business = $this->business($request->user());

        return response()->json(['code' => DiscountCode::generateFor($business->name, $type, (int) ($data['value'] ?? $data['percent']))]);
    }

    public function store(Request $request): RedirectResponse
    {
        $business = $this->business($request->user());
        $data = $this->validated($request);
        $discount = $this->discountTerms($request, $business);
        $this->guardStacking($business, $discount, $this->startsAt($data['starts_on']), $this->endsAt($data['ends_on']));

        $percent = $discount['discount_percent'];
        // Before the app's database has targeting, the terms carry no discount_type: a percentage.
        $type = $discount['discount_type'] ?? 'percent';
        $value = $type === 'amount' ? $discount['discount_amount_tzs'] : $percent;
        $vehicleTypes = $this->vehicleTypes($data);
        $offer = null;
        // Two partners can reach the same code at the same moment; the unique code decides, then we take the next.
        for ($attempt = 0; $attempt < 3 && ! $offer; $attempt++) {
            $code = DiscountCode::generateFor($business->name, $type, $value);
            try {
                $offer = DB::transaction(function () use ($business, $request, $data, $vehicleTypes, $discount, $code) {
                    $record = OfferRequest::create([
                        ...$discount,
                        'shop_id' => $business->id,
                        'requested_by' => $request->user()->id,
                        'title' => ['en' => trim($data['title_en']), 'sw' => trim($data['title_sw'])],
                        'terms' => ['en' => trim($data['terms_en']), 'sw' => trim($data['terms_sw'])],
                        'audience' => $data['audience'],
                        'vehicle_types' => $vehicleTypes,
                        'eligible_plans' => array_values($data['eligible_plans']),
                        'discount_code' => $code,
                        'starts_at' => $this->startsAt($data['starts_on']),
                        'ends_at' => $this->endsAt($data['ends_on']),
                        'redemption_limit' => $data['redemption_limit'] ?? null,
                        'status' => OfferRequest::SUBMITTED,
                        'version' => 1,
                    ]);
                    // Approved partners publish straight to the marketplace; the request row is the audit trail.
                    $this->publish($business, $record, $request->user());

                    return $record;
                });
            } catch (UniqueConstraintViolationException) {
                // Someone took this code between our check and the write: generate again.
            }
        }
        abort_unless($offer, 409, 'Could not reserve a discount code. Please try again.');

        ActivityLog::record('partner', 'offer_published', [
            'business' => $business->name, 'code' => $offer->discount_code, 'percent' => $percent, 'discount' => DiscountCalculator::label($discount),
        ], $offer);

        return back()->with('success', "Offer {$offer->discount_code} is now live for members.");
    }

    /**
     * The offer form's rules, shared by proposing and editing. An edit keeps the discount (the code is made
     * from it) and may keep a start date that has already passed; any other start must be today or later.
     */
    private function validated(Request $request, ?OfferRequest $editing = null): array
    {
        // The app's plans live in `public`; an old website table of the same name (without `active`) shadows it.
        $plans = MembershipPlan::from(AppSchema::publicTable('membership_plans'))->where('active', true)->pluck('code')->all();
        $today = CarbonImmutable::now(self::ZONE)->toDateString();
        $keptStart = $editing?->starts_at?->setTimezone(self::ZONE)->toDateString();
        $earliest = $keptStart && $keptStart < $today ? $keptStart : $today;

        return $request->validate([
            'title_en' => ['required', 'string', 'max:255'],
            'title_sw' => ['required', 'string', 'max:255'],
            'terms_en' => ['required', 'string', 'max:4000'],
            'terms_sw' => ['required', 'string', 'max:4000'],
            'audience' => ['required', Rule::in(array_keys(OfferRequest::AUDIENCES))],
            'vehicle_types' => ['nullable', 'array'],
            'vehicle_types.*' => ['string', 'distinct', Rule::in(array_keys(OfferRequest::VEHICLE_TYPES))],
            'eligible_plans' => ['present', 'array', 'max:50'],
            'eligible_plans.*' => ['string', 'distinct', Rule::in($plans)],
            'starts_on' => array_merge(['required', 'date_format:Y-m-d', 'after_or_equal:'.$earliest],
                // A start already in the past can be kept as it is, not moved to another past day.
                $earliest < $today ? [function ($attribute, $value, $fail) use ($earliest, $today) {
                    if ($value !== $earliest && $value < $today) {
                        $fail('The offer cannot start in the past.');
                    }
                }] : []),
            'ends_on' => ['required', 'date_format:Y-m-d', 'after:starts_on', 'after_or_equal:'.$today, 'before_or_equal:'.CarbonImmutable::parse($today)->addYear()->toDateString()],
            'redemption_limit' => ['nullable', 'integer', 'between:1,1000000'],
        ], [
            'title_sw.required' => 'Add the Swahili title. RAVU publishes offers in English and Swahili.',
            'terms_sw.required' => 'Add the Swahili terms. RAVU publishes offers in English and Swahili.',
            'starts_on.after_or_equal' => 'The offer cannot start in the past.',
            'ends_on.after' => 'The end date must be after the start date.',
            'ends_on.after_or_equal' => 'The end date cannot be in the past.',
            'ends_on.before_or_equal' => 'An offer can run for up to a year. Propose a new one after that.',
        ]);
    }

    /**
     * The discount itself and what it covers. The kind and value of a discount are part of its code, so an
     * edit keeps them; what it covers, branches, minimum purchase and cap can change while no member has used it.
     * Until the app's database has the targeting columns, every discount is a business-wide percentage.
     *
     * @return array<string, mixed>
     */
    private function discountTerms(Request $request, PartnerBusiness $business, ?OfferRequest $editing = null): array
    {
        $targeting = OfferRequest::targetingAvailable();
        $type = $editing ? $editing->targeting()['discount_type'] : ($targeting && $request->input('discount_type') === 'amount' ? 'amount' : 'percent');
        $target = $request->input('target_type', 'business');
        $offerings = app(DiscountTargeting::class)->offerings($business);
        $categories = $offerings->pluck('category')->map(fn ($c) => mb_strtolower($c))->unique()->values()->all();
        $locked = 'The discount is part of the code, so it cannot change. Create a new discount for a different value.';

        $rules = [
            'discount_type' => $editing ? ['prohibited'] : ['nullable', Rule::in($targeting ? array_keys(OfferRequest::DISCOUNT_TYPES) : ['percent'])],
            'discount_percent' => $editing ? ['prohibited'] : [$type === 'percent' ? 'required' : 'prohibited', 'nullable', 'integer', 'between:1,100'],
            'discount_amount_tzs' => $editing ? ['prohibited'] : [$type === 'amount' ? 'required' : 'prohibited', 'nullable', 'integer', 'between:1,1000000000'],
        ];
        if ($targeting) {
            $rules += [
                'target_type' => ['nullable', Rule::in(array_keys(OfferRequest::TARGET_TYPES))],
                'target_offering_ids' => [$target === 'offering' ? 'required' : 'prohibited', 'nullable', 'array', 'min:1', 'max:200'],
                'target_offering_ids.*' => ['integer', 'distinct', Rule::in($offerings->keys()->all())],
                'target_category' => [$target === 'category' ? 'required' : 'prohibited', 'nullable', 'string', 'max:60',
                    fn ($attribute, $value, $fail) => in_array(mb_strtolower((string) $value), $categories, true) ? null : $fail('Choose a category one of your offerings is in.')],
                'excluded_offering_ids' => [$target === 'offering' ? 'prohibited' : 'nullable', 'array', 'max:200'],
                'excluded_offering_ids.*' => ['integer', 'distinct', Rule::in($offerings->keys()->all())],
                'location_ids' => ['nullable', 'array', 'max:200'],
                'location_ids.*' => ['integer', 'distinct', Rule::in(app(DiscountTargeting::class)->branchIds($business))],
                'min_purchase_tzs' => ['nullable', 'integer', 'between:1,1000000000'],
                'max_discount_tzs' => [$type === 'amount' ? 'prohibited' : 'nullable', 'nullable', 'integer', 'between:1,1000000000'],
            ];
        }
        $data = $request->validate($rules, [
            'discount_type.prohibited' => $locked, 'discount_percent.prohibited' => $locked, 'discount_amount_tzs.prohibited' => $editing ? $locked : 'A fixed-amount discount has no percentage.',
            'discount_percent.required' => 'Enter the discount percentage.',
            'discount_amount_tzs.required' => 'Enter the amount off in TZS.',
            'target_offering_ids.required' => 'Choose at least one product or service for this discount.',
            'target_offering_ids.*.in' => 'Choose from your active offerings.',
            'excluded_offering_ids.*.in' => 'Choose from your active offerings.',
            'target_category.required' => 'Choose the category this discount covers.',
            'location_ids.*.in' => 'Choose from your own branches.',
            'max_discount_tzs.prohibited' => 'A fixed-amount discount already says how much members save.',
        ], [
            'discount_amount_tzs' => 'amount off', 'min_purchase_tzs' => 'minimum purchase', 'max_discount_tzs' => 'maximum discount',
        ]);

        $terms = $editing
            ? ['discount_type' => $type, 'discount_percent' => $editing->discount_percent, 'discount_amount_tzs' => $editing->targeting()['discount_amount_tzs']]
            : ['discount_type' => $type, 'discount_percent' => $type === 'percent' ? (int) $data['discount_percent'] : null,
                'discount_amount_tzs' => $type === 'amount' ? (int) $data['discount_amount_tzs'] : null];
        if (! $targeting) {
            unset($terms['discount_type'], $terms['discount_amount_tzs']);

            return $terms;
        }
        $ids = fn (?array $list) => $list ? array_values(array_map('intval', $list)) : null;
        $terms += [
            'target_type' => $target ?: 'business',
            'target_offering_ids' => $target === 'offering' ? $ids($data['target_offering_ids'] ?? null) : null,
            'target_category' => $target === 'category' ? $offerings->first(fn ($o) => mb_strtolower($o->category) === mb_strtolower(trim($data['target_category'])))?->category : null,
            'excluded_offering_ids' => $target === 'offering' ? null : $ids($data['excluded_offering_ids'] ?? null),
            'location_ids' => $ids($data['location_ids'] ?? null),
            'min_purchase_tzs' => $data['min_purchase_tzs'] ?? null,
            'max_discount_tzs' => $type === 'amount' ? null : ($data['max_discount_tzs'] ?? null),
        ];
        // A fixed amount bigger than an offering's own price would make it free or worse.
        if ($type === 'amount' && $target === 'offering') {
            foreach ($offerings->only($terms['target_offering_ids']) as $offering) {
                if ($offering->knownPrice() !== null && $terms['discount_amount_tzs'] >= $offering->knownPrice()) {
                    throw ValidationException::withMessages(['discount_amount_tzs' => "The amount off is more than the price of {$offering->name} ({$offering->priceLabel()})."]);
                }
            }
        }

        return $terms;
    }

    /** One offering, one RAVU discount at a time: refuse a discount that would stack with another. */
    private function guardStacking(PartnerBusiness $business, array $terms, CarbonImmutable $startsAt, CarbonImmutable $endsAt, ?int $ignoreId = null): void
    {
        if (! OfferRequest::targetingAvailable()) {
            return;
        }
        $conflict = app(DiscountTargeting::class)->conflict($business, $terms, $startsAt, $endsAt, $ignoreId);
        if ($conflict) {
            throw ValidationException::withMessages(['target_type' => $conflict['offering']
                ? "{$conflict['offering']} already has a RAVU discount ({$conflict['code']}) on some of these dates. Members get one discount per offering: exclude it, pick other dates, or disable {$conflict['code']} first."
                : "Discount {$conflict['code']} already covers the same ".(($terms['target_type'] ?? 'business') === 'category' ? 'category' : 'business')." on some of these dates. Members get one discount per offering: change the dates or disable {$conflict['code']} first."]);
        }
    }

    /** Driver targeting only makes sense when drivers can use the offer; riders have no vehicle type. */
    private function vehicleTypes(array $data): ?array
    {
        return $data['audience'] === 'clients' ? null : (array_values($data['vehicle_types'] ?? []) ?: null);
    }

    private function startsAt(string $day): CarbonImmutable
    {
        return CarbonImmutable::parse($day, self::ZONE)->startOfDay()->utc();
    }

    private function endsAt(string $day): CarbonImmutable
    {
        return CarbonImmutable::parse($day, self::ZONE)->endOfDay()->startOfSecond()->utc();
    }

    /**
     * Edit an offer no member has used yet. Approved partners publish without a review step, so the change
     * goes live at once, on the request and on the offer members see. The discount stays (it is in the code).
     * Once a member has taken a pass, the terms they were shown are kept as they are, as the RAVU app
     * requires: the partner disables the offer and proposes a new one instead.
     */
    public function update(Request $request, OfferRequest $offer): RedirectResponse
    {
        $business = $this->business($request->user());
        abort_unless((int) $offer->shop_id === (int) $business->id, 404);
        if ($offer->status !== OfferRequest::SUBMITTED) {
            return back()->with('error', "Offer {$offer->discount_code} can no longer be edited.");
        }
        $data = $this->validated($request, $offer);
        $discount = $this->discountTerms($request, $business, $offer);
        $this->guardStacking($business, $discount, $this->startsAt($data['starts_on']), $this->endsAt($data['ends_on']), $offer->id);
        $targeting = array_diff_key($discount, array_flip(['discount_type', 'discount_percent', 'discount_amount_tzs']));
        $targetingColumns = array_map(fn ($v) => is_array($v) ? json_encode(array_values($v)) : $v, $targeting);
        $title = ['en' => trim($data['title_en']), 'sw' => trim($data['title_sw'])];
        $terms = ['en' => trim($data['terms_en']), 'sw' => trim($data['terms_sw'])];
        $vehicleTypes = $this->vehicleTypes($data);
        $plans = array_values($data['eligible_plans']);
        $startsAt = $this->startsAt($data['starts_on']);
        $endsAt = $this->endsAt($data['ends_on']);
        $limit = $data['redemption_limit'] ?? null;

        try {
            $result = DB::transaction(function () use ($request, $offer, $title, $terms, $vehicleTypes, $plans, $startsAt, $endsAt, $limit, $data, $targetingColumns) {
                // Locking the offer row waits out any member taking a pass right now (the app locks it too).
                $live = DB::table('partner_offers')->where('discount_code', $offer->discount_code)->lockForUpdate()->first(['id']);
                if ($live && DB::table('member_passes')->where('partner_offer_id', $live->id)->exists()) {
                    return 'used';
                }
                $updated = OfferRequest::whereKey($offer->id)->where('status', OfferRequest::SUBMITTED)->where('version', $offer->version)->update([
                    'title' => json_encode($title, JSON_UNESCAPED_UNICODE), 'terms' => json_encode($terms, JSON_UNESCAPED_UNICODE),
                    'audience' => $data['audience'], 'vehicle_types' => $vehicleTypes ? json_encode($vehicleTypes) : null,
                    'eligible_plans' => json_encode($plans), 'starts_at' => $startsAt, 'ends_at' => $endsAt,
                    'redemption_limit' => $limit, 'version' => $offer->version + 1, 'updated_at' => now(), ...$targetingColumns,
                ]);
                if (! $updated) {
                    return 'stale';
                }
                if ($live) {
                    DB::table('partner_offers')->where('id', $live->id)->update([
                        'title' => json_encode($title, JSON_UNESCAPED_UNICODE), 'terms' => json_encode($terms, JSON_UNESCAPED_UNICODE),
                        'audience' => ['all' => 'both', 'clients' => 'rider', 'drivers' => 'driver'][$data['audience']],
                        'vehicle_types' => $vehicleTypes ? json_encode($vehicleTypes) : null, 'eligible_plans' => json_encode($plans),
                        'starts_at' => $startsAt, 'ends_at' => $endsAt, 'redemption_limit' => $limit, ...$targetingColumns,
                        'updated_by' => $request->user()->id, 'version' => DB::raw('version + 1'), 'updated_at' => now(),
                    ]);
                }

                return 'saved';
            });
        } catch (QueryException) {
            // The app's database refuses changes to an offer RAVU published through its review process.
            $result = 'frozen';
        }

        if ($result !== 'saved') {
            return back()->with('error', match ($result) {
                'used' => "Members have already used {$offer->discount_code}, so its terms stay as they are. Disable it and propose a new offer instead.",
                'frozen' => "RAVU published {$offer->discount_code} after reviewing it, so it cannot be edited here. Contact RAVU support.",
                default => 'This offer changed while you were looking at it. Refresh and try again.',
            });
        }
        ActivityLog::record('partner', 'offer_edited', ['business' => $business->name, 'code' => $offer->discount_code], $offer);

        return back()->with('success', "Offer {$offer->discount_code} is updated.");
    }

    /**
     * Delete an offer no member has used. The app keeps every offer request and its code (they are never
     * reissued), so deleting withdraws the request, switches the offer off in the app for good and takes it
     * off the partner's lists. An offer members have used holds their savings records: it can be disabled,
     * not deleted.
     */
    public function destroy(Request $request, OfferRequest $offer): RedirectResponse
    {
        $business = PartnerBusiness::ownedBy($request->user());
        abort_unless($business && OfferRequest::available() && (int) $offer->shop_id === (int) $business->id, 404);
        if ($offer->status !== OfferRequest::SUBMITTED) {
            return back()->with('error', "Offer {$offer->discount_code} can no longer be deleted.");
        }

        try {
            $result = DB::transaction(function () use ($request, $offer) {
                $live = DB::table('partner_offers')->where('discount_code', $offer->discount_code)->lockForUpdate()->first(['id']);
                if ($live && DB::table('member_passes')->where('partner_offer_id', $live->id)->exists()) {
                    return 'used';
                }
                $updated = OfferRequest::whereKey($offer->id)->where('status', OfferRequest::SUBMITTED)->where('version', $offer->version)
                    ->update(['status' => OfferRequest::WITHDRAWN, 'version' => $offer->version + 1, 'updated_at' => now()]);
                if (! $updated) {
                    return 'stale';
                }
                if ($live) {
                    DB::table('partner_offers')->where('id', $live->id)->update([
                        'status' => 'deleted', 'updated_by' => $request->user()->id, 'version' => DB::raw('version + 1'), 'updated_at' => now(),
                    ]);
                }

                return 'deleted';
            });
        } catch (QueryException) {
            $result = 'frozen';
        }

        if ($result !== 'deleted') {
            return back()->with('error', match ($result) {
                'used' => "Members have already used {$offer->discount_code}, so it is kept with their savings records. Disable it instead.",
                'frozen' => "RAVU published {$offer->discount_code} after reviewing it, so it cannot be deleted here. Disable it or contact RAVU support.",
                default => 'This offer changed while you were looking at it. Refresh and try again.',
            });
        }
        ActivityLog::record('partner', 'offer_deleted', ['business' => $business->name, 'code' => $offer->discount_code], $offer);

        return back()->with('success', "Offer {$offer->discount_code} is deleted.");
    }

    /** A partner can take back an offer RAVU has not acted on yet. */
    /**
     * Publish an approved partner's offer straight to the marketplace: find or create the marketplace
     * partner for this shop, then issue the live offer members redeem. There is no admin review step;
     * the request row is kept as the audit trail and admins can still pause the live offer.
     */
    private function publish(PartnerBusiness $business, OfferRequest $record, User $user): void
    {
        // The marketplace partners table is the app's (`public`), not the old website table of the same name.
        $partners = AppSchema::publicTable('partners');
        $partnerId = DB::table($partners)->where('shop_id', $business->id)->value('id')
            ?? DB::table($partners)->insertGetId([
                'shop_id' => $business->id,
                'name' => $business->name,
                'category' => $business->business_category,
                'address' => $business->address,
                'phone' => $business->phone,
                'verified' => true,
                'consent_confirmed' => true,
                'status' => 'published',
                'version' => 1,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

        DB::table('partner_offers')->insert([
            'partner_id' => $partnerId,
            'title' => json_encode($record->title, JSON_UNESCAPED_UNICODE),
            'terms' => json_encode($record->terms, JSON_UNESCAPED_UNICODE),
            // The marketplace speaks 'both'/'rider'/'driver'.
            'audience' => ['all' => 'both', 'clients' => 'rider', 'drivers' => 'driver'][$record->audience],
            'eligible_plans' => json_encode($record->eligible_plans),
            'vehicle_types' => $record->vehicle_types ? json_encode($record->vehicle_types) : null,
            'discount_percent' => $record->discount_percent,
            'discount_code' => $record->discount_code,
            'starts_at' => $record->starts_at,
            'ends_at' => $record->ends_at,
            'redemption_limit' => $record->redemption_limit,
            ...$this->targetingColumns($record),
            'status' => 'published',
            'created_by' => $user->id,
            'updated_by' => $user->id,
            'version' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    /**
     * The request's targeting as columns for a raw partner_offers write, or nothing before the app has them.
     *
     * @return array<string, mixed>
     */
    private function targetingColumns(OfferRequest $record): array
    {
        if (! OfferRequest::targetingAvailable()) {
            return [];
        }
        $columns = [];
        foreach ($record->targeting() as $column => $value) {
            if ($column !== 'discount_percent') {
                $columns[$column] = is_array($value) ? json_encode(array_values($value)) : $value;
            }
        }

        return $columns;
    }

    public function withdraw(Request $request, OfferRequest $offer): RedirectResponse
    {
        $business = $this->business($request->user());
        abort_unless((int) $offer->shop_id === (int) $business->id, 404);
        if ($offer->status !== OfferRequest::SUBMITTED) {
            return back()->with('error', 'This offer can no longer be withdrawn.');
        }
        $updated = OfferRequest::whereKey($offer->id)->where('status', OfferRequest::SUBMITTED)->where('version', $offer->version)
            ->update(['status' => OfferRequest::WITHDRAWN, 'version' => $offer->version + 1, 'updated_at' => now()]);
        if (! $updated) {
            return back()->with('error', 'This offer changed while you were looking at it. Refresh and try again.');
        }
        // Pausing the live offer stops new redemptions; the issued terms are retained.
        DB::table('partner_offers')->where('discount_code', $offer->discount_code)->where('status', 'published')
            ->update(['status' => 'paused', 'updated_at' => now()]);
        ActivityLog::record('partner', 'offer_withdrawn', ['business' => $business->name, 'code' => $offer->discount_code], $offer);

        return back()->with('success', "Offer {$offer->discount_code} withdrawn and paused.");
    }

    /**
     * Pause a live offer: it leaves the RAVU app and new member passes and redemptions are refused (the app
     * only honours partner_offers rows that are 'published'). The partner can resume it at any time.
     */
    public function pause(Request $request, OfferRequest $offer): RedirectResponse
    {
        [$business, $live] = $this->ownLiveOffer($request, $offer, approved: false);
        if ($live->status !== 'published') {
            return back()->with('error', "Offer {$offer->discount_code} is not live, so it cannot be paused.");
        }

        return $this->move($request, $business, $offer, $live, 'published', 'paused', 'offer_paused',
            "Offer {$offer->discount_code} is paused. Members cannot use it until you resume it.");
    }

    /** Resume an offer the partner paused. An offer RAVU paused stays paused until RAVU lifts it. */
    public function resume(Request $request, OfferRequest $offer): RedirectResponse
    {
        [$business, $live] = $this->ownLiveOffer($request, $offer, approved: true);
        if ($live->status !== 'paused') {
            return back()->with('error', "Offer {$offer->discount_code} is not paused.");
        }
        if ((OfferRequest::lastStatusActions([$offer->id])[$offer->id] ?? null) !== 'offer_paused') {
            return back()->with('error', "RAVU paused offer {$offer->discount_code}. Contact RAVU support to resume it.");
        }
        if ($this->ended($live)) {
            return back()->with('error', "Offer {$offer->discount_code} has reached its end date. Propose a new offer instead.");
        }

        return $this->move($request, $business, $offer, $live, 'paused', 'published', 'offer_resumed',
            "Offer {$offer->discount_code} is live again for members.");
    }

    /**
     * Disable an offer: it is switched off in the RAVU app like a paused one, but moves to the partner's
     * Disabled tab instead of staying in the main list. The partner can turn it back on later.
     */
    public function disable(Request $request, OfferRequest $offer): RedirectResponse
    {
        [$business, $live] = $this->ownLiveOffer($request, $offer, approved: false);
        if (! in_array($live->status, ['published', 'paused'], true)) {
            return back()->with('error', "Offer {$offer->discount_code} cannot be disabled.");
        }
        // Remember who had it paused, so turning it back on never lifts a pause RAVU put in place.
        $before = $live->status === 'published' ? 'live'
            : ((OfferRequest::lastStatusActions([$offer->id])[$offer->id] ?? null) === 'offer_paused' ? 'paused_by_partner' : 'paused_by_ravu');

        return $this->move($request, $business, $offer, $live, $live->status, 'disabled', 'offer_disabled',
            "Offer {$offer->discount_code} is disabled. Members cannot use it, and you will find it under Disabled.", ['before' => $before]);
    }

    /** Turn a disabled offer back on. If RAVU had paused it before, it comes back paused. */
    public function reactivate(Request $request, OfferRequest $offer): RedirectResponse
    {
        [$business, $live] = $this->ownLiveOffer($request, $offer, approved: true);
        if ($live->status !== 'disabled') {
            return back()->with('error', "Offer {$offer->discount_code} is not disabled.");
        }
        if ($this->ended($live)) {
            return back()->with('error', "Offer {$offer->discount_code} has reached its end date. Propose a new offer instead.");
        }
        $ravuPaused = ($offer->lastDisable()['before'] ?? null) === 'paused_by_ravu';

        return $this->move($request, $business, $offer, $live, 'disabled', $ravuPaused ? 'paused' : 'published', 'offer_reactivated',
            $ravuPaused ? "Offer {$offer->discount_code} is back in your offers, still paused by RAVU." : "Offer {$offer->discount_code} is live again for members.");
    }

    /**
     * The partner's own offer request and its live partner_offers row. Pausing and disabling only take
     * members' access away, so a suspended business may still do them; resuming needs an approved one.
     *
     * @return array{0: PartnerBusiness, 1: object}
     */
    private function ownLiveOffer(Request $request, OfferRequest $offer, bool $approved): array
    {
        $business = $approved ? $this->business($request->user()) : PartnerBusiness::ownedBy($request->user());
        abort_unless($business && OfferRequest::available() && (int) $offer->shop_id === (int) $business->id, 404);
        $live = $offer->status === OfferRequest::WITHDRAWN ? null
            : DB::table('partner_offers')->where('discount_code', $offer->discount_code)->first(['id', 'status', 'ends_at']);
        if (! $live) {
            throw ValidationException::withMessages(['offer' => "Offer {$offer->discount_code} is not live for members, so there is nothing to change."]);
        }

        return [$business, $live];
    }

    /** Change the live offer's status only if nobody changed it meanwhile, and log it. */
    private function move(Request $request, PartnerBusiness $business, OfferRequest $offer, object $live, string $from, string $to, string $action, string $message, array $details = []): RedirectResponse
    {
        $updated = DB::table('partner_offers')->where('id', $live->id)->where('status', $from)->update([
            'status' => $to, 'updated_by' => $request->user()->id, 'version' => DB::raw('version + 1'), 'updated_at' => now(),
        ]);
        if (! $updated) {
            return back()->with('error', 'This offer changed while you were looking at it. Refresh and try again.');
        }
        ActivityLog::record('partner', $action, ['business' => $business->name, 'code' => $offer->discount_code, 'status' => $to] + $details, $offer);

        return back()->with('success', $message);
    }

    private function ended(object $live): bool
    {
        return now()->greaterThanOrEqualTo(CarbonImmutable::parse($live->ends_at));
    }

    /** Offers belong to an approved business; anything else gets a plain reason. */
    private function business(User $user): PartnerBusiness
    {
        if (! OfferRequest::available()) {
            throw ValidationException::withMessages(['offer' => 'Partner offers are not available yet. Please try again later.']);
        }
        $business = PartnerBusiness::ownedBy($user);
        if (! $business || $business->status !== 'approved' || $business->isLocked()) {
            throw ValidationException::withMessages([
                'offer' => $business && $business->isLocked()
                    ? 'Your business is '.$business->status.', so it cannot propose offers.'
                    : 'RAVU needs to approve your business registration before you can propose partner offers.',
            ]);
        }

        return $business;
    }
}
