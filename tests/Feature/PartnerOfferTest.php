<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\OfferRequest;
use App\Models\User;
use App\Support\DiscountCode;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PartnerOfferTest extends TestCase
{
    use RefreshDatabase;

    private function partnerWithBusiness(string $status = 'approved', string $name = 'Juma Garage'): User
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        DB::table('shops')->insert(['owner_id' => $partner->id, 'name' => $name, 'business_category' => 'garages', 'phone' => '+255712345678',
            'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => $status, 'created_at' => now(), 'updated_at' => now()]);

        return $partner;
    }

    private function offer(array $extra = []): array
    {
        return array_replace([
            'title_en' => 'Ten percent off servicing', 'title_sw' => 'Punguzo la asilimia kumi kwa huduma',
            'terms_en' => 'Show your RAVU member pass before paying.', 'terms_sw' => 'Onyesha pasi yako ya RAVU kabla ya kulipa.',
            'discount_percent' => 10, 'audience' => 'all', 'eligible_plans' => [],
            'starts_on' => now('Africa/Dar_es_Salaam')->toDateString(), 'ends_on' => now('Africa/Dar_es_Salaam')->addMonth()->toDateString(),
            'redemption_limit' => 100,
        ], $extra);
    }

    /** Dates for a further business-wide offer that doesn't overlap the first (one discount per offering at a time). */
    private function later(int $slot, array $extra = []): array
    {
        $start = now('Africa/Dar_es_Salaam')->addMonths(2 * $slot);

        return $extra + ['starts_on' => $start->toDateString(), 'ends_on' => $start->copy()->addMonth()->toDateString()];
    }

    public function test_codes_are_the_business_prefix_d_and_the_percentage(): void
    {
        $this->assertSame('JUMAD10', DiscountCode::base('Juma Garage', 10));
        $this->assertSame('RAVUD10', DiscountCode::base('RAVU', 10));
        $this->assertSame('ABMOTOD15', DiscountCode::base('AB Motors Ltd', 15));
        $this->assertSame('CAFED5', DiscountCode::base('Café', 5));
    }

    public function test_an_approved_business_proposes_an_offer_and_gets_its_code(): void
    {
        $partner = $this->partnerWithBusiness();
        $this->actingAs($partner)->getJson('/partner/offers/code?percent=10')->assertOk()->assertJson(['code' => 'JUMAD10']);

        $this->actingAs($partner)->post('/partner/offers', $this->offer())
            ->assertSessionHasNoErrors()->assertSessionHas('success', 'Offer JUMAD10 is now live for members.');

        $request = OfferRequest::sole();
        $this->assertSame('JUMAD10', $request->discount_code);
        $this->assertSame(10, $request->discount_percent);
        $this->assertSame('submitted', $request->status);
        $this->assertSame(['en' => 'Ten percent off servicing', 'sw' => 'Punguzo la asilimia kumi kwa huduma'], $request->title);
        $this->assertSame($partner->id, (int) $request->requested_by);
        // A Dar es Salaam day: the offer starts at local midnight (21:00 UTC the day before).
        $this->assertSame('21:00:00', $request->starts_at->utc()->format('H:i:s'));
        $this->assertSame('20:59:59', $request->ends_at->utc()->format('H:i:s'));
        $this->assertNotNull(ActivityLog::firstWhere('action', 'offer_published'));

        // The offer is live immediately: a marketplace partner is created for the shop and the offer issued.
        $partnerRow = DB::table('partners')->where('shop_id', $request->shop_id)->first();
        $this->assertNotNull($partnerRow);
        $this->assertSame('Juma Garage', $partnerRow->name);
        $live = DB::table('partner_offers')->where('discount_code', 'JUMAD10')->first();
        $this->assertNotNull($live);
        $this->assertSame('published', $live->status);
        $this->assertSame((int) $partnerRow->id, (int) $live->partner_id);
        $this->assertSame('live', $request->progress()['state']);

        // The same percentage again gets the next code; another percentage gets its own.
        $this->actingAs($partner)->post('/partner/offers', $this->offer($this->later(1)))->assertSessionHasNoErrors();
        $this->actingAs($partner)->post('/partner/offers', $this->offer($this->later(2, ['discount_percent' => 15])))->assertSessionHasNoErrors();
        $this->assertSame(['JUMAD10', 'JUMA2D10', 'JUMAD15'], OfferRequest::orderBy('id')->pluck('discount_code')->all());

        // A code already issued on a published offer is skipped too.
        DB::table('partner_offers')->insert(['partner_id' => 1, 'title' => '{}', 'terms' => '{}', 'starts_at' => now(), 'ends_at' => now()->addDay(),
            'status' => 'published', 'discount_percent' => 20, 'discount_code' => 'JUMAD20', 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($partner)->getJson('/partner/offers/code?percent=20')->assertJson(['code' => 'JUMA2D20']);
    }

    public function test_an_offer_goes_live_before_the_app_database_has_discount_targeting(): void
    {
        // Staging can run this release before RAVU API migration 2026_12_16 adds targeting and offerings.
        foreach (['offer_requests', 'partner_offers'] as $table) {
            Schema::table($table, fn ($t) => $t->dropColumn(OfferRequest::TARGETING));
        }
        Schema::drop('shop_offerings');
        $this->assertFalse(OfferRequest::targetingAvailable());
        $partner = $this->partnerWithBusiness();

        $this->actingAs($partner)->post('/partner/offers', $this->offer())->assertSessionHasNoErrors()->assertSessionHas('success');

        $request = OfferRequest::sole();
        $this->assertSame(10, (int) $request->discount_percent);
        $this->assertSame(1, DB::table('partner_offers')->where('discount_code', $request->discount_code)->where('status', 'published')->count());
        $this->actingAs($partner)->get('/partner-dashboard')->assertOk();
    }

    public function test_offers_need_both_languages_sensible_dates_and_a_real_percentage(): void
    {
        $partner = $this->partnerWithBusiness();
        $this->actingAs($partner)->post('/partner/offers', $this->offer(['title_sw' => '', 'terms_sw' => '']))
            ->assertSessionHasErrors(['title_sw', 'terms_sw']);
        $this->actingAs($partner)->post('/partner/offers', $this->offer(['discount_percent' => 0]))->assertSessionHasErrors('discount_percent');
        $this->actingAs($partner)->post('/partner/offers', $this->offer(['discount_percent' => 101]))->assertSessionHasErrors('discount_percent');
        $this->actingAs($partner)->post('/partner/offers', $this->offer(['starts_on' => now()->subDays(3)->toDateString()]))->assertSessionHasErrors('starts_on');
        $this->actingAs($partner)->post('/partner/offers', $this->offer(['ends_on' => now()->subDay()->toDateString()]))->assertSessionHasErrors('ends_on');
        $this->actingAs($partner)->post('/partner/offers', $this->offer(['audience' => 'everyone']))->assertSessionHasErrors('audience');
        $this->actingAs($partner)->post('/partner/offers', $this->offer(['eligible_plans' => ['NOPE']]))->assertSessionHasErrors('eligible_plans.0');
        $this->assertSame(0, OfferRequest::count());
    }

    public function test_a_driver_offer_can_target_vehicle_types_and_rider_offers_ignore_them(): void
    {
        $partner = $this->partnerWithBusiness();

        $this->actingAs($partner)->post('/partner/offers', $this->offer(['audience' => 'drivers', 'vehicle_types' => ['motorcycle', 'tuktuk']]))
            ->assertSessionHasNoErrors();
        $this->assertSame(['motorcycle', 'tuktuk'], OfferRequest::latest('id')->first()->vehicle_types);

        // Unknown vehicle types are rejected.
        $this->actingAs($partner)->post('/partner/offers', $this->offer(['discount_percent' => 15, 'audience' => 'drivers', 'vehicle_types' => ['lorry']]))
            ->assertSessionHasErrors('vehicle_types.0');

        // A riders-only offer keeps no vehicle targeting even if some is sent.
        $this->actingAs($partner)->post('/partner/offers', $this->offer($this->later(1, ['discount_percent' => 20, 'audience' => 'clients', 'vehicle_types' => ['motorcycle']])))
            ->assertSessionHasNoErrors();
        $this->assertNull(OfferRequest::latest('id')->first()->vehicle_types);
    }

    public function test_only_an_approved_business_can_propose_offers(): void
    {
        foreach (['pending', 'rejected', 'suspended'] as $status) {
            $partner = $this->partnerWithBusiness($status, "Shop {$status}");
            $this->actingAs($partner)->post('/partner/offers', $this->offer())->assertSessionHasErrors('offer');
        }
        $noBusiness = $this->makeUser(['role' => 'merchant']);
        $this->actingAs($noBusiness)->post('/partner/offers', $this->offer())->assertSessionHasErrors('offer');
        $this->assertSame(0, OfferRequest::count());
    }

    public function test_a_partner_withdraws_only_their_own_offer_and_only_while_it_waits(): void
    {
        $partner = $this->partnerWithBusiness();
        $other = $this->partnerWithBusiness('approved', 'Neema Fuel');
        $this->actingAs($partner)->post('/partner/offers', $this->offer());
        $this->actingAs($partner)->post('/partner/offers', $this->offer($this->later(1, ['discount_percent' => 5])));
        [$first, $second] = OfferRequest::orderBy('id')->get()->all();

        $this->actingAs($other)->post("/partner/offers/{$first->id}/withdraw")->assertNotFound();
        $this->actingAs($partner)->post("/partner/offers/{$first->id}/withdraw")->assertSessionHas('success');
        $this->assertSame('withdrawn', $first->fresh()->status);
        $this->assertSame(2, $first->fresh()->version);

        // Once RAVU has acted on it, it stays.
        $second->forceFill(['status' => 'proposed', 'draft_id' => 1, 'decided_by' => 1, 'decided_at' => now()])->save();
        $this->actingAs($partner)->post("/partner/offers/{$second->id}/withdraw")->assertSessionHas('error');
        $this->assertSame('proposed', $second->fresh()->status);
        // A withdrawn code is never reissued.
        $this->actingAs($partner)->getJson('/partner/offers/code?percent=10')->assertJson(['code' => 'JUMA2D10']);
    }

    /** A live offer (published on submit) with redemptions in every state. */
    private function liveOffer(User $partner): int
    {
        $this->actingAs($partner)->post('/partner/offers', $this->offer());
        $offerId = (int) DB::table('partner_offers')->where('discount_code', 'JUMAD10')->value('id');

        $member = $this->makeUser(['role' => 'rider']);
        foreach ([['confirmed', 2000000, 1800000], ['confirmed', 1000000, 900000], ['pending', 500000, 450000], ['rejected', 300000, 270000]] as $i => [$status, $quoted, $paid]) {
            $pass = DB::table('member_passes')->insertGetId(['user_id' => $member->id, 'partner_offer_id' => $offerId, 'code' => 'RVU-TEST'.$i, 'expires_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
            DB::table('redemptions')->insert(['user_id' => $member->id, 'member_pass_id' => $pass, 'status' => $status,
                'quoted_amount_minor' => $quoted, 'paid_amount_minor' => $paid, 'saving_amount_minor' => $quoted - $paid, 'created_at' => now(), 'updated_at' => now()]);
        }
        // A redemption written before minor units existed (whole shillings only).
        $pass = DB::table('member_passes')->insertGetId(['user_id' => $member->id, 'partner_offer_id' => $offerId, 'code' => 'RVU-OLD', 'expires_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        DB::table('redemptions')->insert(['user_id' => $member->id, 'member_pass_id' => $pass, 'status' => 'confirmed',
            'quoted_amount' => 10000, 'paid_amount' => 9000, 'saving_amount' => 1000, 'created_at' => now(), 'updated_at' => now()]);

        return $offerId;
    }

    public function test_the_partner_sees_each_offer_go_live_with_its_redemptions(): void
    {
        $partner = $this->partnerWithBusiness();
        $this->liveOffer($partner);

        $this->actingAs($partner)->get('/partner-dashboard')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('can_propose_offers', true)
            ->where('offers.0.code', 'JUMAD10')
            ->where('offers.0.state', 'live')
            ->where('offers.0.redemptions.counts.confirmed', 3)
            ->where('offers.0.redemptions.counts.pending', 1)
            ->where('offers.0.redemptions.counts.total', 5)
            // Confirmed savings in minor units: TZS 2,000 + 1,000 + 1,000 (the older whole-shilling row).
            ->where('offers.0.redemptions.confirmed.saving_minor', 200000 + 100000 + 100000)
            ->where('offers.0.redemptions.claimed.saving_minor', 50000 + 30000));
    }

    public function test_super_admin_tracks_and_exports_offer_redemptions_by_code(): void
    {
        $partner = $this->partnerWithBusiness();
        $this->liveOffer($partner);
        $this->actingAs($partner)->post('/partner/offers', $this->offer($this->later(1, ['discount_percent' => 25])));
        $admin = $this->makeUser(['role' => 'administrator']);

        $this->actingAs($admin)->get('/super-admin?section=offers')->assertOk()->assertInertia(fn (Assert $page) => $page
            // Offers go live on submit, so both are live and none is awaiting review.
            ->where('offers.summary.awaiting_review', 0)
            ->where('offers.summary.live', 2)
            // Offers list is newest-first, so JUMAD25 leads and JUMAD10 (with the redemptions) follows.
            ->where('offers.offers.0.code', 'JUMAD25')
            ->where('offers.offers.1.code', 'JUMAD10')
            ->where('offers.offers.1.business', 'Juma Garage')
            ->where('offers.offers.1.redemptions.confirmed.paid_minor', 1800000 + 900000 + 900000)
            ->where('offers.totals.counts.total', 5)
            ->where('offers.requests.0.code', 'JUMAD25')
            ->where('offers.requests.0.state', 'live')
            ->where('offers.requests.1.state', 'live'));

        $this->actingAs($admin)->get('/super-admin?section=offers&q=jumad')->assertInertia(fn (Assert $page) => $page->has('offers.offers', 2));
        $this->actingAs($admin)->get('/super-admin?section=offers&q=nothing-like-this')->assertInertia(fn (Assert $page) => $page->has('offers.offers', 0));

        $csv = $this->actingAs($admin)->get('/super-admin/offers/export')->assertOk()->streamedContent();
        $lines = array_values(array_filter(explode("\n", $csv)));
        $this->assertCount(6, $lines); // header + 5 redemptions
        $this->assertStringContainsString('JUMAD10,10,"Ten percent off servicing","Juma Garage"', $csv);
        $this->assertStringContainsString(',confirmed,20000.00,18000.00,2000.00,yes', $csv);
        $this->assertStringContainsString(',confirmed,10000.00,9000.00,1000.00,yes', $csv);
        $this->assertNotNull(ActivityLog::firstWhere('action', 'offers_exported'));

        // Partners cannot see it.
        $this->actingAs($partner)->get('/super-admin/offers/export')->assertForbidden();
    }

    public function test_before_the_app_has_the_offer_tables_offers_show_as_not_available(): void
    {
        $partner = $this->partnerWithBusiness();
        Schema::drop('offer_requests');

        $this->actingAs($partner)->get('/partner-dashboard')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('offers_available', false)->where('can_propose_offers', false)->where('offers', []));
        $this->actingAs($partner)->post('/partner/offers', $this->offer())->assertSessionHasErrors('offer');

        $admin = $this->makeUser(['role' => 'administrator']);
        $this->actingAs($admin)->get('/super-admin?section=offers')->assertOk()->assertInertia(fn (Assert $page) => $page->where('offers.available', false));
        $this->actingAs($admin)->get('/super-admin/offers/export')->assertNotFound();
    }

    public function test_a_partner_pauses_resumes_disables_and_turns_back_on_their_live_offer(): void
    {
        $partner = $this->partnerWithBusiness();
        $other = $this->partnerWithBusiness('approved', 'Neema Fuel');
        $this->actingAs($partner)->post('/partner/offers', $this->offer());
        $request = OfferRequest::sole();
        $status = fn () => DB::table('partner_offers')->where('discount_code', 'JUMAD10')->value('status');

        // Only the owner can touch it.
        $this->actingAs($other)->post("/partner/offers/{$request->id}/pause")->assertNotFound();
        $this->assertSame('published', $status());

        // Pause: the app only honours 'published' offers, so members cannot use it.
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/pause")->assertSessionHas('success');
        $this->assertSame('paused', $status());
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('offers.0.state', 'paused')->where('offers.0.paused_by', 'partner'));

        // Resume.
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/resume")->assertSessionHas('success');
        $this->assertSame('published', $status());
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/resume")->assertSessionHas('error');

        // Disable moves it to the Disabled state; turning it back on makes it live again.
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/disable")->assertSessionHas('success');
        $this->assertSame('disabled', $status());
        $this->assertSame('disabled', $request->fresh()->progress()['state']);
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/pause")->assertSessionHas('error');
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/resume")->assertSessionHas('error');
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/reactivate")->assertSessionHas('success');
        $this->assertSame('published', $status());
        $this->assertNotNull(ActivityLog::firstWhere('action', 'offer_disabled'));

        $admin = $this->makeUser(['role' => 'administrator']);
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/disable");
        $this->actingAs($admin)->get('/super-admin?section=offers')->assertInertia(fn (Assert $page) => $page
            ->where('offers.offers.0.state', 'disabled')->where('offers.summary.live', 0));
    }

    public function test_a_partner_cannot_lift_a_pause_ravu_put_in_place(): void
    {
        $partner = $this->partnerWithBusiness();
        $this->actingAs($partner)->post('/partner/offers', $this->offer());
        $request = OfferRequest::sole();
        // RAVU staff pause it from the admin console.
        DB::table('partner_offers')->where('discount_code', 'JUMAD10')->update(['status' => 'paused']);
        $status = fn () => DB::table('partner_offers')->where('discount_code', 'JUMAD10')->value('status');

        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page->where('offers.0.paused_by', 'ravu'));
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/resume")->assertSessionHas('error');
        $this->assertSame('paused', $status());

        // The partner can still disable it, but turning it back on keeps RAVU's pause.
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/disable")->assertSessionHas('success');
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/reactivate")->assertSessionHas('success');
        $this->assertSame('paused', $status());
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/resume")->assertSessionHas('error');
    }

    public function test_an_ended_or_suspended_offer_is_not_turned_back_on(): void
    {
        $partner = $this->partnerWithBusiness();
        $this->actingAs($partner)->post('/partner/offers', $this->offer());
        $request = OfferRequest::sole();
        $status = fn () => DB::table('partner_offers')->where('discount_code', 'JUMAD10')->value('status');

        // A suspended business can still switch its offer off, but not back on.
        DB::table('shops')->update(['status' => 'suspended']);
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/pause")->assertSessionHas('success');
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/resume")->assertSessionHasErrors('offer');
        $this->assertSame('paused', $status());

        DB::table('shops')->update(['status' => 'approved']);
        DB::table('partner_offers')->update(['ends_at' => now()->subMinute()]);
        $this->actingAs($partner)->post("/partner/offers/{$request->id}/resume")->assertSessionHas('error');
        $this->assertSame('paused', $status());
    }

    public function test_a_partner_edits_an_unused_offer_and_it_changes_in_the_app(): void
    {
        $partner = $this->partnerWithBusiness();
        $other = $this->partnerWithBusiness('approved', 'Neema Fuel');
        $this->actingAs($partner)->post('/partner/offers', $this->offer());
        $request = OfferRequest::sole();
        $edit = array_diff_key($this->offer([
            'title_en' => 'Ten percent off tyres', 'audience' => 'drivers', 'vehicle_types' => ['motorcycle'],
            'ends_on' => now('Africa/Dar_es_Salaam')->addMonths(2)->toDateString(), 'redemption_limit' => 50,
        ]), ['discount_percent' => true]);

        $this->actingAs($other)->put("/partner/offers/{$request->id}", $edit)->assertNotFound();
        // The discount is part of the code, so it cannot change.
        $this->actingAs($partner)->put("/partner/offers/{$request->id}", $edit + ['discount_percent' => 20])->assertSessionHasErrors('discount_percent');

        $this->actingAs($partner)->put("/partner/offers/{$request->id}", $edit)->assertSessionHasNoErrors()->assertSessionHas('success');
        $request->refresh();
        $this->assertSame('Ten percent off tyres', $request->title['en']);
        $this->assertSame(['motorcycle'], $request->vehicle_types);
        $this->assertSame(50, $request->redemption_limit);
        $this->assertSame('JUMAD10', $request->discount_code);
        $live = DB::table('partner_offers')->where('discount_code', 'JUMAD10')->first();
        $this->assertSame('Ten percent off tyres', json_decode($live->title, true)['en']);
        $this->assertSame('driver', $live->audience);
        $this->assertSame(50, (int) $live->redemption_limit);
        $this->assertSame('published', $live->status);
        $this->assertNotNull(ActivityLog::firstWhere('action', 'offer_edited'));

        // Once a member has taken a pass, the terms stay.
        DB::table('member_passes')->insert(['user_id' => $partner->id, 'partner_offer_id' => $live->id, 'code' => 'RVU-EDIT', 'expires_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page->where('offers.0.used', true));
        $this->actingAs($partner)->put("/partner/offers/{$request->id}", array_replace($edit, ['title_en' => 'Changed again']))->assertSessionHas('error');
        $this->assertSame('Ten percent off tyres', $request->fresh()->title['en']);
    }

    public function test_an_edit_keeps_a_start_date_that_has_passed_but_cannot_move_it_into_the_past(): void
    {
        $partner = $this->partnerWithBusiness();
        $this->actingAs($partner)->post('/partner/offers', $this->offer());
        $request = OfferRequest::sole();
        $started = now('Africa/Dar_es_Salaam')->subDays(5);
        $request->forceFill(['starts_at' => $started->copy()->startOfDay()->utc()])->save();
        $edit = array_diff_key($this->offer(), ['discount_percent' => true]);

        $this->actingAs($partner)->put("/partner/offers/{$request->id}", array_replace($edit, ['starts_on' => $started->toDateString()]))->assertSessionHasNoErrors();
        $this->actingAs($partner)->put("/partner/offers/{$request->id}", array_replace($edit, ['starts_on' => $started->copy()->subDay()->toDateString()]))->assertSessionHasErrors('starts_on');
        $this->actingAs($partner)->put("/partner/offers/{$request->id}", array_replace($edit, ['starts_on' => $started->copy()->addDay()->toDateString()]))->assertSessionHasErrors('starts_on');
    }

    public function test_a_partner_deletes_an_unused_offer_but_not_one_members_used(): void
    {
        $partner = $this->partnerWithBusiness();
        $other = $this->partnerWithBusiness('approved', 'Neema Fuel');
        $this->actingAs($partner)->post('/partner/offers', $this->offer());
        $this->actingAs($partner)->post('/partner/offers', $this->offer($this->later(1, ['discount_percent' => 15])));
        [$unused, $used] = OfferRequest::orderBy('id')->get()->all();
        $usedOffer = (int) DB::table('partner_offers')->where('discount_code', 'JUMAD15')->value('id');
        DB::table('member_passes')->insert(['user_id' => $partner->id, 'partner_offer_id' => $usedOffer, 'code' => 'RVU-DEL', 'expires_at' => now(), 'created_at' => now(), 'updated_at' => now()]);

        $this->actingAs($other)->delete("/partner/offers/{$unused->id}")->assertNotFound();

        // Deleting keeps the request and code (the app retains them) but switches the offer off and hides it.
        $this->actingAs($partner)->delete("/partner/offers/{$unused->id}")->assertSessionHas('success');
        $this->assertSame('withdrawn', $unused->fresh()->status);
        $this->assertSame('deleted', DB::table('partner_offers')->where('discount_code', 'JUMAD10')->value('status'));
        $this->assertNotNull(ActivityLog::firstWhere('action', 'offer_deleted'));
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->has('offers', 1)->where('offers.0.code', 'JUMAD15'));
        $this->actingAs($partner)->getJson('/partner/offers/code?percent=10')->assertJson(['code' => 'JUMA2D10']);

        // A used offer is kept with its savings records.
        $this->actingAs($partner)->delete("/partner/offers/{$used->id}")->assertSessionHas('error');
        $this->assertSame('submitted', $used->fresh()->status);
        $this->assertSame('published', DB::table('partner_offers')->where('id', $usedOffer)->value('status'));

        $admin = $this->makeUser(['role' => 'administrator']);
        $this->actingAs($admin)->get('/super-admin?section=offers')->assertInertia(fn (Assert $page) => $page
            ->where('offers.offers.1.code', 'JUMAD10')->where('offers.offers.1.state', 'deleted'));
    }
}
