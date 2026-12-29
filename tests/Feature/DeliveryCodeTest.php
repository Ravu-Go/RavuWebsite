<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\PartnerWorkspace\DeliveryCodes;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** A delivery to a RAVU member ends only with the code that member was sent. */
class DeliveryCodeTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $client;

    private int $order;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = $this->makeUser(['role' => 'merchant']);
        $this->client = $this->makeUser(['name' => 'Neema Said']);
        $shop = DB::table('shops')->insertGetId(['owner_id' => $this->owner->id, 'name' => 'Mama Lishe', 'business_category' => 'Restaurants', 'phone' => '+255712345678',
            'address' => 'Mwenge', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        $this->order = $this->order($shop, $this->client->id);
    }

    private function order(int $shop, ?int $member, string $fulfilment = 'delivery'): int
    {
        $id = DB::table('partner_transactions')->insertGetId(['reference' => 'ORD-'.fake()->unique()->numerify('########'), 'shop_id' => $shop, 'member_id' => $member,
            'type' => 'product_order', 'status' => 'accepted', 'gross_minor' => 1500000, 'total_minor' => 1500000, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('product_orders')->insert(['partner_transaction_id' => $id, 'fulfilment' => $fulfilment, 'delivery_address' => $fulfilment === 'delivery' ? 'Mikocheni B' : null,
            'created_at' => now(), 'updated_at' => now()]);

        return $id;
    }

    /** Move an order on, always from its current version. */
    private function move(string $to, array $extra = [], ?int $order = null): TestResponse
    {
        $order ??= $this->order;

        return $this->actingAs($this->owner)->postJson("/partner/transactions/$order/status", $extra + ['status' => $to, 'version' => $this->version($order)]);
    }

    private function resend(): TestResponse
    {
        return $this->actingAs($this->owner)->postJson("/partner/transactions/{$this->order}/delivery-code", ['version' => $this->version($this->order)]);
    }

    private function version(int $order): int
    {
        return (int) DB::table('partner_transactions')->where('id', $order)->value('version');
    }

    private function orderStatus(): string
    {
        return (string) DB::table('partner_transactions')->where('id', $this->order)->value('status');
    }

    private function code(): ?string
    {
        return DB::table('product_orders')->where('partner_transaction_id', $this->order)->value('delivery_code');
    }

    private function wrong(): string
    {
        return $this->code() === '1111' ? '2222' : '1111';
    }

    public function test_the_client_gets_the_code_the_partner_never_sees_it_and_it_completes_the_delivery(): void
    {
        $out = $this->move('out_for_delivery')->assertOk()->assertJsonPath('order.delivery_code.required', true);
        $code = $this->code();
        $this->assertMatchesRegularExpression('/^\d{4}$/', $code);
        $this->assertStringNotContainsString('"'.$code.'"', $out->getContent());

        $notice = DB::table('user_notifications')->where('type', 'delivery.code')->get();
        $this->assertSame([$this->client->id], $notice->pluck('user_id')->map(fn ($id) => (int) $id)->all());
        $this->assertStringContainsString($code, json_decode($notice[0]->title, true)['sw']);

        $this->move('completed')->assertUnprocessable()->assertJsonValidationErrors('delivery_code');
        $this->move('completed', ['delivery_code' => $this->wrong()])->assertUnprocessable()->assertJsonValidationErrors('delivery_code');
        $this->assertSame('out_for_delivery', $this->orderStatus());

        $done = $this->move('completed', ['delivery_code' => $code])->assertOk()->assertJsonPath('status', 'completed')->json();
        $this->assertNotNull($done['order']['delivery_code']['confirmed_at']);
        $this->assertSame(['status_changed', 'delivery_code_sent', 'delivery_code_refused', 'delivery_code_refused', 'delivery_confirmed', 'status_changed'],
            array_column($done['history'], 'event'));
        $order = DB::table('product_orders')->where('partner_transaction_id', $this->order)->first();
        $this->assertSame([null, $this->owner->id], [$order->delivery_code, (int) $order->delivery_confirmed_by]);
    }

    public function test_five_wrong_codes_lock_it_until_a_new_code_is_sent(): void
    {
        $this->move('out_for_delivery')->assertOk();
        $first = $this->code();
        foreach (range(1, DeliveryCodes::MAX_ATTEMPTS) as $_) {
            $this->move('completed', ['delivery_code' => $this->wrong()])->assertUnprocessable();
        }
        // Even the right code is refused now.
        $this->move('completed', ['delivery_code' => $first])->assertUnprocessable();
        $this->assertSame('out_for_delivery', $this->orderStatus());

        $this->resend()->assertOk()->assertJsonPath('order.delivery_code.locked', false);
        $this->assertSame(2, DB::table('user_notifications')->where('user_id', $this->client->id)->where('type', 'delivery.code')->count());
        $this->move('completed', ['delivery_code' => $this->code()])->assertOk()->assertJsonPath('status', 'completed');
    }

    public function test_codes_run_out_and_the_order_can_then_only_fail_with_a_reason(): void
    {
        $this->move('out_for_delivery')->assertOk();
        foreach (range(2, DeliveryCodes::MAX_ISSUES) as $_) {
            $this->resend()->assertOk();
        }
        $version = $this->version($this->order);
        $this->resend()->assertUnprocessable()->assertJsonValidationErrors('delivery_code');
        $this->assertSame($version, $this->version($this->order));

        $this->move('failed')->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->move('failed', ['reason' => 'Client did not answer the door'])->assertOk()->assertJsonPath('status', 'failed');
        $this->assertNull($this->code());
    }

    public function test_a_stale_screen_does_not_use_up_a_try(): void
    {
        $this->move('out_for_delivery')->assertOk();
        $this->move('completed', ['delivery_code' => $this->wrong(), 'version' => 1])->assertUnprocessable()->assertJsonValidationErrors('version');
        $this->assertSame(0, (int) DB::table('product_orders')->where('partner_transaction_id', $this->order)->value('delivery_code_attempts'));
    }

    public function test_an_order_already_out_before_codes_existed_is_sent_one_before_it_can_complete(): void
    {
        DB::table('partner_transactions')->where('id', $this->order)->update(['status' => 'out_for_delivery']);
        $this->move('completed', ['delivery_code' => '1234'])->assertUnprocessable()->assertJsonValidationErrors('delivery_code');
        $this->resend()->assertOk();
        $this->move('completed', ['delivery_code' => $this->code()])->assertOk();
    }

    public function test_collections_and_walk_in_deliveries_need_no_code(): void
    {
        $shop = (int) DB::table('shops')->value('id');
        $collection = $this->order($shop, $this->client->id, 'collection');
        $this->move('ready_for_collection', [], $collection)->assertOk()->assertJsonPath('order.delivery_code', null);
        $this->move('completed', [], $collection)->assertOk();
        $walkIn = $this->order($shop, null);
        $this->move('out_for_delivery', [], $walkIn)->assertOk();
        $this->move('completed', [], $walkIn)->assertOk();
        $this->assertSame(0, DB::table('user_notifications')->where('type', 'delivery.code')->count());
    }

    public function test_another_business_cannot_send_or_use_a_code(): void
    {
        $this->move('out_for_delivery')->assertOk();
        $other = $this->makeUser(['role' => 'merchant']);
        DB::table('shops')->insert(['owner_id' => $other->id, 'name' => 'Other', 'business_category' => 'Restaurants', 'phone' => '+255712345679',
            'address' => 'Sinza', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($other)->postJson("/partner/transactions/{$this->order}/delivery-code", ['version' => 2])->assertNotFound();
        $this->actingAs($other)->postJson("/partner/transactions/{$this->order}/status", ['status' => 'completed', 'version' => 2, 'delivery_code' => $this->code()])->assertNotFound();
        $this->assertSame('out_for_delivery', $this->orderStatus());
    }

    public function test_a_super_admin_sees_the_proof_but_not_the_code(): void
    {
        $this->move('out_for_delivery')->assertOk();
        $code = $this->code();
        $admin = $this->makeUser(['role' => 'super_admin']);
        $list = fn () => $this->actingAs($admin)->getJson('/super-admin/orders')->assertOk();
        $this->assertStringNotContainsString('"'.$code.'"', $list()->assertJsonPath('rows.0.delivery.confirmed_at', null)->getContent());
        $this->move('completed', ['delivery_code' => $code])->assertOk();
        $this->assertNotNull($list()->json('rows.0.delivery.confirmed_at'));
    }
}
