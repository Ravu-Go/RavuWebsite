<?php

namespace Tests\Feature;

use App\Http\Middleware\EndRevokedSessions;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class IdleTimeoutTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_partner_idle_past_the_limit_is_signed_out(): void
    {
        $partner = $this->makeUser(['role' => 'merchant']);

        $this->actingAs($partner)
            ->withSession([EndRevokedSessions::IDLE_KEY => now()->subMinutes(11)->timestamp])
            ->get('/partner-dashboard')
            ->assertRedirect('/login?signed_out=idle');

        $this->assertGuest();
    }

    public function test_a_partner_still_active_within_the_limit_stays_signed_in(): void
    {
        $partner = $this->makeUser(['role' => 'merchant']);

        $this->actingAs($partner)
            ->withSession([EndRevokedSessions::IDLE_KEY => now()->subMinutes(5)->timestamp])
            ->get('/partner-dashboard')
            ->assertOk();

        $this->assertAuthenticatedAs($partner);
    }

    public function test_the_first_request_after_sign_in_is_not_counted_as_idle(): void
    {
        $partner = $this->makeUser(['role' => 'merchant']);

        // No idle stamp yet — a fresh session must not be timed out.
        $this->actingAs($partner)
            ->get('/partner-dashboard')
            ->assertOk();

        $this->assertAuthenticatedAs($partner);
    }

    public function test_a_super_admin_is_not_idle_timed_out(): void
    {
        $admin = $this->makeUser(['role' => 'super_admin']);

        $this->actingAs($admin)
            ->withSession([EndRevokedSessions::IDLE_KEY => now()->subMinutes(45)->timestamp])
            ->get('/super-admin')
            ->assertOk();

        $this->assertAuthenticatedAs($admin);
    }

    public function test_the_login_page_explains_an_idle_sign_out(): void
    {
        $this->get('/login?signed_out=idle')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Website/Login')
                ->where('notice', EndRevokedSessions::MESSAGES['idle']));
    }
}
