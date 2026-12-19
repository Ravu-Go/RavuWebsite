<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * The partner's half of the member-app order simulation. The RAVU API places a member's order into the
 * shared partner_transactions (source 'member_app', priced and discounted by the API; see the API's
 * MemberOrderSimulationTest). Here the partner finds that same order in Orders & Transactions, works it
 * through to completion, records the payment, and it counts in Revenue & Earnings, while other businesses
 * and other branches never see it.
 */
class MemberAppOrderSimulationTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $member;

    private int $shop;

    private int $mwenge;

    private int $kariakoo;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = $this->makeUser(['role' => 'merchant']);
        $this->member = $this->makeUser(['role' => 'rider', 'name' => 'Neema Said']);
        $this->shop = DB::table('shops')->insertGetId(['owner_id' => $this->owner->id, 'name' => 'Juma Garage', 'business_category' => 'Automotive', 'phone' => '+255712345678',
            'address' => 'Mwenge', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        $this->mwenge = DB::table('shop_locations')->insertGetId(['shop_id' => $this->shop, 'label' => 'Mwenge', 'address' => 'Mwenge', 'created_at' => now(), 'updated_at' => now()]);
        $this->kariakoo = DB::table('shop_locations')->insertGetId(['shop_id' => $this->shop, 'label' => 'Kariakoo', 'address' => 'Kariakoo', 'created_at' => now(), 'updated_at' => now()]);
    }

    /** Exactly what the API's MemberOrders::placeOrder writes for 2 x oil (10% off) and a filter. */
    private function appOrder(): int
    {
        $id = DB::table('partner_transactions')->insertGetId(['reference' => 'ORD-APP2M9XA', 'shop_id' => $this->shop, 'shop_location_id' => $this->mwenge, 'member_id' => $this->member->id,
            'type' => 'product_order', 'status' => 'pending', 'source' => 'member_app', 'currency' => 'TZS', 'gross_minor' => 10200000, 'discount_minor' => 900000,
            'total_minor' => 9300000, 'payment_status' => 'unpaid', 'idempotency_key' => 'app-'.str_repeat('a', 60), 'created_by' => $this->member->id,
            'updated_by' => $this->member->id, 'version' => 1, 'created_at' => now()->subHour(), 'updated_at' => now()->subHour()]);
        DB::table('product_orders')->insert(['partner_transaction_id' => $id, 'fulfilment' => 'collection', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('order_items')->insert([
            ['partner_transaction_id' => $id, 'name' => 'Engine oil', 'unit_price_minor' => 4500000, 'quantity' => 2, 'discount_minor' => 900000, 'line_total_minor' => 8100000, 'created_at' => now(), 'updated_at' => now()],
            ['partner_transaction_id' => $id, 'name' => 'Oil filter', 'unit_price_minor' => 1200000, 'quantity' => 1, 'discount_minor' => 0, 'line_total_minor' => 1200000, 'created_at' => now(), 'updated_at' => now()],
        ]);
        DB::table('partner_transaction_events')->insert(['partner_transaction_id' => $id, 'event' => 'created', 'to_status' => 'pending', 'actor_id' => $this->member->id,
            'data' => json_encode(['source' => 'member_app', 'offer_id' => 7, 'discount_minor' => 900000]), 'created_at' => now()->subHour()]);

        return $id;
    }

    public function test_the_partner_sees_and_completes_a_member_app_order_and_it_counts_once(): void
    {
        $id = $this->appOrder();

        // The partner sees the order, waiting for them, with the member's discount as the API set it.
        $list = $this->actingAs($this->owner)->getJson('/partner/transactions')->assertOk()->json();
        $this->assertSame(['ORD-APP2M9XA'], array_column($list['rows'], 'reference'));
        $this->assertSame(['member_app', 'pending', 102000, 9000, 93000], [$list['rows'][0]['source'], $list['rows'][0]['status'], $list['rows'][0]['gross'], $list['rows'][0]['discount'], $list['rows'][0]['total']]);
        $detail = $this->actingAs($this->owner)->getJson("/partner/transactions/$id")->assertOk()->json();
        $this->assertSame([81000, 12000], array_column($detail['items'], 'line_total'));
        $this->assertSame('Neema S.', $detail['member']['name']);

        // The partner works it through to completion, one version at a time, and records the payment.
        foreach (['accepted', 'preparing', 'ready_for_collection', 'completed'] as $n => $status) {
            $this->actingAs($this->owner)->postJson("/partner/transactions/$id/status", ['status' => $status, 'version' => $n + 1])->assertOk()->assertJsonPath('status', $status);
        }
        // A stale version cannot move it again.
        $this->actingAs($this->owner)->postJson("/partner/transactions/$id/status", ['status' => 'cancelled', 'version' => 1])->assertUnprocessable();
        $this->actingAs($this->owner)->postJson("/partner/transactions/$id/payments", ['method' => 'mobile_money', 'amount' => 93000])->assertOk()->assertJsonPath('payment_status', 'paid');

        // The money the API worked out is never changed by working the order.
        $row = DB::table('partner_transactions')->where('id', $id)->first();
        $this->assertSame([10200000, 900000, 9300000, 'member_app', $this->member->id], [(int) $row->gross_minor, (int) $row->discount_minor, (int) $row->total_minor, $row->source, (int) $row->member_id]);
        $this->assertSame(['pending', 'accepted', 'preparing', 'ready_for_collection', 'completed'],
            DB::table('partner_transaction_events')->where('partner_transaction_id', $id)->orderBy('id')->whereNotNull('to_status')->pluck('to_status')->all());

        // It counts once in Revenue & Earnings: one customer, the member's actual saving, the paid total.
        $today = now('Africa/Dar_es_Salaam')->toDateString();
        $revenue = $this->actingAs($this->owner)->getJson("/partner/revenue?from=$today&to=$today")->assertOk()->json('summary');
        $this->assertSame([93000, 1, 9000, 1], [$revenue['sales'], $revenue['customers'], $revenue['savings'], $revenue['transactions']]);
    }

    public function test_no_other_business_or_branch_sees_a_member_app_order(): void
    {
        $id = $this->appOrder();

        $otherOwner = $this->makeUser(['role' => 'merchant']);
        DB::table('shops')->insert(['owner_id' => $otherOwner->id, 'name' => 'Other Garage', 'business_category' => 'Automotive', 'phone' => '+255712345679',
            'address' => 'Sinza', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        $this->assertSame([], $this->actingAs($otherOwner)->getJson('/partner/transactions')->assertOk()->json('rows'));
        $this->actingAs($otherOwner)->getJson("/partner/transactions/$id")->assertNotFound();
        $this->actingAs($otherOwner)->postJson("/partner/transactions/$id/status", ['status' => 'accepted', 'version' => 1])->assertNotFound();

        // Staff of the Kariakoo branch do not see a Mwenge order.
        $user = $this->makeUser();
        $member = DB::table('partner_team_members')->insertGetId(['shop_id' => $this->shop, 'user_id' => $user->id, 'role' => 'custom',
            'permissions' => json_encode(['orders.view', 'orders.accept']), 'status' => 'active', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('partner_team_member_locations')->insert(['partner_team_member_id' => $member, 'shop_location_id' => $this->kariakoo, 'created_at' => now(), 'updated_at' => now()]);
        $staff = User::find($user->id);
        $this->assertSame([], $this->actingAs($staff)->getJson('/partner/transactions')->assertOk()->json('rows'));
        $this->actingAs($staff)->postJson("/partner/transactions/$id/status", ['status' => 'accepted', 'version' => 1])->assertNotFound();
        $this->assertSame('pending', DB::table('partner_transactions')->where('id', $id)->value('status'));
    }

    public function test_the_partner_can_filter_by_channel_and_find_a_sale_in_revenue(): void
    {
        $id = $this->appOrder();
        DB::table('partner_transactions')->insert(['reference' => 'ORD-DESK0001', 'shop_id' => $this->shop, 'shop_location_id' => $this->mwenge, 'type' => 'product_order',
            'status' => 'pending', 'source' => 'partner', 'currency' => 'TZS', 'gross_minor' => 500000, 'discount_minor' => 0, 'total_minor' => 500000, 'payment_status' => 'unpaid',
            'version' => 1, 'created_at' => now(), 'updated_at' => now()]);

        $this->assertSame(['ORD-APP2M9XA'], array_column($this->actingAs($this->owner)->getJson('/partner/transactions?source=member_app')->assertOk()->json('rows'), 'reference'));
        $this->assertSame(['ORD-DESK0001'], array_column($this->actingAs($this->owner)->getJson('/partner/transactions?source=partner')->assertOk()->json('rows'), 'reference'));
        $this->actingAs($this->owner)->getJson('/partner/transactions?source=website')->assertUnprocessable();

        DB::table('partner_transactions')->where('id', $id)->update(['status' => 'completed']);
        DB::table('partner_transaction_events')->insert(['partner_transaction_id' => $id, 'event' => 'status_changed', 'from_status' => 'ready_for_collection', 'to_status' => 'completed', 'created_at' => now()]);
        $today = now('Africa/Dar_es_Salaam')->toDateString();
        $this->assertSame(['ORD-APP2M9XA'], array_column($this->actingAs($this->owner)->getJson("/partner/revenue/transactions?from=$today&to=$today&q=app2m")->assertOk()->json('rows'), 'reference'));
        $this->assertSame([], $this->actingAs($this->owner)->getJson("/partner/revenue/transactions?from=$today&to=$today&q=ORD-NOPE")->assertOk()->json('rows'));
    }

    public function test_super_admin_sees_every_partner_order_with_its_channel(): void
    {
        $this->appOrder();
        $admin = $this->makeUser(['role' => 'super_admin']);

        $data = $this->actingAs($admin)->getJson('/super-admin/orders?source=member_app')->assertOk()->json();
        $this->assertSame(['ORD-APP2M9XA'], array_column($data['rows'], 'reference'));
        $row = $data['rows'][0];
        $this->assertSame(['Juma Garage', 'Mwenge', 'member_app', 'Pending', 102000, 9000, 93000], [$row['business'], $row['branch'], $row['source'], $row['status_label'], $row['gross'], $row['discount'], $row['total']]);
        $this->assertSame(['member_app' => 1, 'partner' => 0], $data['counts']);
        $this->assertSame(['ORD-APP2M9XA'], array_column($this->actingAs($admin)->getJson('/super-admin/orders?q=juma')->json('rows'), 'reference'));
        $this->assertSame([], $this->actingAs($admin)->getJson('/super-admin/orders?source=partner')->json('rows'));

        // Partners and members cannot read it.
        $this->actingAs($this->owner)->getJson('/super-admin/orders')->assertForbidden();
        $this->assertContains($this->actingAs($this->member)->getJson('/super-admin/orders')->status(), [401, 403]);
    }
}
