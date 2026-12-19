<?php

namespace Tests\Feature;

use App\Models\Offering;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PartnerOfferingTest extends TestCase
{
    use RefreshDatabase;

    private function partner(?string $status = 'pending'): User
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        if ($status !== null) {
            DB::table('shops')->insert(['owner_id' => $partner->id, 'name' => 'Juma Garage', 'business_category' => 'Automotive', 'phone' => '+255712345678',
                'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => $status, 'created_at' => now(), 'updated_at' => now()]);
        }

        return $partner;
    }

    private function shopId(User $partner): int
    {
        return (int) DB::table('shops')->where('owner_id', $partner->id)->value('id');
    }

    private function service(array $extra = []): array
    {
        return array_replace(['kind' => 'service', 'name' => 'Oil change', 'category' => 'Maintenance', 'description' => 'Engine oil and filter',
            'pricing_model' => 'fixed', 'price_tzs' => 50000, 'availability' => 'available'], $extra);
    }

    public function test_a_registered_business_adds_products_and_services_before_approval(): void
    {
        Storage::fake(config('partner.documents_disk'));
        $partner = $this->partner('pending');

        $this->actingAs($partner)->post('/partner/offerings', $this->service())->assertSessionHasNoErrors();
        $this->actingAs($partner)->post('/partner/offerings', ['kind' => 'product', 'name' => 'Car tyre 175/65', 'category' => 'Tyres',
            'price_tzs' => '', 'availability' => 'limited', 'image' => UploadedFile::fake()->image('tyre.jpg')])->assertSessionHasNoErrors();

        $this->assertSame(2, Offering::count());
        $tyre = Offering::where('kind', 'product')->sole();
        $this->assertSame($this->shopId($partner), (int) $tyre->shop_id);
        $this->assertSame('fixed', $tyre->pricing_model);
        $this->assertNull($tyre->price_tzs);
        $this->assertSame('pending', $tyre->review_status);
        Storage::disk(config('partner.documents_disk'))->assertExists($tyre->image_path);
        $this->actingAs($partner)->get("/partner/offerings/{$tyre->id}/image")->assertOk();

        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('can_manage_offerings', true)
            ->has('offerings', 2)
            ->where('offerings.0.review_status', 'pending'));
    }

    public function test_the_category_list_comes_from_the_app_product_categories(): void
    {
        $partner = $this->partner('pending');
        $this->actingAs($partner)->post('/partner/offerings', $this->service(['category' => 'Engine care']))->assertSessionHasNoErrors();

        // Before the app has a product catalogue, the list holds only the partner's own categories.
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('offering_categories', ['Engine care']));

        Schema::create('product_categories', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 80)->unique();
            $table->json('name');
            $table->boolean('active')->default(true);
            $table->timestamps();
        });
        DB::table('product_categories')->insert([
            ['slug' => 'tyres', 'name' => json_encode(['en' => 'Tyres', 'sw' => 'Matairi']), 'active' => true],
            ['slug' => 'batteries', 'name' => json_encode(['en' => 'Batteries']), 'active' => true],
            ['slug' => 'old-stock', 'name' => json_encode(['en' => 'Old stock']), 'active' => false],
            ['slug' => 'engine', 'name' => json_encode(['en' => 'engine care']), 'active' => true],
        ]);

        // Active catalogue categories in slug order, then the partner's own that aren't already listed.
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('offering_categories', ['Batteries', 'engine care', 'Tyres']));
    }

    public function test_a_partner_without_a_registered_business_cannot_add_offerings(): void
    {
        $partner = $this->partner(null);
        $this->actingAs($partner)->post('/partner/offerings', $this->service())->assertSessionHasErrors('business');
        $this->assertSame(0, Offering::count());
    }

    public function test_service_prices_follow_the_pricing_model(): void
    {
        $partner = $this->partner();
        $this->actingAs($partner)->post('/partner/offerings', $this->service(['pricing_model' => 'range', 'price_tzs' => 20000, 'price_max_tzs' => 10000]))
            ->assertSessionHasErrors('price_max_tzs');
        $this->actingAs($partner)->post('/partner/offerings', $this->service(['pricing_model' => 'starting_from', 'price_tzs' => '']))
            ->assertSessionHasErrors('price_tzs');
        $this->actingAs($partner)->post('/partner/offerings', $this->service(['pricing_model' => 'quote', 'price_tzs' => 5000]))
            ->assertSessionHasErrors('price_tzs');
        $this->actingAs($partner)->post('/partner/offerings', $this->service(['kind' => 'product', 'pricing_model' => 'free']))
            ->assertSessionHasErrors('pricing_model');

        $this->actingAs($partner)->post('/partner/offerings', $this->service(['pricing_model' => 'range', 'price_tzs' => 20000, 'price_max_tzs' => 60000]))
            ->assertSessionHasNoErrors();
        $this->actingAs($partner)->post('/partner/offerings', $this->service(['name' => 'Diagnosis', 'pricing_model' => 'quote', 'price_tzs' => '']))
            ->assertSessionHasNoErrors();
        $this->assertSame('TZS 20,000 – TZS 60,000', Offering::where('pricing_model', 'range')->sole()->priceLabel());
        $this->assertNull(Offering::where('pricing_model', 'quote')->sole()->price_tzs);
    }

    public function test_editing_what_members_see_sends_an_approved_offering_back_for_review(): void
    {
        $partner = $this->partner('approved');
        $this->actingAs($partner)->post('/partner/offerings', $this->service());
        $offering = Offering::sole();
        DB::table('shop_offerings')->where('id', $offering->id)->update(['review_status' => 'approved', 'reviewed_by' => $partner->id, 'reviewed_at' => now()]);

        // Availability alone keeps the approval.
        $this->actingAs($partner)->post("/partner/offerings/{$offering->id}", $this->service(['availability' => 'unavailable', 'version' => 1]))->assertSessionHasNoErrors();
        $this->assertSame('approved', $offering->fresh()->review_status);
        $this->assertSame(2, $offering->fresh()->version);

        $this->actingAs($partner)->post("/partner/offerings/{$offering->id}", $this->service(['price_tzs' => 55000, 'version' => 1]))
            ->assertSessionHasErrors('offering');
        $this->actingAs($partner)->post("/partner/offerings/{$offering->id}", $this->service(['price_tzs' => 55000, 'version' => 2]))->assertSessionHasNoErrors();
        $fresh = $offering->fresh();
        $this->assertSame('pending', $fresh->review_status);
        $this->assertNull($fresh->reviewed_by);
        $this->assertSame(55000, $fresh->price_tzs);
    }

    public function test_offerings_are_archived_and_restored_never_deleted(): void
    {
        $partner = $this->partner();
        $this->actingAs($partner)->post('/partner/offerings', $this->service());
        $offering = Offering::sole();

        $this->actingAs($partner)->post("/partner/offerings/{$offering->id}/archive")->assertSessionHasNoErrors();
        $this->assertSame('archived', $offering->fresh()->status);
        $this->actingAs($partner)->post("/partner/offerings/{$offering->id}", $this->service(['version' => 2]))->assertSessionHasErrors('offering');
        $this->actingAs($partner)->post("/partner/offerings/{$offering->id}/restore")->assertSessionHasNoErrors();
        $this->assertSame('active', $offering->fresh()->status);
    }

    public function test_partners_cannot_see_or_change_another_business_offerings(): void
    {
        $owner = $this->partner();
        $this->actingAs($owner)->post('/partner/offerings', $this->service());
        $offering = Offering::sole();
        $other = $this->partner();

        $this->actingAs($other)->post("/partner/offerings/{$offering->id}", $this->service(['name' => 'Taken', 'version' => 1]))->assertNotFound();
        $this->actingAs($other)->post("/partner/offerings/{$offering->id}/archive")->assertNotFound();
        $this->actingAs($other)->get("/partner/offerings/{$offering->id}/image")->assertNotFound();
        $this->assertSame('Oil change', $offering->fresh()->name);
        $this->assertSame('active', $offering->fresh()->status);
    }

    public function test_review_fields_cannot_be_set_by_the_partner(): void
    {
        $partner = $this->partner();
        $this->actingAs($partner)->post('/partner/offerings', $this->service(['review_status' => 'approved', 'shop_id' => 999, 'reviewed_by' => 1]));
        $offering = Offering::sole();
        $this->assertSame('pending', $offering->review_status);
        $this->assertSame($this->shopId($partner), (int) $offering->shop_id);
    }
}
