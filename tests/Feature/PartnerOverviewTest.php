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

    public function test_the_7_day_chart_counts_every_check_by_tanzania_day(): void
    {
        // 22:30 UTC on 12 Dec is already 01:30 on 13 Dec in Dar es Salaam.
        $this->travelTo(\Illuminate\Support\Carbon::parse('2026-12-12 22:30:00', 'UTC'));
        $partner = $this->makeUser(['role' => 'merchant']);
        $stranger = $this->makeUser(['role' => 'merchant']);
        $check = function (string $at, string $result, $user = null) use ($partner) {
            $log = ActivityLog::record('partner', 'member_checked', ['code' => 'RAVU-1', 'result' => $result], null, $user ?? $partner);
            ActivityLog::whereKey($log->id)->update(['created_at' => $at]);
        };

        // More checks today than the 12-row "recent checks" list holds.
        foreach (range(1, 14) as $i) {
            $check('2026-12-12 21:45:00', $i <= 10 ? 'active' : 'expired');
        }
        $check('2026-12-12 20:00:00', 'active');   // 23:00 on 12 Dec in Tanzania
        $check('2026-12-06 22:00:00', 'active');   // 01:00 on 7 Dec: the oldest day shown
        $check('2026-12-06 20:00:00', 'active');   // 6 Dec: too old
        $check('2026-12-12 21:45:00', 'active', $stranger);

        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->has('checks', 12)
            ->has('checks_last_7_days', 7)
            ->where('checks_last_7_days.0', ['date' => '2026-12-07', 'total' => 1, 'active' => 1])
            ->where('checks_last_7_days.5', ['date' => '2026-12-12', 'total' => 1, 'active' => 1])
            ->where('checks_last_7_days.6', ['date' => '2026-12-13', 'total' => 14, 'active' => 10]));
    }
}
