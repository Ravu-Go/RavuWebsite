<?php

namespace Tests\Feature;

use App\Http\Controllers\PartnerBusinessController;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CategoryOptionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_shared_catalogue_is_not_shadowed_by_website_tables(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            $this->markTestSkipped('PostgreSQL search_path regression.');
        }

        DB::table('public.partner_categories')->insert(['name' => 'Shared catalogue category']);
        DB::table('public.membership_plans')->insert(['code' => 'QA', 'name' => 'Shared plan', 'annual_amount' => 1000]);
        $partner = \App\Models\User::create(['name' => 'Partner', 'email' => 'catalogue@example.test', 'password' => 'SecurePassword123', 'role' => 'merchant']);
        DB::statement('CREATE SCHEMA website');
        DB::statement('CREATE TABLE website.partner_categories (id bigint, name text)');
        DB::statement('CREATE TABLE website.partners (id bigint, category text)');
        DB::statement('CREATE TABLE website.membership_plans (id bigint, name text, active boolean)');
        DB::table('website.partner_categories')->insert(['id' => 1, 'name' => 'Shadow category']);
        DB::statement('SET search_path TO website, public');
        config(['database.connections.'.config('database.default').'.search_path' => 'website,public']);

        try {
            $this->assertSame(['Shared catalogue category'], PartnerBusinessController::categoryOptions());
            $this->actingAs($partner)->get('/partner-dashboard')->assertOk()->assertInertia(fn ($page) => $page
                ->where('categories', ['Shared catalogue category'])
                ->where('offer_plans.0.code', 'QA'));
        } finally {
            DB::statement('SET search_path TO public');
            DB::statement('DROP SCHEMA website CASCADE');
        }
    }

    public function test_translated_category_names_are_shown_as_labels(): void
    {
        DB::table('partner_categories')->insert(['name' => json_encode(['en' => 'Insurance', 'sw' => 'Bima'])]);
        $this->assertSame(['Insurance'], PartnerBusinessController::categoryOptions());
    }

    public function test_an_unreadable_catalogue_falls_back_to_the_defaults(): void
    {
        \Illuminate\Support\Facades\Schema::table('partner_categories', fn ($table) => $table->renameColumn('name', 'legacy_name'));
        config(['partner.default_categories' => ['Insurance', 'Lender']]);
        $this->assertSame(['Insurance', 'Lender'], PartnerBusinessController::categoryOptions());
    }

    public function test_it_starts_from_the_catalogue_and_does_not_suggest_types_partners_typed(): void
    {
        DB::table('partner_categories')->insert([
            ['name' => 'Garage and repairs', 'created_at' => now(), 'updated_at' => now()],
            ['name' => 'Fuel station', 'created_at' => now(), 'updated_at' => now()],
        ]);

        DB::table('partners')->insert([
            ['name' => 'Afya Pharmacy', 'category' => 'Pharmacy', 'created_at' => now(), 'updated_at' => now()],
            // Same category a partner spelled differently — must not appear twice.
            ['name' => 'Juma Garage', 'category' => 'garage and repairs', 'created_at' => now(), 'updated_at' => now()],
            // No category — must be ignored.
            ['name' => 'Blank', 'category' => null, 'created_at' => now(), 'updated_at' => now()],
        ]);

        // Types partners typed wait for an admin to add them (Super Admin, Business types).
        $this->assertSame(
            ['Fuel station', 'Garage and repairs'],
            PartnerBusinessController::categoryOptions(),
        );
    }

    public function test_it_falls_back_to_the_configured_defaults_when_there_are_none(): void
    {
        config(['partner.default_categories' => ['Insurance', 'Lender']]);

        $this->assertSame(['Insurance', 'Lender'], PartnerBusinessController::categoryOptions());
    }
}
