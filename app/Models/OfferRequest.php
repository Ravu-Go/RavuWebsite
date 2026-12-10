<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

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

    /** Who an offer is for, in the API's words: clients (riders), drivers, or all members. */
    public const AUDIENCES = ['all' => 'All members', 'clients' => 'Riders (clients)', 'drivers' => 'Drivers'];

    /** Optional driver targeting, keyed by the RAVU app's vehicle_type. Empty means every driver. */
    public const VEHICLE_TYPES = ['motorcycle' => 'Boda boda', 'tuktuk' => 'Bajaji', 'car' => 'Taxi / private car'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'title' => 'array', 'terms' => 'array', 'eligible_plans' => 'array', 'vehicle_types' => 'array',
            'discount_percent' => 'integer', 'redemption_limit' => 'integer', 'version' => 'integer',
            'starts_at' => 'immutable_datetime', 'ends_at' => 'immutable_datetime', 'decided_at' => 'immutable_datetime',
        ];
    }

    /**
     * Whether the RAVU app's database has the offer tables yet (RAVU API migration 2026_12_13_000001).
     * Until it does, the portal and Super Admin show offers as not available instead of failing.
     */
    public static function available(): bool
    {
        return Schema::hasTable('offer_requests') && Schema::hasColumn('partner_offers', 'discount_code');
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
        if ($this->status !== self::PROPOSED || ! $this->draft_id) {
            return ['state' => $this->status, 'offer_id' => null];
        }
        $draft = DB::table('offer_drafts')->where('id', $this->draft_id)->first(['status', 'published_offer_id']);
        if (! $draft || ! $draft->published_offer_id) {
            return ['state' => ($draft->status ?? null) === 'rejected' ? 'declined' : 'in_review', 'offer_id' => null];
        }
        $offer = DB::table('partner_offers')->where('id', $draft->published_offer_id)->first(['status', 'ends_at']);

        return ['state' => match (true) {
            ! $offer => 'in_review',
            $offer->status === 'paused' => 'paused',
            $offer->status === 'published' && now()->greaterThanOrEqualTo($offer->ends_at) => 'ended',
            $offer->status === 'published' => 'live',
            default => 'in_review',
        }, 'offer_id' => (int) $draft->published_offer_id];
    }
}
