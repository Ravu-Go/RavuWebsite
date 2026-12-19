<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Revenue & Earnings: what counts as a sale, refunds, branches, Tanzania days, and who sees what. */
class PartnerRevenueTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private int $shop;

    private int $north;

    private int $south;

    private int $offer;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-19 09:00:00');
        $this->owner = $this->makeUser(['role' => 'merchant']);
        $this->shop = $this->business($this->owner, 'Juma Garage');
        $this->north = DB::table('shop_locations')->insertGetId(['shop_id' => $this->shop, 'label' => 'North', 'address' => 'North', 'created_at' => now(), 'updated_at' => now()]);
        $this->south = DB::table('shop_locations')->insertGetId(['shop_id' => $this->shop, 'label' => 'South', 'address' => 'South', 'created_at' => now(), 'updated_at' => now()]);
        $partner = DB::table('partners')->insertGetId(['name' => 'Juma Garage', 'status' => 'live', 'shop_id' => $this->shop, 'created_at' => now(), 'updated_at' => now()]);
        $this->offer = DB::table('partner_offers')->insertGetId(['partner_id' => $partner, 'title' => json_encode(['en' => '10% off a service']), 'terms' => json_encode(['en' => 'Once a visit']),
            'starts_at' => now()->subMonth(), 'ends_at' => now()->addMonth(), 'status' => 'live', 'created_at' => now(), 'updated_at' => now()]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function business(User $owner, string $name): int
    {
        return DB::table('shops')->insertGetId(['owner_id' => $owner->id, 'name' => $name, 'business_category' => 'Automotive', 'phone' => '+255712345678',
            'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
    }

    /** A member order or booking; a completed one gets its completion event at $completedAt (UTC). */
    private function sale(?int $member, string $status, ?int $location, int $gross, int $discount = 0, ?string $completedAt = '2026-12-10 10:00:00', string $type = 'product_order', ?int $shop = null): int
    {
        static $n = 0;
        $n++;
        $id = DB::table('partner_transactions')->insertGetId(['reference' => "ORD-REV{$n}", 'shop_id' => $shop ?? $this->shop, 'shop_location_id' => $location, 'member_id' => $member,
            'type' => $type, 'status' => $status, 'gross_minor' => $gross * 100, 'discount_minor' => $discount * 100, 'total_minor' => ($gross - $discount) * 100,
            'created_at' => '2026-12-05 08:00:00', 'updated_at' => '2026-12-18 08:00:00']);
        if ($status === 'completed' && $completedAt) {
            DB::table('partner_transaction_events')->insert(['partner_transaction_id' => $id, 'event' => 'status_changed', 'from_status' => 'ready_for_collection', 'to_status' => 'completed', 'created_at' => $completedAt]);
        }

        return $id;
    }

    private function refund(int $transaction, int $amount, string $state = 'paid'): void
    {
        static $n = 0;
        $n++;
        DB::table('return_requests')->insert(['reference' => "RET-REV{$n}", 'shop_id' => $this->shop, 'partner_transaction_id' => $transaction, 'kind' => 'refund', 'reason' => 'Wrong part',
            'requested_minor' => $amount * 100, 'status' => 'approved', 'refund_status' => $state, 'refund_minor' => $amount * 100, 'refunded_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
    }

    private function redemption(int $member, string $status, int $paid, int $saved, string $at = '2026-12-12 09:00:00', ?int $location = null): void
    {
        static $n = 0;
        $n++;
        $pass = DB::table('member_passes')->insertGetId(['user_id' => $member, 'partner_offer_id' => $this->offer, 'code' => "RVU-REV{$n}", 'expires_at' => now(), 'created_at' => $at, 'updated_at' => $at]);
        DB::table('redemptions')->insert(['user_id' => $member, 'member_pass_id' => $pass, 'status' => $status, 'quoted_amount_minor' => ($paid + $saved) * 100,
            'paid_amount_minor' => $paid * 100, 'saving_amount_minor' => $saved * 100, 'shop_location_id' => $location, 'created_at' => $at, 'updated_at' => $at]);
    }

    private function member(string $name): int
    {
        return $this->makeUser(['role' => 'rider', 'name' => $name])->id;
    }

    public function test_only_verified_member_sales_count_and_every_view_adds_up(): void
    {
        [$amina, $baraka, $chausiku] = [$this->member('Amina Juma'), $this->member('Baraka Mussa'), $this->member('Chausiku Ali')];

        $this->sale($amina, 'completed', $this->north, 100000, 10000);                                // 90,000 counted, 10,000 saved
        $partly = $this->sale($baraka, 'completed', $this->south, 50000, 0, type: 'service_booking'); // 50,000 less a 20,000 refund
        $this->refund($partly, 20000);
        $this->refund($partly, 5000, 'pending');                                                       // not paid yet: not taken off
        $full = $this->sale($amina, 'completed', $this->north, 40000);                                 // refunded in full: not a sale
        $this->refund($full, 40000);
        $this->sale($amina, 'accepted', $this->north, 70000);                                          // open
        $this->sale($baraka, 'cancelled', $this->south, 80000);                                        // closed without a sale
        $this->sale(null, 'completed', $this->north, 60000);                                           // not a RAVU member
        $this->sale($chausiku, 'completed', null, 15000);                                              // no branch recorded
        $this->sale($chausiku, 'completed', $this->north, 99000, completedAt: '2026-11-20 10:00:00');  // completed before the period
        $this->redemption($chausiku, 'confirmed', 18000, 2000);
        $this->redemption($baraka, 'pending', 30000, 3000);
        $this->redemption($baraka, 'disputed', 30000, 3000);

        $data = $this->actingAs($this->owner)->getJson('/partner/revenue?from=2026-12-01&to=2026-12-19')->assertOk()->json();

        $this->assertSame(['sales' => 90000 + 30000 + 15000 + 18000, 'customers' => 3, 'savings' => 12000, 'transactions' => 4, 'average_sale' => 38250, 'refunds' => 20000],
            array_diff_key($data['summary'], ['change' => 1]));
        $this->assertTrue($data['redemptions_included']);
        $this->assertSame(['open' => 1, 'closed' => 1, 'redemptions_pending' => 1, 'redemptions_disputed' => 1, 'redemptions_rejected' => 0], $data['not_counted']);

        // The chart, the channels and the branch rows all add up to the same total.
        $this->assertSame(153000, array_sum(array_column($data['series'], 'sales')));
        $this->assertSame(153000, array_sum(array_column($data['channels'], 'sales')));
        $this->assertSame(153000, array_sum(array_column($data['by_branch'], 'sales')));
        $this->assertSame([['North', 90000], ['South', 30000], ['No branch recorded', 15000], ['Benefit redemptions (no branch recorded)', 18000]],
            array_map(fn ($r) => [$r['label'], $r['sales']], $data['by_branch']));
        $this->assertSame('day', $data['period']['group']);

        // Chausiku had a sale before the period, so they are returning; the others are new.
        $this->assertSame(['total' => 3, 'new' => 2, 'returning' => 1], array_intersect_key($data['customers'], array_flip(['total', 'new', 'returning'])));
        $this->assertSame('Amina J.', $data['customers']['top'][0]['name']);
        $this->assertSame([['title' => '10% off a service', 'count' => 1, 'saved' => 2000]], $data['savings']['benefits']);

        // The previous period had one sale (Chausiku's 99,000), so the change is worked out against it.
        $this->assertSame(round((153000 - 99000) / 99000 * 100, 1), $data['summary']['change']['sales']);

        // The list and the statement show the same sales.
        $list = $this->actingAs($this->owner)->getJson('/partner/revenue/transactions?from=2026-12-01&to=2026-12-19')->assertOk()->json();
        $this->assertSame(4, $list['total']);
        $this->assertSame(153000, array_sum(array_column($list['rows'], 'sale')));
        $this->assertSame(1, $this->actingAs($this->owner)->getJson('/partner/revenue/transactions?from=2026-12-01&to=2026-12-19&channel=benefit_redemption')->json('total'));
        $csv = $this->actingAs($this->owner)->get('/partner/revenue/statement?from=2026-12-01&to=2026-12-19')->assertOk()->assertHeader('Content-Type', 'text/csv; charset=UTF-8')->getContent();
        $this->assertStringContainsString('Total,,,,"3 customers",,12000,20000,153000', $csv);
    }

    public function test_days_follow_tanzania_time_and_changes_need_a_previous_figure(): void
    {
        $amina = $this->member('Amina Juma');
        // 22:30 UTC on 9 December is 01:30 on 10 December in Dar es Salaam.
        $this->sale($amina, 'completed', $this->north, 10000, completedAt: '2026-12-09 22:30:00');
        // A completed sale with no completion event falls back to when it last changed (18 December).
        $this->sale($amina, 'completed', $this->north, 5000, completedAt: null);

        $day = $this->actingAs($this->owner)->getJson('/partner/revenue?from=2026-12-10&to=2026-12-10')->assertOk()->json();
        $this->assertSame(10000, $day['summary']['sales']);
        $this->assertNull($day['summary']['change']['sales']);
        $this->assertSame(0, $this->actingAs($this->owner)->getJson('/partner/revenue?from=2026-12-09&to=2026-12-09')->json('summary.sales'));

        $weeks = $this->actingAs($this->owner)->getJson('/partner/revenue?from=2026-12-01&to=2026-12-19&group=week')->assertOk()->json('series');
        $this->assertSame(['2026-11-30', '2026-12-07', '2026-12-14'], array_column($weeks, 'key'));
        $this->assertSame([0, 10000, 5000], array_column($weeks, 'sales'));
        $this->assertSame('2026-12-01', $weeks[0]['from']);

        $this->actingAs($this->owner)->getJson('/partner/revenue?from=2026-12-10&to=2026-12-01')->assertUnprocessable()->assertJsonValidationErrors('from');
        $this->actingAs($this->owner)->getJson('/partner/revenue?from=2025-01-01&to=2026-12-01')->assertUnprocessable()->assertJsonValidationErrors('from');
    }

    public function test_branch_staff_see_their_branch_only_and_no_one_sees_another_business(): void
    {
        $amina = $this->member('Amina Juma');
        $this->sale($amina, 'completed', $this->north, 100000);
        $this->sale($amina, 'completed', $this->south, 40000);
        $this->sale($amina, 'completed', null, 7000);
        $this->redemption($amina, 'confirmed', 9000, 1000);
        // A redemption the member recorded at South counts under South.
        $this->redemption($amina, 'confirmed', 4500, 500, location: $this->south);

        // Another business's sales never appear.
        $otherOwner = $this->makeUser(['role' => 'merchant']);
        $other = $this->business($otherOwner, 'Other Garage');
        $this->sale($amina, 'completed', null, 555000, shop: $other);

        $owner = $this->actingAs($this->owner)->getJson('/partner/revenue?from=2026-12-01&to=2026-12-19')->json();
        $this->assertSame(160500, $owner['summary']['sales']);
        $this->assertSame([['North', 100000], ['South', 44500], ['No branch recorded', 7000], ['Benefit redemptions (no branch recorded)', 9000]],
            array_map(fn ($r) => [$r['label'], $r['sales']], $owner['by_branch']));

        // Under a branch filter: that branch only, with the redemptions recorded there and none without a branch.
        $south = $this->actingAs($this->owner)->getJson("/partner/revenue?from=2026-12-01&to=2026-12-19&location_id={$this->south}")->json();
        $this->assertSame(44500, $south['summary']['sales']);
        $this->assertSame(500, $south['summary']['savings']);
        $this->assertTrue($south['redemptions_included']);
        $this->assertSame(['product_order', 'service_booking', 'benefit_redemption'], array_column($south['channels'], 'key'));

        $staff = $this->staff(['reports.view'], [$this->south]);
        $mine = $this->actingAs($staff)->getJson('/partner/revenue?from=2026-12-01&to=2026-12-19')->assertOk()->json();
        $this->assertSame(44500, $mine['summary']['sales']);
        $this->assertSame([['id' => $this->south, 'label' => 'South']], $mine['branches']);
        $this->actingAs($staff)->getJson("/partner/revenue?location_id={$this->north}")->assertUnprocessable()->assertJsonValidationErrors('location_id');

        $noReports = $this->staff(['orders.view'], []);
        $this->actingAs($noReports)->getJson('/partner/revenue')->assertForbidden();
        $this->actingAs($noReports)->getJson('/partner/revenue/transactions')->assertForbidden();
        $this->actingAs($noReports)->get('/partner/revenue/statement')->assertForbidden();

        $this->assertSame(555000, $this->actingAs($otherOwner)->getJson('/partner/revenue?from=2026-12-01&to=2026-12-19')->json('summary.sales'));
        $this->actingAs($this->makeUser(['role' => 'rider']))->getJson('/partner/revenue')->assertStatus(401);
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
