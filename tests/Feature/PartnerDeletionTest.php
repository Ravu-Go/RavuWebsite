<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\OfferRequest;
use App\Models\PartnerBusiness;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * A partner deleting their business, or their whole account, from the portal.
 */
class PartnerDeletionTest extends TestCase
{
    use RefreshDatabase;

    private function partnerWithBusiness(string $status = 'approved', string $name = 'Juma Garage'): User
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        DB::table('shops')->insert(['owner_id' => $partner->id, 'name' => $name, 'business_category' => 'garages', 'phone' => '+255712345678',
            'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => $status, 'created_at' => now(), 'updated_at' => now()]);

        return $partner;
    }

    /** A live discount, one waiting for review and an active product. */
    private function withOffersAndOfferings(User $partner): PartnerBusiness
    {
        $this->actingAs($partner)->post('/partner/offers', [
            'title_en' => 'Ten percent off servicing', 'title_sw' => 'Punguzo la asilimia kumi kwa huduma',
            'terms_en' => 'Show your RAVU member pass before paying.', 'terms_sw' => 'Onyesha pasi yako ya RAVU kabla ya kulipa.',
            'discount_percent' => 10, 'audience' => 'all', 'eligible_plans' => [],
            'starts_on' => now('Africa/Dar_es_Salaam')->toDateString(), 'ends_on' => now('Africa/Dar_es_Salaam')->addMonth()->toDateString(),
            'redemption_limit' => 100,
        ])->assertSessionHasNoErrors();
        $business = PartnerBusiness::ownedBy($partner);
        DB::table('shop_offerings')->insert(['shop_id' => $business->id, 'kind' => 'service', 'name' => 'Oil change', 'category' => 'Servicing',
            'status' => 'active', 'review_status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);

        return $business;
    }

    public function test_deleting_the_business_archives_it_and_stops_its_discounts_and_offerings(): void
    {
        $partner = $this->partnerWithBusiness();
        $business = $this->withOffersAndOfferings($partner);
        $this->assertSame('published', DB::table('partner_offers')->value('status'));

        $this->actingAs($partner)->delete('/partner/business', ['confirm_name' => '  juma garage '])
            ->assertSessionHasNoErrors()->assertRedirect('/partner-dashboard')->assertSessionHas('success', 'Juma Garage was deleted.');

        $this->assertSame('archived', $business->fresh()->status);
        $this->assertSame('deleted', DB::table('partner_offers')->value('status'));
        $this->assertSame(OfferRequest::WITHDRAWN, OfferRequest::sole()->status);
        $this->assertSame('archived', DB::table('shop_offerings')->value('status'));
        $this->assertNotNull(ActivityLog::firstWhere('action', 'business_deleted'));

        // The account stays, without a business, so the partner can register a new one.
        $this->assertTrue($partner->fresh()->isPartnerUser());
        $this->assertNull(PartnerBusiness::ownedBy($partner));
        $this->actingAs($partner)->get('/partner-dashboard')->assertOk()->assertInertia(fn ($page) => $page->where('business', null));
    }

    public function test_the_business_name_must_be_typed_to_delete_it(): void
    {
        $partner = $this->partnerWithBusiness();

        $this->actingAs($partner)->delete('/partner/business', ['confirm_name' => 'Juma'])->assertSessionHasErrors('confirm_name');
        $this->actingAs($partner)->delete('/partner/business', [])->assertSessionHasErrors('confirm_name');

        $this->assertSame('approved', PartnerBusiness::sole()->status);
    }

    public function test_a_suspended_business_cannot_be_deleted_by_the_partner(): void
    {
        $partner = $this->partnerWithBusiness('suspended');

        $this->actingAs($partner)->delete('/partner/business', ['confirm_name' => 'Juma Garage'])->assertSessionHasErrors('confirm_name');

        $this->assertSame('suspended', PartnerBusiness::sole()->status);
    }

    public function test_deleting_the_account_closes_it_deletes_the_business_and_signs_out(): void
    {
        $partner = $this->partnerWithBusiness();
        $business = $this->withOffersAndOfferings($partner);
        DB::table('sessions')->insert(['id' => 'other-browser', 'user_id' => $partner->id, 'payload' => '', 'last_activity' => now()->getTimestamp()]);

        $this->actingAs($partner)->delete('/partner/account', ['confirm' => strtoupper($partner->email)])
            ->assertSessionHasNoErrors()->assertRedirect('/login');

        $this->assertGuest();
        $partner->refresh();
        $this->assertSame('closed', $partner->getAttributes()['status']);
        $this->assertNotNull($partner->getAttributes()['closed_at']);
        $this->assertFalse($partner->isPartnerUser());
        $this->assertSame('archived', $business->fresh()->status);
        $this->assertSame('deleted', DB::table('partner_offers')->value('status'));
        $this->assertSame(0, DB::table('sessions')->where('user_id', $partner->id)->count());
        $this->assertNotNull(ActivityLog::firstWhere('action', 'account_deleted'));

        // The closed account can't sign back in.
        $this->post('/login', ['email' => $partner->email, 'password' => 'password']);
        $this->assertGuest();
    }

    public function test_the_email_must_be_typed_to_delete_the_account(): void
    {
        $partner = $this->partnerWithBusiness();

        $this->actingAs($partner)->delete('/partner/account', ['confirm' => 'someone@example.test'])->assertSessionHasErrors('confirm');

        $this->assertAuthenticatedAs($partner);
        $this->assertSame('active', $partner->fresh()->getAttributes()['status']);
        $this->assertSame('approved', PartnerBusiness::sole()->status);
    }
}
