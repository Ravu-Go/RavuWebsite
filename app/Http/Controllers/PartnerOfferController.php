<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\MembershipPlan;
use App\Models\OfferRequest;
use App\Models\PartnerBusiness;
use App\Models\User;
use App\Support\AppSchema;
use App\Support\DiscountCode;
use Carbon\CarbonImmutable;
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
        $data = $request->validate(['percent' => ['required', 'integer', 'between:1,100']]);
        $business = $this->business($request->user());

        return response()->json(['code' => DiscountCode::generate($business->name, (int) $data['percent'])]);
    }

    public function store(Request $request): RedirectResponse
    {
        $business = $this->business($request->user());
        // The app's plans live in `public`; an old website table of the same name (without `active`) shadows it.
        $plans = MembershipPlan::from(AppSchema::publicTable('membership_plans'))->where('active', true)->pluck('code')->all();
        $today = CarbonImmutable::now(self::ZONE)->toDateString();
        $data = $request->validate([
            'title_en' => ['required', 'string', 'max:255'],
            'title_sw' => ['required', 'string', 'max:255'],
            'terms_en' => ['required', 'string', 'max:4000'],
            'terms_sw' => ['required', 'string', 'max:4000'],
            'discount_percent' => ['required', 'integer', 'between:1,100'],
            'audience' => ['required', Rule::in(array_keys(OfferRequest::AUDIENCES))],
            'vehicle_types' => ['nullable', 'array'],
            'vehicle_types.*' => ['string', 'distinct', Rule::in(array_keys(OfferRequest::VEHICLE_TYPES))],
            'eligible_plans' => ['present', 'array', 'max:50'],
            'eligible_plans.*' => ['string', 'distinct', Rule::in($plans)],
            'starts_on' => ['required', 'date_format:Y-m-d', 'after_or_equal:'.$today],
            'ends_on' => ['required', 'date_format:Y-m-d', 'after:starts_on', 'before_or_equal:'.CarbonImmutable::parse($today)->addYear()->toDateString()],
            'redemption_limit' => ['nullable', 'integer', 'between:1,1000000'],
        ], [
            'title_sw.required' => 'Add the Swahili title. RAVU publishes offers in English and Swahili.',
            'terms_sw.required' => 'Add the Swahili terms. RAVU publishes offers in English and Swahili.',
            'starts_on.after_or_equal' => 'The offer cannot start in the past.',
            'ends_on.after' => 'The end date must be after the start date.',
            'ends_on.before_or_equal' => 'An offer can run for up to a year. Propose a new one after that.',
        ]);

        $percent = (int) $data['discount_percent'];
        // Driver targeting only makes sense when drivers can use the offer; riders have no vehicle type.
        $vehicleTypes = $data['audience'] === 'clients' ? null : (array_values($data['vehicle_types'] ?? []) ?: null);
        $offer = null;
        // Two partners can reach the same code at the same moment; the unique code decides, then we take the next.
        for ($attempt = 0; $attempt < 3 && ! $offer; $attempt++) {
            $code = DiscountCode::generate($business->name, $percent);
            try {
                $offer = DB::transaction(function () use ($business, $request, $data, $vehicleTypes, $percent, $code) {
                    $record = OfferRequest::create([
                        'shop_id' => $business->id,
                        'requested_by' => $request->user()->id,
                        'title' => ['en' => trim($data['title_en']), 'sw' => trim($data['title_sw'])],
                        'terms' => ['en' => trim($data['terms_en']), 'sw' => trim($data['terms_sw'])],
                        'audience' => $data['audience'],
                        'vehicle_types' => $vehicleTypes,
                        'eligible_plans' => array_values($data['eligible_plans']),
                        'discount_percent' => $percent,
                        'discount_code' => $code,
                        'starts_at' => CarbonImmutable::parse($data['starts_on'], self::ZONE)->startOfDay()->utc(),
                        'ends_at' => CarbonImmutable::parse($data['ends_on'], self::ZONE)->endOfDay()->startOfSecond()->utc(),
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
            'business' => $business->name, 'code' => $offer->discount_code, 'percent' => $percent,
        ], $offer);

        return back()->with('success', "Offer {$offer->discount_code} is now live for members.");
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
            'status' => 'published',
            'created_by' => $user->id,
            'updated_by' => $user->id,
            'version' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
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
            throw ValidationException::withMessages(['offer' => "Offer {$offer->discount_code} is not in the RAVU app, so there is nothing to change."]);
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
