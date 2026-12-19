<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Reports (figures kept apart and worked out as defined) and Payment Methods (configuration only). */
class PartnerReportTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private int $shop;

    private int $north;

    private int $south;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = $this->makeUser(['role' => 'merchant']);
        $this->shop = DB::table('shops')->insertGetId(['owner_id' => $this->owner->id, 'name' => 'Juma Garage', 'business_category' => 'Automotive', 'phone' => '+255712345678',
            'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        $this->north = DB::table('shop_locations')->insertGetId(['shop_id' => $this->shop, 'label' => 'North', 'address' => 'North', 'created_at' => now(), 'updated_at' => now()]);
        $this->south = DB::table('shop_locations')->insertGetId(['shop_id' => $this->shop, 'label' => 'South', 'address' => 'South', 'created_at' => now(), 'updated_at' => now()]);
    }

    private function transaction(string $type, string $status, int $location, int $gross, int $discount, array $payments = [], int $daysAgo = 1): int
    {
        static $n = 0;
        $n++;
        $id = DB::table('partner_transactions')->insertGetId(['reference' => "ORD-TEST{$n}", 'shop_id' => $this->shop, 'shop_location_id' => $location, 'type' => $type,
            'status' => $status, 'gross_minor' => $gross * 100, 'discount_minor' => $discount * 100, 'total_minor' => ($gross - $discount) * 100,
            'created_at' => now()->subDays($daysAgo), 'updated_at' => now()]);
        if ($type === 'product_order') {
            DB::table('order_items')->insert(['partner_transaction_id' => $id, 'name' => 'Engine oil', 'unit_price_minor' => $gross * 100, 'quantity' => 1,
                'line_total_minor' => ($gross - $discount) * 100, 'created_at' => now(), 'updated_at' => now()]);
        } else {
            DB::table('service_bookings')->insert(['partner_transaction_id' => $id, 'offering_name' => 'Car wash', 'pricing_model' => 'fixed', 'created_at' => now(), 'updated_at' => now()]);
        }
        foreach ($payments as [$method, $amount, $state]) {
            DB::table('payment_records')->insert(['partner_transaction_id' => $id, 'method' => $method, 'amount_minor' => $amount * 100, 'status' => $state,
                'received_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        }

        return $id;
    }

    public function test_the_report_keeps_figures_apart_and_works_them_out_as_defined(): void
    {
        // Completed order, fully paid by mobile money, with a refund of 10,000 paid.
        $paid = $this->transaction('product_order', 'completed', $this->north, 100000, 10000, [['mobile_money', 90000, 'recorded']]);
        // Accepted order with a part payment and a voided entry: accepted is not paid.
        $this->transaction('product_order', 'accepted', $this->south, 50000, 0, [['cash', 20000, 'recorded'], ['cash', 30000, 'voided']]);
        // Cancelled order: closed without a sale, left out of every amount.
        $this->transaction('product_order', 'cancelled', $this->north, 70000, 0);
        // Completed booking, unpaid.
        $this->transaction('service_booking', 'completed', $this->north, 30000, 0);
        // Outside the period.
        $this->transaction('product_order', 'completed', $this->north, 999000, 0, [['cash', 999000, 'recorded']], daysAgo: 60);
        DB::table('return_requests')->insert(['reference' => 'RET-TEST1', 'shop_id' => $this->shop, 'partner_transaction_id' => $paid, 'kind' => 'refund', 'reason' => 'Broken seal',
            'requested_minor' => 1000000, 'status' => 'approved', 'refund_status' => 'paid', 'refund_minor' => 1000000, 'refunded_at' => now(), 'created_at' => now(), 'updated_at' => now()]);

        $report = $this->actingAs($this->owner)->getJson('/partner/reports')->assertOk()->json();

        $this->assertSame(['gross' => 180000, 'discounts' => 10000, 'value' => 170000, 'paid' => 110000, 'outstanding' => 60000, 'refunds' => 10000, 'net_received' => 100000], $report['money']);
        $this->assertSame(['placed' => 3, 'completed' => 1, 'open' => 1, 'closed' => 1, 'value' => 140000, 'completed_value' => 90000], $report['orders']);
        $this->assertSame(1, $report['bookings']['completed']);
        $this->assertSame([['method' => 'mobile_money', 'label' => 'Mobile money', 'count' => 1, 'amount' => 90000], ['method' => 'cash', 'label' => 'Cash', 'count' => 1, 'amount' => 20000]], $report['payments_by_method']);
        $this->assertSame(['requests' => 1, 'approved' => 1, 'rejected' => 0, 'open' => 0], $report['returns']);
        $this->assertSame([170000 - 50000, 50000], array_column($report['by_branch'], 'value'));

        // One branch: only its records, and no business-wide redemptions.
        $south = $this->actingAs($this->owner)->getJson("/partner/reports?location_id={$this->south}")->assertOk()->json();
        $this->assertSame(50000, $south['money']['value']);
        $this->assertNull($south['redemptions']);
        $this->assertSame([], $south['by_branch']);

        $this->actingAs($this->owner)->getJson('/partner/reports?from=2026-12-10&to=2026-12-01')->assertUnprocessable()->assertJsonValidationErrors('from');
    }

    public function test_branch_staff_see_only_their_branches_and_need_the_permission(): void
    {
        $this->transaction('product_order', 'completed', $this->north, 100000, 0);
        $this->transaction('product_order', 'completed', $this->south, 40000, 0);
        $staff = $this->staff(['reports.view', 'payment_methods.manage'], [$this->south]);

        $report = $this->actingAs($staff)->getJson('/partner/reports')->assertOk()->json();
        $this->assertSame(40000, $report['money']['value']);
        $this->assertSame([['id' => $this->south, 'label' => 'South']], $report['branches']);
        $this->actingAs($staff)->getJson("/partner/reports?location_id={$this->north}")->assertUnprocessable();

        $other = $this->staff(['orders.view'], []);
        $this->actingAs($other)->getJson('/partner/reports')->assertForbidden();
        $this->actingAs($other)->getJson('/partner/payment-methods')->assertForbidden();
    }

    public function test_payment_methods_are_configured_per_business_or_branch(): void
    {
        $list = $this->actingAs($this->owner)->postJson('/partner/payment-methods', ['method' => 'mobile_money', 'label' => 'M-Pesa till', 'account_reference' => '555123',
            'instructions' => 'Pay to Juma Garage and show the message.'])->assertCreated()->json();
        $this->assertSame(['mobile_money', 'M-Pesa till', '555123', null], [$list['methods'][0]['method'], $list['methods'][0]['label'], $list['methods'][0]['account_reference'], $list['methods'][0]['location_id']]);
        $id = $list['methods'][0]['id'];

        $this->actingAs($this->owner)->putJson("/partner/payment-methods/$id", ['method' => 'mobile_money', 'label' => 'M-Pesa till', 'location_id' => $this->north, 'version' => 1])->assertOk();
        $this->actingAs($this->owner)->putJson("/partner/payment-methods/$id", ['method' => 'mobile_money', 'label' => 'Stale', 'version' => 1])->assertUnprocessable()->assertJsonValidationErrors('version');
        $this->actingAs($this->owner)->postJson("/partner/payment-methods/$id/status", ['active' => false, 'version' => 2])->assertOk()->assertJsonPath('methods.0.active', false);
        $this->actingAs($this->owner)->postJson('/partner/payment-methods', ['method' => 'crypto', 'label' => 'Coins'])->assertUnprocessable();

        // Branch staff: their branch only, and they cannot change the business-wide methods.
        $this->actingAs($this->owner)->postJson('/partner/payment-methods', ['method' => 'cash', 'label' => 'Cash'])->assertCreated();
        $cash = DB::table('partner_payment_methods')->where('label', 'Cash')->value('id');
        $staff = $this->staff(['payment_methods.manage'], [$this->south]);
        $this->actingAs($staff)->postJson('/partner/payment-methods', ['method' => 'card', 'label' => 'Card'])->assertUnprocessable()->assertJsonValidationErrors('location_id');
        $this->actingAs($staff)->postJson('/partner/payment-methods', ['method' => 'card', 'label' => 'Card', 'location_id' => $this->north])->assertUnprocessable();
        $mine = $this->actingAs($staff)->postJson('/partner/payment-methods', ['method' => 'card', 'label' => 'Card', 'location_id' => $this->south])->assertCreated()->json('methods');
        $this->assertEqualsCanonicalizing(['Cash', 'Card'], array_column($mine, 'label'));
        $this->actingAs($staff)->putJson("/partner/payment-methods/$cash", ['method' => 'cash', 'label' => 'Cash only', 'location_id' => $this->south, 'version' => 1])->assertForbidden();

        // Configuring a method never touches payment records.
        $this->assertSame(0, DB::table('payment_records')->count());
    }

    private function staff(array $permissions, array $locations): User
    {
        $user = $this->makeUser();
        $member = DB::table('partner_team_members')->insertGetId(['shop_id' => $this->shop, 'user_id' => $user->id, 'role' => 'custom', 'permissions' => json_encode($permissions),
            'status' => 'active', 'created_at' => now(), 'updated_at' => now()]);
        foreach ($locations as $location) {
            DB::table('partner_team_member_locations')->insert(['partner_team_member_id' => $member, 'shop_location_id' => $location, 'created_at' => now(), 'updated_at' => now()]);
        }

        return User::find($user->id);
    }
}
