<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Stock held by orders: taken when an order is recorded or placed in the app, given back once on rejection or cancellation. */
class PartnerStockTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private int $shop;

    private int $mwenge;

    private int $kariakoo;

    private int $tyre;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = $this->makeUser(['role' => 'merchant']);
        $this->shop = DB::table('shops')->insertGetId(['owner_id' => $this->owner->id, 'name' => 'Juma Garage', 'business_category' => 'Automotive', 'phone' => '+255712345678',
            'address' => 'Mwenge', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        $this->mwenge = DB::table('shop_locations')->insertGetId(['shop_id' => $this->shop, 'label' => 'Mwenge', 'address' => 'Mwenge', 'created_at' => now(), 'updated_at' => now()]);
        $this->kariakoo = DB::table('shop_locations')->insertGetId(['shop_id' => $this->shop, 'label' => 'Kariakoo', 'address' => 'Kariakoo', 'created_at' => now(), 'updated_at' => now()]);
        $this->tyre = DB::table('shop_offerings')->insertGetId(['shop_id' => $this->shop, 'kind' => 'product', 'name' => 'Tyre', 'category' => 'Tyres', 'pricing_model' => 'fixed',
            'price_tzs' => 120000, 'status' => 'active', 'review_status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('shop_offering_locations')->insert([
            ['shop_offering_id' => $this->tyre, 'shop_location_id' => $this->mwenge, 'available' => true, 'stock_quantity' => 2, 'created_at' => now(), 'updated_at' => now()],
            ['shop_offering_id' => $this->tyre, 'shop_location_id' => $this->kariakoo, 'available' => false, 'stock_quantity' => null, 'created_at' => now(), 'updated_at' => now()],
        ]);
    }

    private function record(int $quantity, ?int $location = null)
    {
        return $this->actingAs($this->owner)->postJson('/partner/transactions/orders', ['idempotency_key' => (string) Str::uuid(), 'fulfilment' => 'collection',
            'location_id' => $location ?? $this->mwenge, 'items' => [['offering_id' => $this->tyre, 'quantity' => $quantity]]]);
    }

    private function stock(): int
    {
        return (int) DB::table('shop_offering_locations')->where('shop_offering_id', $this->tyre)->where('shop_location_id', $this->mwenge)->value('stock_quantity');
    }

    public function test_a_recorded_order_takes_branch_stock_and_cannot_take_more_than_is_left(): void
    {
        $this->record(2)->assertSuccessful();
        $this->assertSame(0, $this->stock());
        $this->record(1)->assertUnprocessable()->assertJsonValidationErrors(['items.0.quantity' => 'Tyre is out of stock at this branch.']);
        $this->assertSame(1, DB::table('partner_transactions')->count());

        // A branch that does not offer the item refuses it.
        $this->record(1, $this->kariakoo)->assertUnprocessable()->assertJsonValidationErrors(['items.0.offering_id' => 'Tyre is not offered at this branch.']);
    }

    public function test_rejecting_or_cancelling_gives_the_stock_back_once(): void
    {
        $first = $this->record(1)->json('id');
        $second = $this->record(1)->json('id');
        $this->assertSame(0, $this->stock());

        $this->actingAs($this->owner)->postJson("/partner/transactions/$first/status", ['status' => 'rejected', 'reason' => 'Wrong size', 'version' => 1])->assertOk();
        $this->assertSame(1, $this->stock());
        $this->actingAs($this->owner)->postJson("/partner/transactions/$second/status", ['status' => 'accepted', 'version' => 1])->assertOk();
        $this->assertSame(1, $this->stock());
        $this->actingAs($this->owner)->postJson("/partner/transactions/$second/status", ['status' => 'cancelled', 'reason' => 'Member changed mind', 'version' => 2])->assertOk();
        $this->assertSame(2, $this->stock());
        $this->assertSame(0, DB::table('stock_reservations')->whereNull('released_at')->count());
    }

    public function test_a_member_app_order_held_by_the_api_is_given_back_when_rejected(): void
    {
        // What the RAVU API writes when a member orders the last tyre in the app.
        DB::table('shop_offering_locations')->where('shop_offering_id', $this->tyre)->where('shop_location_id', $this->mwenge)->update(['stock_quantity' => 0]);
        $id = DB::table('partner_transactions')->insertGetId(['reference' => 'ORD-APPTYRE1', 'shop_id' => $this->shop, 'shop_location_id' => $this->mwenge,
            'member_id' => $this->makeUser(['role' => 'rider'])->id, 'type' => 'product_order', 'status' => 'pending', 'source' => 'member_app', 'currency' => 'TZS',
            'gross_minor' => 24000000, 'discount_minor' => 0, 'total_minor' => 24000000, 'payment_status' => 'unpaid', 'version' => 1, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('stock_reservations')->insert(['partner_transaction_id' => $id, 'shop_offering_id' => $this->tyre,
            'shop_offering_location_id' => DB::table('shop_offering_locations')->where('shop_location_id', $this->mwenge)->value('id'), 'quantity' => 2, 'created_at' => now(), 'updated_at' => now()]);

        $this->actingAs($this->owner)->postJson("/partner/transactions/$id/status", ['status' => 'rejected', 'reason' => 'Out of this size', 'version' => 1])->assertOk();
        $this->assertSame(2, $this->stock());
    }
}
