<?php

namespace Tests\Feature;

use App\Http\Controllers\PartnerBusinessController;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CategoryOptionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_draws_on_the_managed_list_and_the_categories_partners_use(): void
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

        $this->assertSame(
            ['Fuel station', 'Garage and repairs', 'Pharmacy'],
            PartnerBusinessController::categoryOptions(),
        );
    }

    public function test_it_falls_back_to_the_configured_defaults_when_there_are_none(): void
    {
        config(['partner.default_categories' => ['Insurance', 'Lender']]);

        $this->assertSame(['Insurance', 'Lender'], PartnerBusinessController::categoryOptions());
    }
}
