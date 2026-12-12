<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\Offering;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PartnerOverviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_overview_lists_the_partners_own_activity_and_ravus_decisions(): void
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        DB::table('shops')->insert(['owner_id' => $partner->id, 'name' => 'Juma Garage', 'business_category' => 'Automotive', 'phone' => '+255712345678',
            'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);

        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page->has('recent_activity', 0));

        $this->actingAs($partner)->post('/partner/offerings', ['kind' => 'service', 'name' => 'Oil change', 'category' => 'Maintenance',
            'pricing_model' => 'fixed', 'price_tzs' => 50000, 'availability' => 'available'])->assertSessionHasNoErrors();
        $offering = Offering::sole();

        // RAVU staff decide on it; someone else's activity never shows.
        $admin = $this->makeUser(['role' => 'administrator']);
        ActivityLog::record('partner', 'offering_reviewed', ['business' => 'Juma Garage', 'offering' => 'Oil change', 'status' => 'approved'], $offering, $admin);
        $stranger = $this->makeUser(['role' => 'merchant']);
        ActivityLog::record('partner', 'business_profile_saved', ['business' => 'Other'], null, $stranger);

        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->has('recent_activity', 2)
            ->where('recent_activity.0.text', 'RAVU approved Oil change')
            ->where('recent_activity.0.tone', 'positive')
            ->where('recent_activity.1.text', 'You added Oil change'));
    }
}
