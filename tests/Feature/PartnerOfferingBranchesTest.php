<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Where an offering is sold: branches ticked in the offering form, with stock or booking capacity per branch. */
class PartnerOfferingBranchesTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private int $mwenge;

    private int $kariakoo;

    private int $other;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = $this->makeUser(['role' => 'merchant']);
        $shop = DB::table('shops')->insertGetId(['owner_id' => $this->owner->id, 'name' => 'Juma Garage', 'business_category' => 'Automotive', 'phone' => '+255712345678',
            'address' => 'Mwenge', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        $this->mwenge = DB::table('shop_locations')->insertGetId(['shop_id' => $shop, 'label' => 'Mwenge', 'address' => 'Mwenge', 'created_at' => now(), 'updated_at' => now()]);
        $this->kariakoo = DB::table('shop_locations')->insertGetId(['shop_id' => $shop, 'label' => 'Kariakoo', 'address' => 'Kariakoo', 'created_at' => now(), 'updated_at' => now()]);
        $otherShop = DB::table('shops')->insertGetId(['owner_id' => $this->makeUser(['role' => 'merchant'])->id, 'name' => 'Other', 'business_category' => 'Automotive', 'phone' => '+255712345679',
            'address' => 'Sinza', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        $this->other = DB::table('shop_locations')->insertGetId(['shop_id' => $otherShop, 'label' => 'Sinza', 'address' => 'Sinza', 'created_at' => now(), 'updated_at' => now()]);
    }

    private function tyre(array $branches): array
    {
        return ['kind' => 'product', 'name' => 'Tyre', 'category' => 'Tyres', 'price_tzs' => 120000, 'availability' => 'available', 'branches' => $branches];
    }

    private function rows(): array
    {
        return DB::table('shop_offering_locations')->orderBy('shop_location_id')->get(['shop_location_id', 'available', 'stock_quantity'])
            ->map(fn ($r) => [(int) $r->shop_location_id, (bool) $r->available, $r->stock_quantity === null ? null : (int) $r->stock_quantity])->all();
    }

    public function test_a_product_is_sold_at_the_ticked_branches_with_stock_counted_there(): void
    {
        $this->actingAs($this->owner)->post('/partner/offerings', $this->tyre([
            ['location_id' => $this->mwenge, 'available' => '1', 'stock_quantity' => '4'],
            ['location_id' => $this->kariakoo, 'available' => '0', 'stock_quantity' => '9'],
        ]))->assertSessionHasNoErrors();

        $this->assertSame([[$this->mwenge, true, 4], [$this->kariakoo, false, null]], $this->rows());

        $id = (int) DB::table('shop_offerings')->value('id');
        $this->actingAs($this->owner)->get('/partner-dashboard')->assertInertia(fn ($page) => $page
            ->where('offering_branches.1.label', 'Kariakoo')
            ->where('offerings.0.branches.0.stock_quantity', 4)
            ->where('offerings.0.branches.1.available', false));

        // Changing only where it is sold keeps an approved offering approved.
        DB::table('shop_offerings')->where('id', $id)->update(['review_status' => 'approved']);
        $this->actingAs($this->owner)->post("/partner/offerings/$id", [...$this->tyre([
            ['location_id' => $this->mwenge, 'available' => '1', 'stock_quantity' => '3'],
            ['location_id' => $this->kariakoo, 'available' => '1', 'stock_quantity' => ''],
        ]), 'version' => 1])->assertSessionHasNoErrors();
        $this->assertSame([[$this->mwenge, true, 3], [$this->kariakoo, true, null]], $this->rows());
        $this->assertSame('approved', DB::table('shop_offerings')->where('id', $id)->value('review_status'));
        $this->assertSame(2, (int) DB::table('shop_offerings')->where('id', $id)->value('version'));

        // Every branch, nothing counted per branch: back to "all branches".
        $this->actingAs($this->owner)->post("/partner/offerings/$id", [...$this->tyre([
            ['location_id' => $this->mwenge, 'available' => '1', 'stock_quantity' => ''],
            ['location_id' => $this->kariakoo, 'available' => '1', 'stock_quantity' => ''],
        ]), 'version' => 2])->assertSessionHasNoErrors();
        $this->assertSame([], $this->rows());
    }

    public function test_bad_branch_settings_are_refused(): void
    {
        $this->actingAs($this->owner)->post('/partner/offerings', $this->tyre([['location_id' => $this->other, 'available' => '1']]))
            ->assertSessionHasErrors('branches.0.location_id');
        $this->actingAs($this->owner)->post('/partner/offerings', $this->tyre([['location_id' => $this->mwenge, 'available' => '1', 'stock_quantity' => '-2']]))
            ->assertSessionHasErrors('branches.0.stock_quantity');
        $this->actingAs($this->owner)->post('/partner/offerings', $this->tyre([
            ['location_id' => $this->mwenge, 'available' => '0'], ['location_id' => $this->kariakoo, 'available' => '0'],
        ]))->assertSessionHasErrors('branches');
        $this->assertSame(0, DB::table('shop_offerings')->count());
    }

    public function test_a_service_keeps_its_booking_capacity_per_branch(): void
    {
        $this->actingAs($this->owner)->post('/partner/offerings', ['kind' => 'service', 'name' => 'Wheel alignment', 'category' => 'Servicing', 'pricing_model' => 'fixed',
            'price_tzs' => 30000, 'availability' => 'available', 'branches' => [
                ['location_id' => $this->mwenge, 'available' => '1', 'capacity' => '3', 'stock_quantity' => '5'],
                ['location_id' => $this->kariakoo, 'available' => '1', 'capacity' => ''],
            ]])->assertSessionHasNoErrors();

        $this->assertSame([3, null], DB::table('shop_offering_locations')->orderBy('shop_location_id')->pluck('capacity')->map(fn ($c) => $c === null ? null : (int) $c)->all());
        $this->assertSame([null, null], DB::table('shop_offering_locations')->orderBy('shop_location_id')->pluck('stock_quantity')->all());
    }
}
