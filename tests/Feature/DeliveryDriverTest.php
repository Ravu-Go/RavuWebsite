<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** A partner asks for a RAVU driver, hands over against a code and confirms the cash the driver brings. */
class DeliveryDriverTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $client;

    private User $driver;

    private int $shop;

    private int $order;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = $this->makeUser(['role' => 'merchant']);
        $this->client = $this->makeUser(['name' => 'Neema Said', 'phone' => '+255700000001']);
        $this->driver = $this->makeUser(['name' => 'Juma Ally', 'phone' => '+255700000002', 'role' => 'driver']);
        DB::table('driver_profiles')->insert(['user_id' => $this->driver->id, 'vehicle_type' => 'motorcycle', 'vehicle_plate' => 'MC123ABC', 'created_at' => now(), 'updated_at' => now()]);
        $this->shop = DB::table('shops')->insertGetId(['owner_id' => $this->owner->id, 'name' => 'Mama Lishe', 'business_category' => 'Restaurants', 'phone' => '+255712345678',
            'address' => 'Mwenge', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        $branch = DB::table('shop_locations')->insertGetId(['shop_id' => $this->shop, 'label' => 'Mwenge', 'address' => 'Mwenge Road 4', 'is_primary' => true, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('system_settings')->insert(['key' => 'website.partner.profile.'.$this->shop, 'value' => json_encode(['business_id' => $this->shop, 'latitude' => -6.77, 'longitude' => 39.24]),
            'created_at' => now(), 'updated_at' => now()]);
        $this->order = DB::table('partner_transactions')->insertGetId(['reference' => 'ORD-TEST0001', 'shop_id' => $this->shop, 'shop_location_id' => $branch, 'member_id' => $this->client->id,
            'type' => 'product_order', 'status' => 'accepted', 'gross_minor' => 1500000, 'total_minor' => 1500000, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('product_orders')->insert(['partner_transaction_id' => $this->order, 'fulfilment' => 'delivery', 'delivery_address' => 'Mikocheni B', 'delivery_latitude' => -6.76, 'delivery_longitude' => 39.25,
            'delivery_fee_minor' => 300000, 'delivery_vehicle_type' => 'motorcycle', 'delivery_distance_meters' => 2400, 'delivery_duration_seconds' => 480, 'created_at' => now(), 'updated_at' => now()]);
    }

    private function act(string $path, array $data = [], ?User $as = null): TestResponse
    {
        return $this->actingAs($as ?? $this->owner)->postJson("/partner/transactions/{$this->order}/$path", $data + ['version' => $this->tx()->version]);
    }

    private function show(): array
    {
        return $this->actingAs($this->owner)->getJson("/partner/transactions/{$this->order}")->assertOk()->json();
    }

    private function tx(): object
    {
        return DB::table('partner_transactions')->where('id', $this->order)->first();
    }

    private function trip(): object
    {
        return DB::table('delivery_trips')->orderByDesc('id')->first();
    }

    /** What the RAVU API writes as the driver moves on. */
    private function driverMoves(string $status, array $changes = [], ?string $order = null): void
    {
        DB::table('delivery_trips')->where('id', $this->trip()->id)->update($changes + ['status' => $status, 'driver_id' => $this->driver->id]);
        if ($order) {
            DB::table('partner_transactions')->where('id', $this->order)->update(['status' => $order, 'version' => DB::raw('version + 1')]);
        }
    }

    private function owes(string $kind, int $minor, string $status = 'open'): void
    {
        DB::table('driver_cash_debts')->insert(['delivery_trip_id' => $this->trip()->id, 'driver_id' => $this->driver->id, 'shop_id' => $this->shop, 'kind' => $kind, 'amount_minor' => $minor,
            'status' => $status, 'due_at' => now()->addDay(), 'created_at' => now(), 'updated_at' => now()]);
    }

    private function delivered(string $debt = 'open'): void
    {
        $this->act('driver')->assertOk();
        $this->driverMoves('delivered', ['picked_up_at' => now(), 'closed_at' => now(), 'cash_confirmed_at' => now()], 'completed');
        $this->owes('goods', 1500000, $debt);
    }

    public function test_a_request_carries_the_agreed_fee_and_what_the_client_still_owes(): void
    {
        $this->assertTrue($this->show()['driver']['can_request']);
        $this->act('payments', ['method' => 'cash', 'amount' => 5000])->assertOk();
        $this->act('driver')->assertOk()->assertJsonPath('driver.trip.status', 'searching')->assertJsonPath('driver.trip.collects', 13000)->assertJsonPath('driver.can_request', false);

        $trip = $this->trip();
        $this->assertSame([300000, 1000000, 'DAR', 'motorcycle', 'Mwenge Road 4', 'Mikocheni B', $this->client->id, 2400],
            [(int) $trip->fee_minor, (int) $trip->goods_minor, $trip->area_code, $trip->vehicle_type, $trip->pickup_address, $trip->dropoff_address, (int) $trip->member_id, (int) $trip->distance_meters]);
        $this->assertEqualsWithDelta(-6.77, $trip->pickup_latitude, 0.0001);
        $this->act('driver')->assertUnprocessable()->assertJsonValidationErrors('driver');
        $this->assertSame(1, DB::table('delivery_trips')->count());
    }

    public function test_it_says_why_a_driver_cannot_be_sent(): void
    {
        $refuse = function (string $words): void {
            $state = $this->show()['driver'];
            $this->assertFalse($state['can_request']);
            $this->assertStringContainsString($words, $state['refusal']);
            $this->act('driver')->assertUnprocessable()->assertJsonValidationErrors('driver');
        };
        DB::table('product_orders')->update(['delivery_fee_minor' => null]);
        $refuse('delivery fee');
        DB::table('product_orders')->update(['delivery_fee_minor' => 300000, 'delivery_latitude' => null]);
        $refuse('on the map');
        DB::table('product_orders')->update(['delivery_latitude' => -6.76]);
        DB::table('partner_transactions')->update(['total_minor' => 20000100]);
        $refuse('200,000');
        DB::table('partner_transactions')->update(['total_minor' => 1500000]);
        DB::table('system_settings')->delete();
        $refuse('Business Registration');
        $this->assertSame(0, DB::table('delivery_trips')->count());
    }

    public function test_only_the_driver_moves_the_order_and_takes_payment_while_carrying_it(): void
    {
        $this->act('driver')->assertOk();
        $this->assertSame(['preparing', 'cancelled'], array_column($this->show()['next'], 'status'));
        $this->act('status', ['status' => 'out_for_delivery'])->assertUnprocessable()->assertJsonValidationErrors('status');
        $this->act('payments', ['method' => 'cash', 'amount' => 1000])->assertUnprocessable()->assertJsonValidationErrors('amount');
        $this->act('status', ['status' => 'preparing'])->assertOk();

        $this->driverMoves('out', ['picked_up_at' => now()], 'out_for_delivery');
        $this->assertSame([], $this->show()['next']);
        $this->act('status', ['status' => 'completed', 'delivery_code' => '1234'])->assertUnprocessable()->assertJsonValidationErrors('status');
        $this->act('delivery-code')->assertUnprocessable();
        $this->act('driver/cancel')->assertUnprocessable()->assertJsonValidationErrors('driver');
    }

    public function test_the_pickup_code_is_shown_until_locked_and_can_be_renewed(): void
    {
        $this->act('driver')->assertOk()->assertJsonPath('driver.trip.code', null);
        $this->act('driver/code')->assertUnprocessable();
        $this->driverMoves('accepted', ['pickup_code' => '4821']);
        $trip = $this->show()['driver']['trip'];
        $this->assertSame(['kind' => 'pickup', 'value' => '4821', 'locked' => false], $trip['code']);
        $this->assertSame(['name' => 'Juma Ally', 'phone' => '+255700000002', 'plate' => 'MC123ABC'], $trip['driver']);

        DB::table('delivery_trips')->update(['pickup_attempts' => 5]);
        $this->assertSame(['kind' => 'pickup', 'value' => null, 'locked' => true], $this->show()['driver']['trip']['code']);
        $this->act('driver/code')->assertOk()->assertJsonPath('driver.trip.code.locked', false);
        $this->assertSame(0, (int) $this->trip()->pickup_attempts);
        $this->assertMatchesRegularExpression('/^\d{4}$/', $this->trip()->pickup_code);
    }

    public function test_calling_off_a_driver_tells_them_and_another_can_be_asked_for(): void
    {
        $this->act('driver')->assertOk();
        $this->driverMoves('accepted', ['pickup_code' => '4821']);
        $this->act('driver/cancel')->assertOk()->assertJsonPath('driver.trip.status', 'cancelled')->assertJsonPath('driver.can_request', true);
        $this->assertNull($this->trip()->driver_id);
        $this->assertSame(1, DB::table('user_notifications')->where('user_id', $this->driver->id)->where('type', 'delivery.cancelled')->count());
        $this->act('driver/cancel')->assertUnprocessable();

        // Cancelling the order itself calls off the next one too.
        DB::table('delivery_offers')->insert(['delivery_trip_id' => $this->act('driver')->assertOk()->json('driver.trip.id'), 'driver_id' => $this->driver->id, 'pickup_distance_meters' => 500,
            'expires_at' => now()->addMinute(), 'created_at' => now(), 'updated_at' => now()]);
        $this->act('status', ['status' => 'cancelled', 'reason' => 'Out of rice'])->assertOk()->assertJsonPath('driver.trip.status', 'cancelled')->assertJsonPath('driver.can_request', false);
        $this->assertSame('revoked', DB::table('delivery_offers')->value('status'));
    }

    public function test_the_order_is_paid_only_once_the_partner_has_the_drivers_cash(): void
    {
        $this->delivered();
        $detail = $this->show();
        $this->assertSame(['unpaid', false, 'open'], [$detail['payment_status'], $detail['can']['record_payment'], $detail['driver']['trip']['goods_debt']['status']]);
        $this->act('payments', ['method' => 'cash', 'amount' => 15000])->assertUnprocessable();
        // The driver has not said they paid, so there is nothing to dispute.
        $this->act('driver/cash', ['answer' => 'not_received'])->assertUnprocessable();

        $this->act('driver/cash', ['answer' => 'received'])->assertOk()->assertJsonPath('payment_status', 'paid')->assertJsonPath('paid', 15000)
            ->assertJsonPath('driver.trip.goods_debt.status', 'settled')->assertJsonPath('driver.trip.driver.phone', null);
        $this->act('driver/cash', ['answer' => 'received'])->assertUnprocessable();
        $this->assertSame(1, DB::table('payment_records')->count());
        $this->assertSame($this->owner->id, (int) DB::table('driver_cash_debts')->value('settled_by'));
    }

    public function test_a_payment_the_driver_only_claims_is_disputed_and_staff_see_it(): void
    {
        $this->delivered('reported');
        $this->act('driver/cash', ['answer' => 'not_received'])->assertOk()->assertJsonPath('driver.trip.goods_debt.status', 'disputed')->assertJsonPath('payment_status', 'unpaid');
        $this->actingAs($this->makeUser(['role' => 'super_admin']))->getJson('/super-admin/orders')->assertOk()
            ->assertJsonPath('rows.0.delivery.driver', ['status_label' => 'Delivered by driver', 'name' => 'Juma Ally', 'owes_shop' => 15000, 'disputed' => true]);
        // The money may still arrive.
        $this->act('driver/cash', ['answer' => 'received'])->assertOk()->assertJsonPath('payment_status', 'paid');
    }

    public function test_a_returned_order_shows_the_return_code_then_the_fee_owed(): void
    {
        $this->act('driver')->assertOk();
        $this->driverMoves('returning', ['picked_up_at' => now(), 'return_reason' => 'client_absent', 'return_code' => '7310'], 'out_for_delivery');
        $trip = $this->show()['driver']['trip'];
        $this->assertSame(['return', '7310', 'The client was not there'], [$trip['code']['kind'], $trip['code']['value'], $trip['return_reason']]);

        // RAVU staff may record why it could not finish.
        foreach (['driver_problem' => 'The driver could not finish the delivery', 'goods_lost' => 'The goods were not delivered or returned'] as $reason => $label) {
            DB::table('delivery_trips')->update(['return_reason' => $reason]);
            $this->assertSame($label, $this->show()['driver']['trip']['return_reason']);
        }

        $this->driverMoves('returned', ['closed_at' => now(), 'return_code' => null], 'failed');
        $this->owes('return_fee', 300000);
        $this->act('driver/cash', ['answer' => 'fee_paid'])->assertOk()->assertJsonPath('driver.trip.fee_debt.status', 'reported')->assertJsonPath('driver.trip.fee_debt.amount', 3000);
        $this->act('driver/cash', ['answer' => 'fee_paid'])->assertUnprocessable();
        $this->assertSame(0, DB::table('payment_records')->count());
    }

    public function test_another_business_cannot_touch_it(): void
    {
        $this->act('driver')->assertOk();
        $other = $this->makeUser(['role' => 'merchant']);
        DB::table('shops')->insert(['owner_id' => $other->id, 'name' => 'Other', 'business_category' => 'Restaurants', 'phone' => '+255712345679',
            'address' => 'Sinza', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        foreach (['driver', 'driver/cancel', 'driver/code'] as $path) {
            $this->act($path, as: $other)->assertNotFound();
        }
        $this->act('driver/cash', ['answer' => 'received'], $other)->assertNotFound();
    }
}
