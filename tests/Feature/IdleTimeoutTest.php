<?php

namespace Tests\Feature;

use App\Http\Middleware\EndRevokedSessions;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class IdleTimeoutTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_partner_can_extend_the_session_before_expiry(): void
    {
        // Frozen so the request and the assertion read the same second.
        $this->freezeSecond();
        $partner = $this->makeUser(['role' => 'merchant']);
        $this->actingAs($partner)
            ->withSession([EndRevokedSessions::IDLE_KEY => now()->subMinutes(9)->timestamp])
            ->postJson('/partner/session/keep-alive')
            ->assertNoContent()
            ->assertHeader('X-Session-Expires-In', '600')
            ->assertSessionHas(EndRevokedSessions::IDLE_KEY, now()->timestamp);
        $this->assertAuthenticatedAs($partner);
    }

    public function test_an_expired_session_cannot_be_extended(): void
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        $this->actingAs($partner)
            ->withSession([EndRevokedSessions::IDLE_KEY => now()->subMinutes(10)->timestamp])
            ->postJson('/partner/session/keep-alive')
            ->assertUnauthorized();
        $this->assertGuest();
    }

    public function test_the_dashboard_exposes_the_configured_timeout(): void
    {
        config(['partner.idle_minutes' => 5]);
        $this->actingAs($this->makeUser(['role' => 'merchant']))
            ->get('/partner-dashboard')
            ->assertInertia(fn (Assert $page) => $page->where('auth.idleSeconds', 300));
    }

    public function test_keep_alive_does_not_bypass_account_revocation(): void
    {
        $partner = $this->makeUser(['role' => 'merchant', 'status' => 'suspended']);
        $this->actingAs($partner)->postJson('/partner/session/keep-alive')
            ->assertUnauthorized()
            ->assertJsonPath('message', EndRevokedSessions::MESSAGES['suspended']);
        $this->assertGuest();
    }

    public function test_the_timeout_can_be_disabled(): void
    {
        config(['partner.idle_minutes' => 0]);
        $this->actingAs($this->makeUser(['role' => 'merchant']))
            ->withSession([EndRevokedSessions::IDLE_KEY => now()->subHour()->timestamp])
            ->get('/partner-dashboard')
            ->assertOk()
            ->assertHeaderMissing('X-Session-Expires-In')
            ->assertInertia(fn (Assert $page) => $page->where('auth.idleSeconds', 0));
    }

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

    public function test_a_super_admin_idle_past_the_limit_is_signed_out(): void
    {
        $admin = $this->makeUser(['role' => 'super_admin']);

        $this->actingAs($admin)
            ->withSession([EndRevokedSessions::IDLE_KEY => now()->subMinutes(31)->timestamp])
            ->get('/super-admin')
            ->assertRedirect('/login?signed_out=idle');

        $this->assertGuest();
    }

    public function test_a_super_admin_still_active_within_the_limit_stays_signed_in(): void
    {
        $admin = $this->makeUser(['role' => 'super_admin']);

        $this->actingAs($admin)
            ->withSession([EndRevokedSessions::IDLE_KEY => now()->subMinutes(25)->timestamp])
            ->get('/super-admin')
            ->assertOk()
            ->assertHeader('X-Session-Expires-In', '1800')
            ->assertInertia(fn (Assert $page) => $page->where('auth.idleSeconds', 1800));

        $this->assertAuthenticatedAs($admin);
    }

    public function test_the_super_admin_timeout_can_be_disabled(): void
    {
        config(['session.super_admin_idle_minutes' => 0]);
        $admin = $this->makeUser(['role' => 'super_admin']);

        $this->actingAs($admin)
            ->withSession([EndRevokedSessions::IDLE_KEY => now()->subHours(3)->timestamp])
            ->get('/super-admin')
            ->assertOk()
            ->assertHeaderMissing('X-Session-Expires-In');

        $this->assertAuthenticatedAs($admin);
    }

    public function test_activity_keeps_any_portal_session_alive(): void
    {
        foreach ([['merchant', 9, '600'], ['super_admin', 29, '1800']] as [$role, $minutesAgo, $seconds]) {
            $user = $this->makeUser(['role' => $role]);
            $this->actingAs($user)
                ->withSession([EndRevokedSessions::IDLE_KEY => now()->subMinutes($minutesAgo)->timestamp])
                ->postJson('/session/keep-alive')
                ->assertNoContent()
                ->assertHeader('X-Session-Expires-In', $seconds)
                ->assertSessionHas(EndRevokedSessions::IDLE_KEY, now()->timestamp);
            $this->assertAuthenticatedAs($user);
        }
    }

    public function test_activity_cannot_revive_an_idle_session(): void
    {
        $admin = $this->makeUser(['role' => 'super_admin']);
        $this->actingAs($admin)
            ->withSession([EndRevokedSessions::IDLE_KEY => now()->subMinutes(30)->timestamp])
            ->postJson('/session/keep-alive')
            ->assertUnauthorized();
        $this->assertGuest();
    }

    public function test_keep_alive_requires_a_signed_in_visitor(): void
    {
        $this->postJson('/session/keep-alive')->assertUnauthorized();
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
