<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/** Workspace pages stay in the sidebar, marked as waiting, while their RAVU API tables are missing. */
class PartnerWorkspaceSetupPendingTest extends TestCase
{
    use RefreshDatabase;

    private function owner()
    {
        $owner = $this->makeUser(['role' => 'merchant']);
        DB::table('shops')->insert(['owner_id' => $owner->id, 'name' => 'Juma Garage', 'business_category' => 'Automotive', 'phone' => '+255712345678',
            'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);

        return $owner;
    }

    public function test_nothing_is_pending_once_the_tables_exist(): void
    {
        $props = $this->actingAs($this->owner())->get('/partner-dashboard')->assertOk()->viewData('page')['props'];

        $this->assertTrue($props['reports_available']);
        $this->assertSame([], $props['workspace_setup_pending']);
    }

    public function test_pages_without_their_tables_are_listed_as_pending(): void
    {
        $owner = $this->owner();
        Schema::disableForeignKeyConstraints();
        foreach (['return_requests', 'partner_transactions'] as $table) {
            Schema::drop($table);
        }
        Schema::enableForeignKeyConstraints();

        $props = $this->actingAs($owner)->get('/partner-dashboard')->assertOk()->viewData('page')['props'];

        $this->assertFalse($props['reports_available']);
        $this->assertSame(['transactions', 'returns', 'customers', 'revenue', 'reports'], $props['workspace_setup_pending']);
    }

    public function test_a_business_less_account_has_nothing_pending(): void
    {
        Schema::disableForeignKeyConstraints();
        Schema::drop('partner_transactions');
        Schema::enableForeignKeyConstraints();

        $props = $this->actingAs($this->makeUser(['role' => 'merchant']))->get('/partner-dashboard')->assertOk()->viewData('page')['props'];

        $this->assertSame([], $props['workspace_setup_pending']);
    }

    public function test_a_page_that_fails_to_load_does_not_take_the_others_out_of_the_sidebar(): void
    {
        $owner = $this->owner();
        // The orders query breaks (say, a database update that ran only in part).
        DB::statement('ALTER TABLE partner_transactions RENAME COLUMN status TO status_old');

        $props = $this->actingAs($owner)->get('/partner-dashboard')->assertOk()->viewData('page')['props'];

        $this->assertTrue($props['reports_available']);
        $this->assertContains('transactions', $props['workspace_setup_pending']);
        $this->assertContains('revenue', $props['workspace_setup_pending']);
        $this->assertNotEmpty($props['permissions']);
    }
}
