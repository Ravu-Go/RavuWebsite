<?php

namespace Tests\Feature;

use App\Http\Controllers\GoogleAuthController;
use App\Models\User;
use App\Support\LoginProfile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class GoogleAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.google.client_id' => 'test-client-id.apps.googleusercontent.com',
            'services.google.client_secret' => 'test-secret',
            'services.google.redirect' => '/auth/google/callback',
            'app.url' => 'http://127.0.0.1:8000',
        ]);
    }

    private function partner(array $attrs = []): User
    {
        return $this->makeUser(array_merge([
            'name' => 'Chid (TotalEnergies Partner)',
            'email' => 'chid@total.com',
            'role' => 'merchant',
        ], $attrs));
    }

    private function fakeGoogle(array $profile = [], int $tokenStatus = 200): void
    {
        Http::fake([
            'oauth2.googleapis.com/token' => Http::response(
                $tokenStatus === 200 ? ['access_token' => 'fake-access-token', 'token_type' => 'Bearer'] : ['error' => 'invalid_grant'],
                $tokenStatus,
            ),
            'openidconnect.googleapis.com/v1/userinfo' => Http::response(array_merge([
                'sub' => '1098765432101234567890',
                'email' => 'chid@total.com',
                'email_verified' => true,
                'name' => 'Chid Google',
                'picture' => 'https://lh3.googleusercontent.com/a/chid-photo',
            ], $profile)),
        ]);
    }

    private function googleCallback(array $query = [])
    {
        return $this->withSession(['google_oauth_state' => 'expected-state'])
            ->get('http://127.0.0.1:8000/auth/google/callback?'.http_build_query(array_merge([
                'state' => 'expected-state',
                'code' => 'auth-code-123',
            ], $query)));
    }

    // ------------------------------------------------------------------
    // Redirect to Google
    // ------------------------------------------------------------------

    public function test_redirect_sends_exact_callback_uri_for_127_0_0_1(): void
    {
        $response = $this->get('http://127.0.0.1:8000/auth/google/redirect');

        $response->assertRedirect();
        $location = $response->headers->get('Location');
        $this->assertStringStartsWith('https://accounts.google.com/o/oauth2/v2/auth?', $location);

        parse_str(parse_url($location, PHP_URL_QUERY), $q);
        $this->assertSame('http://127.0.0.1:8000/auth/google/callback', $q['redirect_uri']);
        $this->assertSame('test-client-id.apps.googleusercontent.com', $q['client_id']);
        $this->assertSame('code', $q['response_type']);
        $this->assertSame('openid email profile', $q['scope']);
        $this->assertSame('select_account', $q['prompt']);
        $this->assertSame(session('google_oauth_state'), $q['state']);
        $this->assertSame(40, strlen($q['state']));
    }

    public function test_sign_in_started_on_another_host_moves_to_app_url_first(): void
    {
        config(['app.url' => 'http://localhost:8000']);

        // Opened on 127.0.0.1: hop to the APP_URL host before talking to Google…
        $this->get('http://127.0.0.1:8000/auth/google/redirect?login_hint=chid%40total.com')
            ->assertRedirect('http://localhost:8000/auth/google/redirect?login_hint=chid%40total.com');

        // …where the callback sent to Google is the registered APP_URL one.
        $location = $this->get('http://localhost:8000/auth/google/redirect')->headers->get('Location');
        parse_str(parse_url($location, PHP_URL_QUERY), $q);
        $this->assertSame('http://localhost:8000/auth/google/callback', $q['redirect_uri']);
    }

    public function test_an_absolute_redirect_uri_is_used_exactly(): void
    {
        config(['services.google.redirect' => 'https://ravu.co.tz/auth/google/callback', 'app.url' => 'https://ravu.co.tz']);

        $location = $this->get('https://ravu.co.tz/auth/google/redirect')->headers->get('Location');
        parse_str(parse_url($location, PHP_URL_QUERY), $q);
        $this->assertSame('https://ravu.co.tz/auth/google/callback', $q['redirect_uri']);
    }

    public function test_redirect_uses_remembered_profile_as_login_hint(): void
    {
        $location = $this->withCookie(LoginProfile::COOKIE, json_encode([
            'name' => 'Chid', 'email' => 'chid@total.com', 'provider' => 'google',
        ]))->get('http://127.0.0.1:8000/auth/google/redirect')->headers->get('Location');

        parse_str(parse_url($location, PHP_URL_QUERY), $q);
        $this->assertSame('chid@total.com', $q['login_hint']);
        $this->assertArrayNotHasKey('prompt', $q);
    }

    public function test_redirect_without_credentials_falls_back_to_login(): void
    {
        config(['services.google.client_secret' => null]);

        $this->get('/auth/google/redirect')
            ->assertRedirect('/login')
            ->assertSessionHasErrors('email');
    }

    // ------------------------------------------------------------------
    // Callback from Google
    // ------------------------------------------------------------------

    public function test_partner_signs_in_with_google_and_profile_is_remembered(): void
    {
        $user = $this->partner();
        $this->fakeGoogle();

        $response = $this->googleCallback();

        $response->assertRedirect('/partner-dashboard');
        $this->assertAuthenticatedAs($user);

        $response->assertCookie(LoginProfile::COOKIE);

        // Code was exchanged against the same callback URI that was sent to Google.
        Http::assertSent(fn ($req) => $req->url() === 'https://oauth2.googleapis.com/token'
            && $req['redirect_uri'] === 'http://127.0.0.1:8000/auth/google/callback'
            && $req['code'] === 'auth-code-123'
            && $req['grant_type'] === 'authorization_code');
    }

    public function test_super_admin_is_sent_to_super_admin_dashboard(): void
    {
        $admin = $this->partner(['name' => 'Jux', 'email' => 'jux@ravu.com', 'role' => 'administrator']);
        $this->fakeGoogle(['email' => 'jux@ravu.com', 'sub' => 'admin-sub']);

        $this->googleCallback()->assertRedirect('/super-admin');
        $this->assertAuthenticatedAs($admin);
    }

    public function test_unknown_ravu_limited_google_account_is_not_promoted_to_admin(): void
    {
        $this->fakeGoogle(['email' => 'ravu.limited@gmail.com', 'sub' => 'ravu-admin-sub']);

        $this->googleCallback()->assertRedirect('/login?google=no_account')->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->assertDatabaseMissing('users', ['email' => 'ravu.limited@gmail.com']);
    }

    public function test_new_google_user_must_register_before_signing_in(): void
    {
        $this->fakeGoogle(['email' => 'newpartner@gmail.com', 'sub' => 'new-sub', 'name' => 'New Partner']);

        $this->googleCallback()->assertRedirect('/login?google=no_account')->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->assertDatabaseMissing('users', ['email' => 'newpartner@gmail.com']);
    }

    public function test_unverified_google_email_is_refused(): void
    {
        $this->partner();
        $this->fakeGoogle(['email_verified' => false]);

        $this->googleCallback()->assertRedirect('/login?google=unverified')->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_state_mismatch_is_refused_without_calling_google(): void
    {
        $this->partner();
        $this->fakeGoogle();

        $this->googleCallback(['state' => 'forged-state'])
            ->assertRedirect('/login?google=expired')
            ->assertSessionHasErrors(['email' => 'Your Google sign-in session expired before Google sent you back. Please try again.']);
        $this->assertGuest();
        Http::assertNothingSent();
    }

    public function test_cancelled_consent_shows_friendly_error(): void
    {
        $this->googleCallback(['error' => 'access_denied'])
            ->assertRedirect('/login?google=cancelled')
            ->assertSessionHasErrors(['email' => 'Google sign-in was cancelled.']);
    }

    public function test_failed_token_exchange_is_refused(): void
    {
        $this->partner();
        $this->fakeGoogle([], 400);

        $this->googleCallback()->assertRedirect('/login?google=verify')->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_the_reason_shows_on_the_sign_in_page_even_without_the_session(): void
    {
        // A session lost on the way to Google loses the flashed error; the URL still carries it.
        $this->googleCallback(['state' => 'forged-state'])->assertRedirect('/login?google=expired');

        $this->flushSession();
        $this->get('/login?google=expired')->assertInertia(fn (Assert $page) => $page
            ->where('notice', GoogleAuthController::FAILURES['expired']));
        $this->get('/login?notice=unavailable')->assertInertia(fn (Assert $page) => $page
            ->where('notice', 'Sign-in could not be completed right now. Please try again shortly.'));
        $this->get('/login?google=<script>')->assertInertia(fn (Assert $page) => $page->where('notice', null));
    }

    public function test_a_server_error_after_google_shows_a_message_instead_of_a_blank_redirect(): void
    {
        $this->partner();
        $this->fakeGoogle();
        \Illuminate\Support\Facades\Schema::drop('users'); // the app database fails mid sign-in

        $this->googleCallback()
            ->assertRedirect('/login?google=error')
            ->assertSessionHasErrors(['email' => GoogleAuthController::FAILURES['error']]);
        $this->assertGuest();
    }

    // ------------------------------------------------------------------
    // Sign up with Google
    // ------------------------------------------------------------------

    private function googleSignupCallback(array $query = [])
    {
        return $this->withSession(['google_oauth_state' => 'expected-state', 'google_oauth_intent' => 'signup'])
            ->get('http://127.0.0.1:8000/auth/google/callback?'.http_build_query(array_merge([
                'state' => 'expected-state',
                'code' => 'auth-code-123',
            ], $query)));
    }

    public function test_signup_button_remembers_the_intent(): void
    {
        $this->get('http://127.0.0.1:8000/auth/google/redirect?intent=signup')->assertRedirect();
        $this->assertSame('signup', session('google_oauth_intent'));

        $this->get('http://127.0.0.1:8000/auth/google/redirect')->assertRedirect();
        $this->assertSame('login', session('google_oauth_intent'));

        $this->get('/register')->assertInertia(fn (Assert $page) => $page->where('auth.googleEnabled', true));
    }

    public function test_signing_up_with_google_creates_a_partner_account_and_opens_the_portal(): void
    {
        $this->fakeGoogle(['email' => 'Asha.Garage@gmail.com', 'sub' => 'asha-sub', 'name' => 'Asha Garage']);

        $this->googleSignupCallback()->assertRedirect('/partner-dashboard')
            ->assertSessionHas('success', 'Partner account created with Google. Add your phone number so RAVU can reach you.');

        $user = User::where('email', 'asha.garage@gmail.com')->sole();
        $this->assertAuthenticatedAs($user);
        $this->assertSame('Asha Garage', $user->name);
        $this->assertSame('merchant', $user->role);
        $this->assertSame('active', $user->status);
        $this->assertNotNull($user->email_verified_at);
        $this->assertNull($user->phone);
        $this->assertTrue($user->isPartnerUser());
        $this->assertSame(1, (int) $user->version);
        $this->assertNotNull(\App\Models\ActivityLog::firstWhere('action', 'partner_registered'));

        // The portal opens and asks for the phone number through the contact form.
        $this->get('/partner-dashboard')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('account.email', 'asha.garage@gmail.com')
            ->where('account.phone', null));
    }

    public function test_signing_up_with_an_existing_partner_email_signs_in_without_a_second_account(): void
    {
        $user = $this->partner();
        $this->fakeGoogle();

        $this->googleSignupCallback()->assertRedirect('/partner-dashboard');
        $this->assertAuthenticatedAs($user);
        $this->assertSame(1, User::where('email', 'chid@total.com')->count());
    }

    public function test_signing_up_with_a_rider_email_is_refused_on_the_signup_page(): void
    {
        $this->makeUser(['email' => 'chid@total.com', 'role' => 'rider']);
        $this->fakeGoogle();

        $this->googleSignupCallback()->assertRedirect('/register?google=no_access');
        $this->assertGuest();
        $this->get('/register?google=no_access')->assertInertia(fn (Assert $page) => $page
            ->where('notice', GoogleAuthController::FAILURES['no_access']));
    }

    public function test_sign_in_with_google_never_creates_an_account(): void
    {
        $this->fakeGoogle(['email' => 'stranger@gmail.com', 'sub' => 'stranger']);

        $this->googleCallback()->assertRedirect('/login?google=no_account');
        $this->assertDatabaseMissing('users', ['email' => 'stranger@gmail.com']);
    }

    // ------------------------------------------------------------------
    // Password login + remembered profile
    // ------------------------------------------------------------------

    public function test_password_login_captures_profile_for_next_login(): void
    {
        $user = $this->partner();

        $response = $this->post('/login', ['email' => 'chid@total.com', 'password' => 'password']);

        $response->assertRedirect('/partner-dashboard');
        $this->assertAuthenticatedAs($user);
        $response->assertCookie(LoginProfile::COOKIE);
    }

    public function test_login_page_shares_remembered_profile_and_google_flag(): void
    {
        $this->withCookie(LoginProfile::COOKIE, json_encode([
            'name' => 'Chid', 'email' => 'chid@total.com', 'provider' => 'google', 'role' => 'partner',
        ]))->get('/login')->assertInertia(fn (Assert $page) => $page
            ->component('Website/Login')
            ->where('auth.rememberedProfile.email', 'chid@total.com')
            ->where('auth.rememberedProfile.provider', 'google')
            ->where('auth.googleEnabled', true));
    }

    public function test_logout_keeps_profile_but_forget_clears_it(): void
    {
        $user = $this->partner();

        $logout = $this->actingAs($user)->post('/logout');
        $logout->assertRedirect('/login');
        $this->assertNull($logout->getCookie(LoginProfile::COOKIE, false));

        $forget = $this->post('/login/forget-profile');
        $forget->assertRedirect('/login');
        $this->assertTrue($forget->getCookie(LoginProfile::COOKIE, false)->isCleared());
    }
}
