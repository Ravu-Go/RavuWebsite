<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Customers: built from what members bought and booked, with short names only and branch scope. */
class PartnerCustomerTest extends TestCase
{
    use RefreshDatabase;

    private function partner(): User
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        DB::table('shops')->insert(['owner_id' => $partner->id, 'name' => 'Juma Garage', 'business_category' => 'Automotive', 'phone' => '+255712345678',
            'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);

        return $partner;
    }

    private function order(User $partner, User $member, string $key, ?int $location = null, int $paid = 0): array
    {
        $shop = (int) DB::table('shops')->where('owner_id', $partner->id)->value('id');
        $offering = DB::table('shop_offerings')->insertGetId(['shop_id' => $shop, 'kind' => 'product', 'name' => 'Engine oil', 'category' => 'Lubricants',
            'pricing_model' => 'fixed', 'price_tzs' => 85000, 'status' => 'active', 'review_status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        $order = $this->actingAs($partner)->postJson('/partner/transactions/orders', ['idempotency_key' => $key, 'fulfilment' => 'collection', 'location_id' => $location,
            'member_code' => 'RAVU-'.$member->id, 'items' => [['offering_id' => $offering, 'quantity' => 1]]])->assertCreated()->json();
        if ($paid) {
            $this->actingAs($partner)->postJson("/partner/transactions/{$order['id']}/payments", ['method' => 'cash', 'amount' => $paid])->assertOk();
        }

        return $order;
    }

    public function test_customers_come_from_their_orders_with_spend_and_visits(): void
    {
        $partner = $this->partner();
        $asha = $this->makeUser(['name' => 'Asha Juma Mrisho', 'email' => 'asha@example.test']);
        $baraka = $this->makeUser(['name' => 'Baraka Said']);
        $this->order($partner, $asha, 'a1', null, 85000);
        $this->order($partner, $asha, 'a2', null, 40000);
        $cancelled = $this->order($partner, $baraka, 'b1');
        $this->actingAs($partner)->postJson("/partner/transactions/{$cancelled['id']}/status", ['status' => 'cancelled', 'reason' => 'Out of stock', 'version' => 1])->assertOk();

        $list = $this->actingAs($partner)->getJson('/partner/customers')->assertOk()->json();
        $this->assertSame(1, $list['total']);
        $row = $list['rows'][0];
        $this->assertSame(['Asha M.', 2, 125000], [$row['name'], $row['visits'], $row['spent']]);
        $this->assertArrayNotHasKey('email', $row);
        $this->assertSame(1, $list['summary']['returning']);

        $this->assertSame(1, $this->actingAs($partner)->getJson('/partner/customers?segment=returning')->json('total'));
        $this->assertSame(0, $this->actingAs($partner)->getJson('/partner/customers?segment=lapsed')->json('total'));
        $detail = $this->actingAs($partner)->getJson('/partner/customers/'.$row['ref'])->assertOk()->json();
        $this->assertCount(2, $detail['history']);
        $this->actingAs($partner)->getJson('/partner/customers/RAVU-'.$baraka->id)->assertNotFound();
    }

    public function test_customers_stay_inside_the_business_and_need_permission(): void
    {
        $owner = $this->partner();
        $shop = (int) DB::table('shops')->where('owner_id', $owner->id)->value('id');
        $member = $this->makeUser(['name' => 'Neema Kimaro']);
        $order = $this->order($owner, $member, 'n1');

        $other = $this->partner();
        $this->assertSame(0, $this->actingAs($other)->getJson('/partner/customers')->json('total'));
        $this->actingAs($other)->getJson('/partner/customers/RAVU-'.$member->id)->assertNotFound();

        $cashier = $this->makeUser(['role' => 'merchant']);
        DB::table('partner_team_members')->insert(['shop_id' => $shop, 'user_id' => $cashier->id, 'role' => 'cashier',
            'permissions' => json_encode(['orders.view']), 'status' => 'active', 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($cashier)->getJson('/partner/customers')->assertForbidden();
    }
}
