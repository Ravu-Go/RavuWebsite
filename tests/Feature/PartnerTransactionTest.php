<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Orders & Transactions: partner-recorded orders and bookings, their lifecycles, payments kept apart from
 * status, branch scope and business isolation.
 */
class PartnerTransactionTest extends TestCase
{
    use RefreshDatabase;

    private function partner(): User
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        DB::table('shops')->insert(['owner_id' => $partner->id, 'name' => 'Juma Garage', 'business_category' => 'Automotive', 'phone' => '+255712345678',
            'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);

        return $partner;
    }

    private function shop(User $partner): int
    {
        return (int) DB::table('shops')->where('owner_id', $partner->id)->value('id');
    }

    private function offering(int $shop, array $extra = []): int
    {
        return DB::table('shop_offerings')->insertGetId($extra + ['shop_id' => $shop, 'kind' => 'product', 'name' => 'Engine oil', 'category' => 'Lubricants',
            'pricing_model' => 'fixed', 'price_tzs' => 85000, 'status' => 'active', 'review_status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
    }

    private function location(int $shop, string $label = 'Kariakoo'): int
    {
        return DB::table('shop_locations')->insertGetId(['shop_id' => $shop, 'label' => $label, 'address' => $label, 'created_at' => now(), 'updated_at' => now()]);
    }

    private function order(User $partner, array $extra = []): array
    {
        $shop = $this->shop($partner);

        return $this->actingAs($partner)->postJson('/partner/transactions/orders', $extra + [
            'idempotency_key' => 'order-1', 'fulfilment' => 'collection',
            'items' => [['offering_id' => $this->offering($shop), 'quantity' => 2]],
        ])->assertCreated()->json();
    }

    public function test_an_order_snapshots_prices_and_a_repeated_submission_makes_no_duplicate(): void
    {
        $partner = $this->partner();
        $member = $this->makeUser(['name' => 'Asha Juma Mrisho']);
        $order = $this->order($partner, ['member_code' => 'RAVU-'.str_pad((string) $member->id, 5, '0', STR_PAD_LEFT)]);

        $this->assertSame('pending', $order['status']);
        $this->assertSame(170000, $order['total']);
        $this->assertSame('Asha M.', $order['member']['name']);
        $this->assertSame([2, 85000, 170000], [$order['items'][0]['quantity'], $order['items'][0]['unit_price'], $order['items'][0]['line_total']]);

        // A later price change leaves the order as it was.
        DB::table('shop_offerings')->update(['price_tzs' => 99000]);
        $again = $this->actingAs($partner)->postJson('/partner/transactions/orders', ['idempotency_key' => 'order-1', 'fulfilment' => 'collection',
            'items' => [['offering_id' => DB::table('shop_offerings')->value('id'), 'quantity' => 1]]])->assertCreated()->json();
        $this->assertSame($order['id'], $again['id']);
        $this->assertSame(1, DB::table('partner_transactions')->count());
        $this->assertSame(17000000, (int) DB::table('order_items')->value('line_total_minor'));
    }

    public function test_orders_follow_their_lifecycle_and_payment_is_separate_from_status(): void
    {
        $partner = $this->partner();
        $order = $this->order($partner);
        $move = fn (string $to, int $version, ?string $reason = null) => $this->actingAs($partner)
            ->postJson("/partner/transactions/{$order['id']}/status", ['status' => $to, 'version' => $version, 'reason' => $reason]);

        $move('completed', 1)->assertUnprocessable()->assertJsonValidationErrors('status');
        $move('out_for_delivery', 1)->assertUnprocessable();
        $accepted = $move('accepted', 1)->assertOk()->json();
        $move('preparing', 1)->assertUnprocessable()->assertJsonValidationErrors('version');
        $move('ready_for_collection', $accepted['version'])->assertOk();
        $done = $move('completed', $accepted['version'] + 1)->assertOk()->json();

        $this->assertSame('unpaid', $done['payment_status']);
        $this->assertSame(['created', 'status_changed', 'status_changed', 'status_changed'], array_column($done['history'], 'event'));

        $pay = fn (int $amount) => $this->actingAs($partner)->postJson("/partner/transactions/{$order['id']}/payments", ['method' => 'mobile_money', 'amount' => $amount, 'reference' => 'MP123']);
        $this->assertSame('partially_paid', $pay(100000)->assertOk()->json('payment_status'));
        $pay(80000)->assertUnprocessable()->assertJsonValidationErrors('amount');
        $paid = $pay(70000)->assertOk()->json();
        $this->assertSame(['paid', 0], [$paid['payment_status'], $paid['outstanding']]);

        $voided = $this->actingAs($partner)->postJson("/partner/transactions/{$order['id']}/payments/{$paid['payments'][0]['id']}/void", ['reason' => 'Typed wrong'])->assertOk()->json();
        $this->assertSame(['partially_paid', 100000], [$voided['payment_status'], $voided['outstanding']]);
        $this->assertSame(2, DB::table('payment_records')->count());
    }

    public function test_rejecting_needs_a_reason(): void
    {
        $partner = $this->partner();
        $order = $this->order($partner);
        $this->actingAs($partner)->postJson("/partner/transactions/{$order['id']}/status", ['status' => 'rejected', 'version' => 1])
            ->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->actingAs($partner)->postJson("/partner/transactions/{$order['id']}/status", ['status' => 'rejected', 'version' => 1, 'reason' => 'Out of stock'])->assertOk();
    }

    public function test_bookings_are_confirmed_for_a_time_without_double_booking(): void
    {
        $partner = $this->partner();
        $shop = $this->shop($partner);
        $branch = $this->location($shop);
        $wash = $this->offering($shop, ['kind' => 'service', 'name' => 'Car wash', 'price_tzs' => 15000, 'duration_minutes' => 60]);
        $book = fn (string $key) => $this->actingAs($partner)->postJson('/partner/transactions/bookings', ['idempotency_key' => $key, 'offering_id' => $wash, 'location_id' => $branch])->assertCreated()->json();
        $first = $book('b1');
        $second = $book('b2');
        $this->assertSame(['requested', 15000], [$first['status'], $first['total']]);

        $at = now()->addDay()->setTime(10, 0)->toIso8601String();
        $confirmed = $this->actingAs($partner)->postJson("/partner/transactions/{$first['id']}/schedule", ['scheduled_at' => $at, 'version' => 1])->assertOk()->json();
        $this->assertSame('confirmed', $confirmed['status']);
        $this->actingAs($partner)->postJson("/partner/transactions/{$second['id']}/schedule", ['scheduled_at' => now()->addDay()->setTime(10, 30)->toIso8601String(), 'version' => 1])
            ->assertUnprocessable()->assertJsonValidationErrors('scheduled_at');

        // The branch takes two at once: now the overlapping slot fits.
        DB::table('shop_offering_locations')->insert(['shop_offering_id' => $wash, 'shop_location_id' => $branch, 'capacity' => 2]);
        $this->actingAs($partner)->postJson("/partner/transactions/{$second['id']}/schedule", ['scheduled_at' => now()->addDay()->setTime(10, 30)->toIso8601String(), 'version' => 1])->assertOk();
        $this->actingAs($partner)->postJson("/partner/transactions/{$first['id']}/schedule", ['scheduled_at' => now()->addDays(2)->setTime(9, 0)->toIso8601String(), 'version' => 2])
            ->assertOk()->assertJsonPath('status', 'rescheduled');
    }

    public function test_a_quotation_service_completes_only_after_the_member_approves_a_quote(): void
    {
        $partner = $this->partner();
        $shop = $this->shop($partner);
        $repair = $this->offering($shop, ['kind' => 'service', 'name' => 'Body repair', 'pricing_model' => 'quote', 'price_tzs' => null]);
        $booking = $this->actingAs($partner)->postJson('/partner/transactions/bookings', ['idempotency_key' => 'q1', 'offering_id' => $repair])->assertCreated()->json();
        $this->assertSame(0, $booking['total']);

        $booking = $this->actingAs($partner)->postJson("/partner/transactions/{$booking['id']}/schedule", ['scheduled_at' => now()->addDay()->toIso8601String(), 'version' => 1])->json();
        $booking = $this->actingAs($partner)->postJson("/partner/transactions/{$booking['id']}/status", ['status' => 'checked_in', 'version' => $booking['version']])->json();
        $this->actingAs($partner)->postJson("/partner/transactions/{$booking['id']}/status", ['status' => 'completed', 'version' => $booking['version']])
            ->assertUnprocessable()->assertJsonValidationErrors('status');

        $quoted = $this->actingAs($partner)->postJson("/partner/transactions/{$booking['id']}/quotation", ['amount' => 450000, 'notes' => 'Door panel', 'version' => $booking['version']])->assertOk()->json();
        $this->assertSame('awaiting_member_approval', $quoted['status']);
        $approved = $this->actingAs($partner)->postJson("/partner/transactions/{$booking['id']}/quotation/decision", ['decision' => 'approved', 'version' => $quoted['version']])->assertOk()->json();
        $this->assertSame(['checked_in', 450000], [$approved['status'], $approved['total']]);
        $this->actingAs($partner)->postJson("/partner/transactions/{$booking['id']}/status", ['status' => 'completed', 'version' => $approved['version']])->assertOk();
    }

    public function test_partners_never_see_or_change_another_business_transactions(): void
    {
        $owner = $this->partner();
        $order = $this->order($owner);
        $other = $this->partner();

        $this->actingAs($other)->getJson("/partner/transactions/{$order['id']}")->assertNotFound();
        $this->actingAs($other)->postJson("/partner/transactions/{$order['id']}/status", ['status' => 'accepted', 'version' => 1])->assertNotFound();
        $this->actingAs($other)->getJson('/partner/transactions')->assertOk()->assertJsonPath('total', 0);
        $this->actingAs($other)->postJson('/partner/transactions/orders', ['idempotency_key' => 'x', 'fulfilment' => 'collection',
            'items' => [['offering_id' => DB::table('shop_offerings')->value('id'), 'quantity' => 1]]])->assertUnprocessable();
    }

    public function test_branch_staff_see_only_their_branch_and_only_what_their_role_allows(): void
    {
        $owner = $this->partner();
        $shop = $this->shop($owner);
        [$north, $south] = [$this->location($shop, 'North'), $this->location($shop, 'South')];
        $this->order($owner, ['idempotency_key' => 'n', 'location_id' => $north]);
        $southOrder = $this->order($owner, ['idempotency_key' => 's', 'location_id' => $south]);

        $staff = $this->makeUser(['role' => 'merchant']);
        $member = DB::table('partner_team_members')->insertGetId(['shop_id' => $shop, 'user_id' => $staff->id, 'role' => 'sales_staff',
            'permissions' => json_encode(['orders.view', 'orders.complete']), 'status' => 'active', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('partner_team_member_locations')->insert(['partner_team_member_id' => $member, 'shop_location_id' => $north]);

        $list = $this->actingAs($staff)->getJson('/partner/transactions')->assertOk()->json();
        $this->assertSame(['North'], array_column(array_column($list['rows'], 'location'), 'label'));
        $this->actingAs($staff)->getJson("/partner/transactions/{$southOrder['id']}")->assertNotFound();
        $northOrder = $list['rows'][0];
        // Sales staff without orders.accept cannot accept.
        $this->actingAs($staff)->postJson("/partner/transactions/{$northOrder['id']}/status", ['status' => 'accepted', 'version' => 1])->assertForbidden();
        $this->actingAs($staff)->postJson("/partner/transactions/{$northOrder['id']}/payments", ['method' => 'cash', 'amount' => 1000])->assertForbidden();
    }
}
