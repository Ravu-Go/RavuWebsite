<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\RavuApp\AppDatabase;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Acceptance scenario G across the newer workspace areas: one business never reaches another's
 * customers, team, payment methods or report figures, whatever the request asks for.
 */
class PartnerWorkspaceIsolationTest extends TestCase
{
    use RefreshDatabase;

    private function business(string $name): array
    {
        $owner = $this->makeUser(['role' => 'merchant']);
        $shop = DB::table('shops')->insertGetId(['owner_id' => $owner->id, 'name' => $name, 'business_category' => 'Automotive', 'phone' => '+255712345678',
            'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        $branch = DB::table('shop_locations')->insertGetId(['shop_id' => $shop, 'label' => "$name branch", 'address' => 'Kariakoo', 'created_at' => now(), 'updated_at' => now()]);

        return [$owner, $shop, $branch];
    }

    public function test_one_business_never_reaches_another_business_records(): void
    {
        [$a, $shopA, $branchA] = $this->business('Juma Garage');
        [$b] = $this->business('Neema Salon');

        $member = $this->makeUser(['name' => 'Asha Mrisho']);
        DB::table('partner_transactions')->insert(['reference' => 'ORD-ISO1', 'shop_id' => $shopA, 'shop_location_id' => $branchA, 'member_id' => $member->id,
            'type' => 'product_order', 'status' => 'completed', 'gross_minor' => 5000000, 'total_minor' => 5000000, 'created_at' => now(), 'updated_at' => now()]);
        $staff = $this->makeUser();
        $teamId = DB::table('partner_team_members')->insertGetId(['shop_id' => $shopA, 'user_id' => $staff->id, 'role' => 'sales_staff',
            'permissions' => json_encode(['orders.view']), 'status' => 'active', 'created_at' => now(), 'updated_at' => now()]);
        $methodId = DB::table('partner_payment_methods')->insertGetId(['shop_id' => $shopA, 'method' => 'cash', 'label' => 'Cash', 'active' => true,
            'version' => 1, 'created_at' => now(), 'updated_at' => now()]);

        // Business A sees its own.
        $this->actingAs($a)->getJson('/partner/customers')->assertOk()->assertJsonPath('total', 1);
        $this->actingAs($a)->getJson('/partner/reports')->assertOk()->assertJsonPath('money.value', 50000);

        // Business B sees none of it and cannot change it.
        $this->actingAs($b)->getJson('/partner/customers')->assertOk()->assertJsonPath('total', 0);
        $this->actingAs($b)->getJson('/partner/customers/'.AppDatabase::ref($member->id))->assertNotFound();
        $this->actingAs($b)->getJson('/partner/reports')->assertOk()->assertJsonPath('money.value', 0);
        $this->actingAs($b)->getJson("/partner/reports?location_id=$branchA")->assertUnprocessable();
        $this->actingAs($b)->getJson('/partner/team')->assertOk()->assertJsonPath('members', []);
        $this->actingAs($b)->putJson("/partner/team/$teamId", ['role' => 'custom', 'permissions' => ['orders.view'], 'version' => 1])->assertNotFound();
        $this->actingAs($b)->postJson("/partner/team/$teamId/status", ['status' => 'removed', 'version' => 1])->assertNotFound();
        $this->actingAs($b)->getJson('/partner/payment-methods')->assertOk()->assertJsonPath('methods', []);
        $this->actingAs($b)->putJson("/partner/payment-methods/$methodId", ['method' => 'cash', 'label' => 'Taken', 'version' => 1])->assertNotFound();
        $this->actingAs($b)->postJson("/partner/payment-methods/$methodId/status", ['active' => false, 'version' => 1])->assertNotFound();
        $this->actingAs($b)->postJson('/partner/payment-methods', ['method' => 'cash', 'label' => 'Cash', 'location_id' => $branchA])->assertUnprocessable();

        // Nothing of A's changed.
        $this->assertSame('active', DB::table('partner_team_members')->where('id', $teamId)->value('status'));
        $this->assertSame(['Cash', 1], [DB::table('partner_payment_methods')->where('id', $methodId)->value('label'), (int) DB::table('partner_payment_methods')->where('id', $methodId)->value('active')]);

        // A plain member account has no workspace at all.
        $this->app['auth']->forgetGuards();
        $plain = User::find($member->id);
        foreach (['/partner/customers', '/partner/reports', '/partner/team', '/partner/payment-methods'] as $url) {
            $this->assertContains($this->actingAs($plain)->getJson($url)->status(), [302, 401, 403, 404], $url);
        }
    }
}
