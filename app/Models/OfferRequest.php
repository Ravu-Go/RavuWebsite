<?php

namespace App\Models;

use App\Support\AppSchema;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * An offer a partner proposes from the portal, with its discount code (e.g. JUMAD10).
 *
 * The RAVU API owns this table (offer_requests). The website only adds submitted requests and lets the
 * partner withdraw one that is still submitted. Admin console staff turn a request into an ordinary
 * governed proposal (offer_drafts) or decline it; publishing creates the partner_offers row that members use.
 */
class OfferRequest extends Model
{
    protected $table = 'offer_requests';

    public const SUBMITTED = 'submitted';

    public const WITHDRAWN = 'withdrawn';

    public const PROPOSED = 'proposed';

    public const DECLINED = 'declined';

    /** Activity-log actions that change a live offer's status from the partner portal. */
    public const STATUS_ACTIONS = ['offer_published', 'offer_paused', 'offer_resumed', 'offer_disabled', 'offer_reactivated'];

    /** Who an offer is for, in the API's words: clients (riders), drivers, or all members. */
    public const AUDIENCES = ['all' => 'All members', 'clients' => 'Riders (clients)', 'drivers' => 'Drivers'];

    /** Optional driver targeting, keyed by the RAVU app's vehicle_type. Empty means every driver. */
    public const VEHICLE_TYPES = ['motorcycle' => 'Boda boda', 'tuktuk' => 'Bajaji', 'car' => 'Taxi / private car'];

    /** What a discount can cover: chosen offerings, a category of them, or the whole business. */
    public const TARGET_TYPES = ['offering' => 'Individual offering', 'category' => 'Category', 'business' => 'Business-wide'];

    public const DISCOUNT_TYPES = ['percent' => 'Percentage', 'amount' => 'Fixed amount (TZS)'];

    /** Targeting columns (RAVU API 2026_12_16_000002), carried onto the live offer with the rest of its terms. */
    public const TARGETING = ['discount_type', 'discount_amount_tzs', 'target_type', 'target_offering_ids', 'target_category', 'excluded_offering_ids', 'location_ids', 'min_purchase_tzs', 'max_discount_tzs'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'title' => 'array', 'terms' => 'array', 'eligible_plans' => 'array', 'vehicle_types' => 'array',
            'discount_percent' => 'integer', 'redemption_limit' => 'integer', 'version' => 'integer',
            'discount_amount_tzs' => 'integer', 'min_purchase_tzs' => 'integer', 'max_discount_tzs' => 'integer',
            'target_offering_ids' => 'array', 'excluded_offering_ids' => 'array', 'location_ids' => 'array',
            'starts_at' => 'immutable_datetime', 'ends_at' => 'immutable_datetime', 'decided_at' => 'immutable_datetime',
        ];
    }

    /**
     * Whether the RAVU app's database has the offer tables yet (RAVU API migration 2026_12_13_000001).
     * Until it does, the portal and Super Admin show offers as not available instead of failing.
     *
     * AppSchema resolves these across the connection's search_path (the tables live in `public`,
     * which plain Schema::has* checks miss here); see App\Support\AppSchema.
     */
    public static function available(): bool
    {
        return AppSchema::hasTable('offer_requests') && AppSchema::hasColumn('partner_offers', 'discount_code');
    }

    /** Whether the app's database can hold discount targeting yet. Until then every offer is a business-wide percentage. */
    public static function targetingAvailable(): bool
    {
        return AppSchema::hasColumn('offer_requests', 'target_type') && AppSchema::hasColumn('partner_offers', 'target_type');
    }

    /**
     * The discount's targeting terms, with the defaults of an offer made before targeting existed.
     *
     * @return array<string, mixed>
     */
    public function targeting(): array
    {
        $terms = [];
        foreach (self::TARGETING as $column) {
            $terms[$column] = $this->getAttribute($column);
        }
        $terms['discount_type'] ??= 'percent';
        $terms['target_type'] ??= 'business';
        $terms['discount_percent'] = $this->discount_percent;

        return $terms;
    }

    public function business()
    {
        return $this->belongsTo(PartnerBusiness::class, 'shop_id');
    }

    /**
     * Where the request stands for the partner. Once proposed, the governed proposal and the offer it
     * publishes decide: in review, live, paused or ended.
     *
     * @return array{state: string, offer_id: int|null}
     */
    public function progress(): array
    {
        if ($this->status === self::WITHDRAWN) {
            return ['state' => 'withdrawn', 'offer_id' => null];
        }
        // Offers go live on submit, so the live offer is found by its unique code (this also covers an
        // offer the admin console published through the governed pipeline, which carries the same code).
        $offer = DB::table('partner_offers')->where('discount_code', $this->discount_code)->first(['id', 'status', 'ends_at']);
        if (! $offer) {
            return ['state' => $this->status, 'offer_id' => null];
        }

        return ['state' => match (true) {
            $offer->status === 'disabled' => 'disabled',
            $offer->status === 'paused' => 'paused',
            $offer->status === 'published' && now()->greaterThanOrEqualTo($offer->ends_at) => 'ended',
            $offer->status === 'published' => 'live',
            default => 'in_review',
        }, 'offer_id' => (int) $offer->id];
    }

    /**
     * The partner's last status action on each offer, by request id (offer_paused, offer_disabled, ...).
     *
     * RAVU staff can pause a live offer from the admin console too, and that pause is theirs to lift. The
     * app's partner_offers row does not say who paused it, so the website's own activity log does: an offer
     * is paused by the partner only when the partner's last status action on it was offer_paused.
     *
     * @param  list<int>  $ids
     * @return array<int, string>
     */
    public static function lastStatusActions(array $ids): array
    {
        if ($ids === []) {
            return [];
        }

        return ActivityLog::category('partner')->whereIn('subject_id', $ids)->whereIn('action', self::STATUS_ACTIONS)
            ->orderBy('id')->get(['id', 'subject_id', 'action'])
            ->mapWithKeys(fn (ActivityLog $log) => [(int) $log->subject_id => $log->action])->all();
    }

    /** The details of the partner's last offer_disabled entry, to restore what was there before. */
    public function lastDisable(): array
    {
        $log = ActivityLog::category('partner')->where('subject_id', $this->id)->where('action', 'offer_disabled')->latest('id')->first();

        return (array) ($log?->details ?? []);
    }
}
