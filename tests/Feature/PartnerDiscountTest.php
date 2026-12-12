<?php

namespace Tests\Feature;

use App\Models\OfferRequest;
use App\Models\User;
use App\Support\DiscountCalculator;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PartnerDiscountTest extends TestCase
{
    use RefreshDatabase;

    private int $shop;

    /** @var array<string, int> offering ids by name */
    private array $ids = [];

    private function partner(): User
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        $this->shop = (int) DB::table('shops')->insertGetId(['owner_id' => $partner->id, 'name' => 'Juma Garage', 'business_category' => 'Automotive',
            'phone' => '+255712345678', 'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        foreach ([['Oil change', 'Maintenance', 'fixed', 50000], ['Brake check', 'Maintenance', 'quote', null], ['Car tyre', 'Tyres', 'fixed', 120000]] as [$name, $category, $model, $price]) {
            $this->ids[$name] = (int) DB::table('shop_offerings')->insertGetId(['shop_id' => $this->shop, 'kind' => 'service', 'name' => $name, 'category' => $category,
                'pricing_model' => $model, 'price_tzs' => $price, 'review_status' => 'approved', 'reviewed_by' => $partner->id, 'created_at' => now(), 'updated_at' => now()]);
        }

        return $partner;
    }

    private function discount(array $extra = []): array
    {
        return array_replace([
            'title_en' => 'Member discount', 'title_sw' => 'Punguzo la wanachama',
            'terms_en' => 'Show your RAVU member pass.', 'terms_sw' => 'Onyesha pasi yako ya RAVU.',
            'discount_type' => 'percent', 'discount_percent' => 15, 'audience' => 'all', 'eligible_plans' => [],
            'starts_on' => now('Africa/Dar_es_Salaam')->toDateString(), 'ends_on' => now('Africa/Dar_es_Salaam')->addMonth()->toDateString(),
            'target_type' => 'offering', 'target_offering_ids' => [],
        ], $extra);
    }

    public function test_a_discount_on_one_offering_goes_live_with_its_targeting(): void
    {
        $partner = $this->partner();
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['target_offering_ids' => [$this->ids['Oil change']], 'max_discount_tzs' => 10000]))
            ->assertSessionHasNoErrors();

        $request = OfferRequest::sole();
        $this->assertSame('offering', $request->target_type);
        $this->assertSame([$this->ids['Oil change']], $request->target_offering_ids);
        $live = DB::table('partner_offers')->where('discount_code', $request->discount_code)->first();
        $this->assertSame('offering', $live->target_type);
        $this->assertSame([$this->ids['Oil change']], json_decode($live->target_offering_ids, true));
        $this->assertSame(10000, (int) $live->max_discount_tzs);

        // The portal shows the member price worked out on the server: TZS 50,000 less 15% is TZS 42,500.
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('offers.0.discount.label', '15% off (up to TZS 10,000)')
            ->where('offers.0.targets.0.name', 'Oil change')
            ->where('offers.0.targets.0.preview.member_price', 42500)
            ->where('offers.0.targets.0.preview.saved', 7500));
    }

    public function test_a_fixed_amount_discount_gets_its_own_code_and_cannot_exceed_the_price(): void
    {
        $partner = $this->partner();
        $this->actingAs($partner)->getJson('/partner/offers/code?type=amount&value=5000')->assertJson(['code' => 'JUMAT5000']);
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['discount_type' => 'amount', 'discount_percent' => null, 'discount_amount_tzs' => 60000,
            'target_offering_ids' => [$this->ids['Oil change']]]))->assertSessionHasErrors('discount_amount_tzs');
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['discount_type' => 'amount', 'discount_percent' => null, 'discount_amount_tzs' => 5000,
            'target_offering_ids' => [$this->ids['Oil change']], 'max_discount_tzs' => 1000]))->assertSessionHasErrors('max_discount_tzs');
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['discount_type' => 'amount', 'discount_percent' => null, 'discount_amount_tzs' => 5000,
            'target_offering_ids' => [$this->ids['Oil change']], 'min_purchase_tzs' => 20000]))->assertSessionHasNoErrors();

        $request = OfferRequest::sole();
        $this->assertSame('JUMAT5000', $request->discount_code);
        $this->assertNull($request->discount_percent);
        $this->assertSame(5000, $request->discount_amount_tzs);
        $this->assertSame(['original' => 50000, 'saved' => 5000, 'member_price' => 45000], DiscountCalculator::apply(50000, $request->targeting()));
        $this->assertNull(DiscountCalculator::apply(15000, $request->targeting()), 'Below the minimum purchase there is no discount.');
    }

    public function test_targets_must_be_the_partners_own_offerings_and_categories(): void
    {
        $partner = $this->partner();
        $foreign = (int) DB::table('shop_offerings')->insertGetId(['shop_id' => 999, 'kind' => 'product', 'name' => 'Not mine', 'category' => 'Other',
            'created_at' => now(), 'updated_at' => now()]);

        $this->actingAs($partner)->post('/partner/offers', $this->discount())->assertSessionHasErrors('target_offering_ids');
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['target_offering_ids' => [$foreign]]))->assertSessionHasErrors('target_offering_ids.0');
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['target_type' => 'category', 'target_offering_ids' => null, 'target_category' => 'Other']))
            ->assertSessionHasErrors('target_category');
        $this->assertSame(0, OfferRequest::count());
    }

    public function test_discounts_do_not_stack_on_the_same_offering(): void
    {
        $partner = $this->partner();
        // 10% off maintenance, then 15% off oil change on the same dates: oil change would get both.
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['target_type' => 'category', 'target_offering_ids' => null, 'target_category' => 'maintenance', 'discount_percent' => 10]))
            ->assertSessionHasNoErrors();
        $this->assertSame('Maintenance', OfferRequest::sole()->target_category);
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['target_offering_ids' => [$this->ids['Oil change']]]))
            ->assertSessionHasErrors('target_type');
        // A second business-wide discount on the same dates is refused too...
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['target_type' => 'business', 'target_offering_ids' => null, 'discount_percent' => 5,
            'excluded_offering_ids' => [$this->ids['Oil change'], $this->ids['Brake check']]]))->assertSessionHasNoErrors();
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['target_type' => 'business', 'target_offering_ids' => null, 'discount_percent' => 7]))
            ->assertSessionHasErrors('target_type');
        // ...but tyres, outside the category and not excluded from the 5%, are covered once already.
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['target_offering_ids' => [$this->ids['Car tyre']]]))
            ->assertSessionHasErrors('target_type');
        // Later dates don't overlap, so they are fine.
        $later = now('Africa/Dar_es_Salaam')->addMonths(3);
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['target_offering_ids' => [$this->ids['Oil change']],
            'starts_on' => $later->toDateString(), 'ends_on' => $later->copy()->addMonth()->toDateString()]))->assertSessionHasNoErrors();

        // Disabling a discount frees its offerings.
        $category = OfferRequest::where('target_type', 'category')->sole();
        $this->actingAs($partner)->post("/partner/offers/{$category->id}/disable")->assertSessionHas('success');
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['target_offering_ids' => [$this->ids['Oil change']], 'discount_percent' => 20]))
            ->assertSessionHasNoErrors();
    }

    public function test_an_edit_can_change_what_a_discount_covers_but_not_its_value(): void
    {
        $partner = $this->partner();
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['target_offering_ids' => [$this->ids['Oil change']]]));
        $offer = OfferRequest::sole();
        $edit = $this->discount(['target_offering_ids' => [$this->ids['Oil change'], $this->ids['Car tyre']]]);
        unset($edit['discount_type'], $edit['discount_percent']);

        $this->actingAs($partner)->put("/partner/offers/{$offer->id}", $edit + ['discount_percent' => 50])->assertSessionHasErrors('discount_percent');
        $this->actingAs($partner)->put("/partner/offers/{$offer->id}", $edit)->assertSessionHasNoErrors();
        $this->assertSame([$this->ids['Oil change'], $this->ids['Car tyre']], $offer->fresh()->target_offering_ids);
        $this->assertSame(15, $offer->fresh()->discount_percent);
        $live = DB::table('partner_offers')->where('discount_code', $offer->discount_code)->first();
        $this->assertSame([$this->ids['Oil change'], $this->ids['Car tyre']], json_decode($live->target_offering_ids, true));
    }

    public function test_applicable_branches_must_be_the_partners_own(): void
    {
        $partner = $this->partner();
        $branch = (int) DB::table('shop_locations')->insertGetId(['shop_id' => $this->shop, 'label' => 'Kariakoo', 'address' => 'Kariakoo', 'created_at' => now(), 'updated_at' => now()]);
        $otherBranch = (int) DB::table('shop_locations')->insertGetId(['shop_id' => 999, 'label' => 'Elsewhere', 'address' => 'X', 'created_at' => now(), 'updated_at' => now()]);

        $this->actingAs($partner)->post('/partner/offers', $this->discount(['target_offering_ids' => [$this->ids['Oil change']], 'location_ids' => [$otherBranch]]))
            ->assertSessionHasErrors('location_ids.0');
        $this->actingAs($partner)->post('/partner/offers', $this->discount(['target_offering_ids' => [$this->ids['Oil change']], 'location_ids' => [$branch]]))
            ->assertSessionHasNoErrors();
        $this->assertSame([$branch], OfferRequest::sole()->location_ids);
    }
}
