<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** Team Members & Permissions: adding existing RAVU accounts, roles, branch scope and portal access. */
class PartnerTeamTest extends TestCase
{
    use RefreshDatabase;

    private function owner(): User
    {
        $owner = $this->makeUser(['role' => 'merchant']);
        DB::table('shops')->insert(['owner_id' => $owner->id, 'name' => 'Juma Garage', 'business_category' => 'Automotive', 'phone' => '+255712345678',
            'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);

        return $owner;
    }

    private function shop(User $owner): int
    {
        return (int) DB::table('shops')->where('owner_id', $owner->id)->value('id');
    }

    private function branch(int $shop, string $label): int
    {
        return DB::table('shop_locations')->insertGetId(['shop_id' => $shop, 'label' => $label, 'address' => $label, 'created_at' => now(), 'updated_at' => now()]);
    }

    public function test_the_owner_adds_an_existing_account_who_then_works_in_the_portal(): void
    {
        Notification::fake();
        $owner = $this->owner();
        $north = $this->branch($this->shop($owner), 'North');
        $staff = $this->makeUser(['name' => 'Rehema Ally', 'email' => 'rehema@example.test']);

        // Before joining, a member account has no portal.
        $this->actingAs($staff)->get('/partner-dashboard')->assertRedirect();
        $this->app['auth']->forgetGuards();

        $team = $this->actingAs($owner)->postJson('/partner/team', ['account' => 'REHEMA@example.test', 'role' => 'sales_staff',
            'permissions' => ['orders.view', 'orders.accept', 'customers.view'], 'location_ids' => [$north]])->assertCreated()->json();
        $this->assertSame(['Rehema Ally', 'sales_staff', [$north]], [$team['members'][0]['name'], $team['members'][0]['role'], $team['members'][0]['location_ids']]);

        $staff = User::find($staff->id);
        $this->actingAs($staff)->get('/partner-dashboard')->assertOk()
            ->assertInertia(fn ($page) => $page->where('business.name', 'Juma Garage')->where('workplace.business', 'Juma Garage')
                ->where('permissions', ['orders.view', 'orders.accept', 'customers.view'])->where('team_available', false));
        $this->actingAs($staff)->getJson('/partner/team')->assertForbidden();
        $this->actingAs($staff)->getJson('/partner/customers')->assertOk();
        $this->actingAs($staff)->postJson('/partner/members/verify', ['code' => 'RAVU-1'])->assertForbidden();

        // Suspended: no portal any more.
        $this->actingAs($owner)->postJson("/partner/team/{$team['members'][0]['id']}/status", ['status' => 'suspended', 'version' => 1])->assertOk();
        $this->app['auth']->forgetGuards();
        $this->actingAs(User::find($staff->id))->get('/partner-dashboard')->assertRedirect();
    }

    public function test_who_can_be_added_and_what_they_can_be_given(): void
    {
        Notification::fake();
        $owner = $this->owner();
        $otherOwner = $this->makeUser(['role' => 'merchant']);
        DB::table('shops')->insert(['owner_id' => $otherOwner->id, 'name' => 'Other', 'business_category' => 'Automotive', 'phone' => '+255712345679',
            'address' => 'Ilala', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);
        $foreignBranch = $this->branch($this->shop($otherOwner), 'Ilala');
        $person = $this->makeUser();
        $add = fn (array $data) => $this->actingAs($owner)->postJson('/partner/team', $data + ['role' => 'custom', 'permissions' => ['orders.view']]);

        $add(['account' => 'nobody@example.test'])->assertUnprocessable()->assertJsonValidationErrors('account');
        $add(['account' => $otherOwner->email])->assertUnprocessable()->assertJsonValidationErrors('account');
        $add(['account' => $owner->email])->assertUnprocessable()->assertJsonValidationErrors('account');
        $add(['account' => $person->email, 'permissions' => []])->assertUnprocessable()->assertJsonValidationErrors('permissions');
        $add(['account' => $person->email, 'location_ids' => [$foreignBranch]])->assertUnprocessable()->assertJsonValidationErrors('location_ids');
        $add(['account' => 'RAVU-'.$person->id])->assertCreated();
        $add(['account' => $person->email])->assertUnprocessable()->assertJsonValidationErrors('account');
    }

    public function test_a_manager_cannot_grant_more_than_they_hold_or_change_their_own_access(): void
    {
        Notification::fake();
        $owner = $this->owner();
        $shop = $this->shop($owner);
        $manager = $this->makeUser();
        $managerRow = DB::table('partner_team_members')->insertGetId(['shop_id' => $shop, 'user_id' => $manager->id, 'role' => 'branch_manager',
            'permissions' => json_encode(['team.manage', 'orders.view']), 'status' => 'active', 'version' => 1, 'created_at' => now(), 'updated_at' => now()]);
        $person = $this->makeUser();

        $this->actingAs($manager)->postJson('/partner/team', ['account' => $person->email, 'role' => 'custom', 'permissions' => ['orders.view', 'returns.manage']])
            ->assertUnprocessable()->assertJsonValidationErrors('permissions');
        $this->actingAs($manager)->postJson('/partner/team', ['account' => $person->email, 'role' => 'custom', 'permissions' => ['orders.view']])->assertCreated();
        $this->actingAs($manager)->putJson("/partner/team/{$managerRow}", ['role' => 'business_manager', 'permissions' => ['team.manage', 'orders.view'], 'version' => 1])
            ->assertUnprocessable();
        $this->assertSame(1, DB::table('partner_team_members')->where('id', $managerRow)->value('version'));
    }
}
