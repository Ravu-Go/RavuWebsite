<?php

namespace Tests\Feature;

use App\Models\Offering;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class MemberDirectoryTest extends TestCase
{
    use RefreshDatabase;

    private function partner(string $name, string $status): array
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        $shop = (int) DB::table('shops')->insertGetId(['owner_id' => $partner->id, 'name' => $name, 'business_category' => 'Automotive',
            'phone' => '+255712345678', 'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => $status, 'created_at' => now(), 'updated_at' => now()]);

        return [$partner, $shop];
    }

    private function offering(User $partner, array $data, string $review = 'approved'): Offering
    {
        $this->actingAs($partner)->post('/partner/offerings', array_replace(['kind' => 'service', 'category' => 'Maintenance',
            'pricing_model' => 'fixed', 'availability' => 'available'], $data))->assertSessionHasNoErrors();
        $offering = Offering::where('name', $data['name'])->sole();
        if ($review !== 'pending') {
            DB::table('shop_offerings')->where('id', $offering->id)->update(['review_status' => $review, 'reviewed_by' => $partner->id, 'reviewed_at' => now()]);
        }

        return $offering->fresh();
    }

    private function discount(User $partner, array $extra = []): void
    {
        $this->actingAs($partner)->post('/partner/offers', array_replace([
            'title_en' => 'Member discount', 'title_sw' => 'Punguzo la wanachama',
            'terms_en' => 'Show your RAVU member pass.', 'terms_sw' => 'Onyesha pasi yako ya RAVU.',
            'discount_type' => 'percent', 'discount_percent' => 15, 'audience' => 'all', 'eligible_plans' => [],
            'starts_on' => now('Africa/Dar_es_Salaam')->toDateString(), 'ends_on' => now('Africa/Dar_es_Salaam')->addMonth()->toDateString(),
            'target_type' => 'category', 'target_category' => 'Maintenance',
        ], $extra))->assertSessionHasNoErrors();
    }

    public function test_members_see_only_approved_offerings_of_approved_partners_with_a_live_discount(): void
    {
        Storage::fake(config('partner.documents_disk'));
        [$juma, $shop] = $this->partner('Juma Garage', 'approved');
        $oil = $this->offering($juma, ['name' => 'Oil change', 'price_tzs' => 50000, 'image' => UploadedFile::fake()->image('oil.jpg')]);
        $this->offering($juma, ['name' => 'Brake check', 'pricing_model' => 'quote']);
        $pending = $this->offering($juma, ['name' => 'Car wash', 'price_tzs' => 10000, 'image' => UploadedFile::fake()->image('wash.jpg')], 'pending');
        $archived = $this->offering($juma, ['name' => 'Wheel alignment', 'price_tzs' => 30000]);
        $this->actingAs($juma)->post("/partner/offerings/{$archived->id}/archive")->assertSessionHasNoErrors();
        $this->discount($juma);

        // A business RAVU has not approved never shows, even with a published offer.
        [, $otherShop] = $this->partner('Not Yet Garage', 'pending');
        $partnerId = DB::table('partners')->insertGetId(['shop_id' => $otherShop, 'name' => 'Not Yet Garage', 'status' => 'published', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('partner_offers')->insert(['partner_id' => $partnerId, 'title' => '{"en":"x","sw":"x"}', 'terms' => '{"en":"x","sw":"x"}',
            'discount_percent' => 50, 'discount_code' => 'NOTYET50', 'starts_at' => now()->subDay(), 'ends_at' => now()->addDay(), 'status' => 'published',
            'created_at' => now(), 'updated_at' => now()]);

        $this->app['auth']->forgetGuards();
        $this->get('/benefits')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('directory.available', true)
            ->has('directory.businesses', 1)
            ->where('directory.businesses.0.name', 'Juma Garage')
            ->where('directory.businesses.0.logo_url', null)
            ->where('directory.businesses.0.discounts.0.label', '15% off')
            ->where('directory.businesses.0.discounts.0.applies_to', 'Maintenance')
            ->missing('directory.businesses.0.discounts.0.terms')
            ->has('directory.businesses.0.offerings', 2)
            ->where('directory.businesses.0.offerings.0.name', 'Brake check')
            ->where('directory.businesses.0.offerings.0.discount', '15% off')
            ->where('directory.businesses.0.offerings.0.member_price', null)
            ->where('directory.businesses.0.offerings.1.name', 'Oil change')
            ->where('directory.businesses.0.offerings.1.member_price.member_price', 42500)
            ->where('directory.businesses.0.offerings.1.member_price.saved', 7500));

        $this->get("/benefits/offerings/{$oil->id}/image")->assertOk();
        $this->get("/benefits/offerings/{$pending->id}/image")->assertNotFound();
    }

    public function test_paused_and_ended_discounts_leave_the_directory(): void
    {
        [$juma] = $this->partner('Juma Garage', 'approved');
        $this->offering($juma, ['name' => 'Oil change', 'price_tzs' => 50000]);
        $this->discount($juma);
        $this->get('/benefits')->assertInertia(fn (Assert $page) => $page->has('directory.businesses', 1));

        DB::table('partner_offers')->update(['status' => 'paused']);
        $this->get('/benefits')->assertInertia(fn (Assert $page) => $page->has('directory.businesses', 0));

        DB::table('partner_offers')->update(['status' => 'published', 'ends_at' => now()->subMinute()]);
        $this->get('/benefits')->assertInertia(fn (Assert $page) => $page->has('directory.businesses', 0));
    }
}
