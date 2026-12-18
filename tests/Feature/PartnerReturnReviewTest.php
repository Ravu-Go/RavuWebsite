<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Returns & Refunds and Reviews: one open request per transaction, refunds capped at what was paid and
 * approved, history kept, branch scope, and partners responding to (never editing) member reviews.
 */
class PartnerReturnReviewTest extends TestCase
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

    /** A paid order for two bottles of engine oil (TZS 170,000). */
    private function paidOrder(User $partner, array $extra = [], int $paid = 170000): array
    {
        $shop = $this->shop($partner);
        $offering = DB::table('shop_offerings')->insertGetId(['shop_id' => $shop, 'kind' => 'product', 'name' => 'Engine oil', 'category' => 'Lubricants',
            'pricing_model' => 'fixed', 'price_tzs' => 85000, 'status' => 'active', 'review_status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        $order = $this->actingAs($partner)->postJson('/partner/transactions/orders', $extra + [
            'idempotency_key' => 'order-'.$offering, 'fulfilment' => 'collection', 'items' => [['offering_id' => $offering, 'quantity' => 2]],
        ])->assertCreated()->json();
        if ($paid) {
            $this->actingAs($partner)->postJson("/partner/transactions/{$order['id']}/payments", ['method' => 'cash', 'amount' => $paid])->assertOk();
        }

        return $order;
    }

    private function openReturn(User $partner, array $order, array $extra = []): array
    {
        return $this->actingAs($partner)->postJson('/partner/returns', $extra + [
            'transaction_id' => $order['id'], 'kind' => 'product_return', 'reason' => 'One bottle was damaged', 'amount' => 85000,
            'items' => [['order_item_id' => $order['items'][0]['id'], 'quantity' => 1]],
        ])->assertCreated()->json();
    }

    public function test_a_return_moves_from_request_to_refund_and_marks_the_order_refunded(): void
    {
        $partner = $this->partner();
        $order = $this->paidOrder($partner);
        $return = $this->openReturn($partner, $order);
        $this->assertSame(['submitted', 85000, 'Engine oil'], [$return['status'], $return['requested'], $return['items'][0]['name']]);

        // Rejecting or asking for details needs a note.
        $this->actingAs($partner)->postJson("/partner/returns/{$return['id']}/status", ['status' => 'rejected', 'version' => 1])
            ->assertUnprocessable()->assertJsonValidationErrors('note');

        $approved = $this->actingAs($partner)->postJson("/partner/returns/{$return['id']}/status", ['status' => 'approved', 'version' => 1])->assertOk()->json();
        $this->assertSame(['approved', 'pending'], [$approved['status'], $approved['refund_status']]);
        // It cannot close while the refund is owed.
        $this->assertSame([], $approved['next']);

        $this->actingAs($partner)->postJson("/partner/returns/{$return['id']}/refund", ['amount' => 90000, 'method' => 'cash', 'version' => 2])
            ->assertUnprocessable()->assertJsonValidationErrors('amount');
        $refunded = $this->actingAs($partner)->postJson("/partner/returns/{$return['id']}/refund", ['amount' => 85000, 'method' => 'mobile_money', 'reference' => 'MP1', 'version' => 2])->assertOk()->json();
        $this->assertSame(['paid', 85000], [$refunded['refund_status'], $refunded['refund']]);
        $this->assertSame('partially_refunded', DB::table('partner_transactions')->where('id', $order['id'])->value('payment_status'));
        $this->assertSame(['recorded', 'status_changed', 'refund_recorded'], DB::table('return_request_events')->orderBy('id')->pluck('event')->all());

        $closed = $this->actingAs($partner)->postJson("/partner/returns/{$return['id']}/status", ['status' => 'closed', 'version' => 3])->assertOk()->json();
        $this->assertSame('closed', $closed['status']);
    }

    public function test_one_open_request_per_transaction_and_never_more_than_was_paid_or_bought(): void
    {
        $partner = $this->partner();
        $order = $this->paidOrder($partner, [], 50000);

        $this->actingAs($partner)->postJson('/partner/returns', ['transaction_id' => $order['id'], 'kind' => 'refund', 'reason' => 'Overcharged', 'amount' => 60000])
            ->assertUnprocessable()->assertJsonValidationErrors('amount');
        $this->actingAs($partner)->postJson('/partner/returns', ['transaction_id' => $order['id'], 'kind' => 'product_return', 'reason' => 'Wrong oil', 'amount' => 0,
            'items' => [['order_item_id' => $order['items'][0]['id'], 'quantity' => 3]]])->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->actingAs($partner)->postJson('/partner/returns', ['transaction_id' => $order['id'], 'kind' => 'service_cancellation', 'reason' => 'x x x', 'amount' => 0])
            ->assertUnprocessable()->assertJsonValidationErrors('kind');

        $this->assertSame(50000, $this->openReturn($partner, $order, ['amount' => 50000])['requested']);
    }

    public function test_a_second_request_waits_until_the_first_is_finished(): void
    {
        $partner = $this->partner();
        $order = $this->paidOrder($partner);
        $first = $this->openReturn($partner, $order, ['amount' => 0]);

        $this->actingAs($partner)->postJson('/partner/returns', ['transaction_id' => $order['id'], 'kind' => 'refund', 'reason' => 'Overcharged', 'amount' => 1000])
            ->assertUnprocessable()->assertJsonValidationErrors('transaction_id');

        $this->actingAs($partner)->postJson("/partner/returns/{$first['id']}/status", ['status' => 'rejected', 'note' => 'Seal was broken by the member', 'version' => 1])->assertOk();
        $options = $this->actingAs($partner)->getJson("/partner/returns/options/{$order['id']}")->assertOk()->json();
        $this->assertNull($options['open']);
        // A rejected return gives its items back.
        $this->assertSame(2, $options['items'][0]['returnable']);
        $this->actingAs($partner)->postJson('/partner/returns', ['transaction_id' => $order['id'], 'kind' => 'refund', 'reason' => 'Overcharged', 'amount' => 1000])->assertCreated();
    }

    public function test_returns_stay_inside_the_business_and_the_staff_members_branches(): void
    {
        $owner = $this->partner();
        $shop = $this->shop($owner);
        $north = DB::table('shop_locations')->insertGetId(['shop_id' => $shop, 'label' => 'North', 'address' => 'North', 'created_at' => now(), 'updated_at' => now()]);
        $south = DB::table('shop_locations')->insertGetId(['shop_id' => $shop, 'label' => 'South', 'address' => 'South', 'created_at' => now(), 'updated_at' => now()]);
        $this->openReturn($owner, $this->paidOrder($owner, ['location_id' => $north]), ['amount' => 0]);
        $southReturn = $this->openReturn($owner, $this->paidOrder($owner, ['location_id' => $south]), ['amount' => 0]);

        $this->actingAs($this->partner())->getJson("/partner/returns/{$southReturn['id']}")->assertNotFound();

        $staff = $this->makeUser(['role' => 'merchant']);
        $member = DB::table('partner_team_members')->insertGetId(['shop_id' => $shop, 'user_id' => $staff->id, 'role' => 'branch_manager',
            'permissions' => json_encode(['orders.view', 'returns.manage']), 'status' => 'active', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('partner_team_member_locations')->insert(['partner_team_member_id' => $member, 'shop_location_id' => $north]);

        $list = $this->actingAs($staff)->getJson('/partner/returns')->assertOk()->json();
        $this->assertSame(['North'], array_column(array_column($list['rows'], 'location'), 'label'));
        $this->actingAs($staff)->postJson("/partner/returns/{$southReturn['id']}/status", ['status' => 'approved', 'version' => 1])->assertNotFound();

        $cashier = $this->makeUser(['role' => 'merchant']);
        DB::table('partner_team_members')->insert(['shop_id' => $shop, 'user_id' => $cashier->id, 'role' => 'cashier',
            'permissions' => json_encode(['orders.view', 'payments.record']), 'status' => 'active', 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($cashier)->getJson('/partner/returns')->assertForbidden();
    }

    public function test_partners_respond_to_and_report_reviews_but_never_change_them(): void
    {
        $partner = $this->partner();
        $shop = $this->shop($partner);
        $member = $this->makeUser(['name' => 'Neema Paulo Kimaro']);
        $review = DB::table('partner_reviews')->insertGetId(['shop_id' => $shop, 'member_id' => $member->id, 'rating' => 2, 'body' => 'Waited an hour',
            'moderation_status' => 'published', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('partner_reviews')->insert(['shop_id' => $shop, 'member_id' => $member->id, 'rating' => 5, 'body' => 'Great',
            'moderation_status' => 'published', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('partner_reviews')->insert(['shop_id' => $shop, 'member_id' => $member->id, 'rating' => 1, 'body' => 'Spam',
            'moderation_status' => 'removed', 'created_at' => now(), 'updated_at' => now()]);

        $list = $this->actingAs($partner)->getJson('/partner/reviews')->assertOk()->json();
        $this->assertSame([2, 3.5, 2], [$list['summary']['count'], $list['summary']['average'], $list['summary']['unanswered']]);
        $this->assertSame('Neema K.', $list['rows'][0]['member']);

        $this->actingAs($partner)->postJson("/partner/reviews/{$review}/response", ['response' => 'Sorry, we have added a second bay.'])->assertOk();
        $this->assertSame(1, $this->actingAs($partner)->getJson('/partner/reviews?response=unanswered')->json('total'));
        $this->actingAs($partner)->postJson("/partner/reviews/{$review}/report", ['reason' => 'Not a customer of ours'])->assertOk();
        $this->actingAs($partner)->postJson("/partner/reviews/{$review}/report", ['reason' => 'Again please'])->assertUnprocessable();

        $row = DB::table('partner_reviews')->find($review);
        $this->assertSame([2, 'Waited an hour', 'reported'], [(int) $row->rating, $row->body, $row->moderation_status]);
        $this->actingAs($this->partner())->postJson("/partner/reviews/{$review}/response", ['response' => 'Hi'])->assertNotFound();
    }

    public function test_items_already_returned_cannot_be_returned_again(): void
    {
        $partner = $this->partner();
        $order = $this->paidOrder($partner);
        $first = $this->openReturn($partner, $order, ['amount' => 0]);
        $this->actingAs($partner)->postJson("/partner/returns/{$first['id']}/status", ['status' => 'approved', 'version' => 1])->assertOk();
        $this->actingAs($partner)->postJson("/partner/returns/{$first['id']}/status", ['status' => 'closed', 'version' => 2])->assertOk();

        $options = $this->actingAs($partner)->getJson("/partner/returns/options/{$order['id']}")->assertOk()->json();
        $this->assertSame(1, $options['items'][0]['returnable']);
        $this->actingAs($partner)->postJson('/partner/returns', ['transaction_id' => $order['id'], 'kind' => 'product_return', 'reason' => 'The other one too', 'amount' => 0,
            'items' => [['order_item_id' => $order['items'][0]['id'], 'quantity' => 2]]])->assertUnprocessable()->assertJsonValidationErrors('items');
    }
}
