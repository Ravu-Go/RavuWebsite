<?php

namespace Tests\Feature;

use App\Http\Middleware\EndRevokedSessions;
use App\Http\Middleware\LocalSessionCookies;
use App\Http\Middleware\ResolveClientIp;
use App\Models\ActivityLog;
use App\Models\User;
use App\Models\UserNotification;
use App\Support\LoginProfile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * Partner accounts: RAVU app users with the merchant role, and the partner portal.
 */
class PartnerAccountTest extends TestCase
{
    use RefreshDatabase;

    public function test_app_merchant_accounts_open_the_partner_portal_without_any_other_record(): void
    {
        $merchant = User::create(['name' => 'Shop Owner', 'email' => 'merchant@example.test', 'password' => 'SecurePassword123', 'role' => 'merchant']);
        $this->assertSame('partner', $merchant->portalRole());

        $this->post('/login', ['email' => 'merchant@example.test', 'password' => 'SecurePassword123'])->assertRedirect('/partner-dashboard');
        $this->assertAuthenticatedAs($merchant);
        $this->get('/partner-dashboard')->assertOk()->assertInertia(fn ($page) => $page
            ->component('Website/PartnerDashboard')
            ->where('account.name', 'Shop Owner')
            ->where('account.status', 'active'));
    }

    public function test_partner_dashboard_renders_when_the_app_database_is_behind_this_release(): void
    {
        // The RAVU app owns the business-registration and partner-category tables. When its
        // database has not yet run those migrations the tables are missing; the portal must
        // degrade gracefully (default categories, no business) rather than returning a 500.
        Schema::dropIfExists('shop_locations');
        Schema::dropIfExists('partner_categories');
        Schema::dropIfExists('operating_areas');

        $merchant = User::create(['name' => 'Shop Owner', 'email' => 'merchant@example.test', 'password' => 'SecurePassword123', 'role' => 'merchant']);

        $this->actingAs($merchant)->get('/partner-dashboard')->assertOk()->assertInertia(fn ($page) => $page
            ->component('Website/PartnerDashboard')
            ->where('business', null)
            ->where('categories', config('partner.default_categories'))
            ->where('areas', []));
    }

    public function test_partner_dashboard_renders_when_a_single_panel_fails(): void
    {
        // A failing panel (here: the notifications source table is gone) must degrade to an empty
        // panel, not 500 the whole dashboard.
        Schema::dropIfExists('user_notifications');

        $merchant = User::create(['name' => 'Shop Owner', 'email' => 'merchant@example.test', 'password' => 'SecurePassword123', 'role' => 'merchant']);

        $this->actingAs($merchant)->get('/partner-dashboard')->assertOk()->assertInertia(fn ($page) => $page
            ->component('Website/PartnerDashboard')
            ->where('account.name', 'Shop Owner')
            ->where('notifications', []));
    }

    public function test_signed_in_partners_opening_sign_in_or_sign_up_go_to_the_partner_dashboard(): void
    {
        $partner = User::create(['name' => 'Shop Owner', 'email' => 'merchant@example.test', 'password' => 'SecurePassword123', 'role' => 'merchant']);
        $this->actingAs($partner)->get('/login')->assertRedirect('/partner-dashboard');
        $this->actingAs($partner)->get('/register')->assertRedirect('/partner-dashboard');

        // An account without portal access is signed out and gets the form, to sign in as someone else.
        $rider = User::create(['name' => 'Rider', 'email' => 'rider@example.test', 'password' => 'SecurePassword123', 'role' => 'rider']);
        $this->actingAs($rider)->get('/login')->assertRedirect('/login?signed_out=role_changed');
        $this->get('/login?signed_out=role_changed')->assertOk();
        $suspended = User::create(['name' => 'Closed Shop', 'email' => 'closed@example.test', 'password' => 'SecurePassword123', 'role' => 'merchant', 'status' => 'suspended']);
        $this->actingAs($suspended)->get('/register')->assertRedirect('/login?signed_out=suspended');
    }

    // ------------------------------------------------------------------
    // Sessions end when the RAVU app takes access away
    // ------------------------------------------------------------------

    /** Another website session of the same account, as the database session store keeps it. */
    private function otherSession(User $user): void
    {
        DB::table('sessions')->insert(['id' => 'other-device-'.$user->id, 'user_id' => $user->id, 'ip_address' => '10.0.0.9', 'user_agent' => 'Phone', 'payload' => base64_encode(serialize([])), 'last_activity' => time()]);
    }

    public function test_a_partner_suspended_in_the_admin_console_is_signed_out_everywhere(): void
    {
        config(['session.driver' => 'database']);
        $partner = $this->makeUser(['role' => 'merchant']);
        $bystander = $this->makeUser(['role' => 'merchant']);
        $this->otherSession($partner);
        $this->otherSession($bystander);

        $this->actingAs($partner)->get('/partner-dashboard')->assertOk();

        // The admin console suspends the account (it writes the shared users table).
        DB::table('users')->where('id', $partner->id)->update(['status' => 'suspended']);
        $partner->refresh(); // each request loads the account afresh

        $this->get('/partner-dashboard')
            ->assertRedirect('/login?signed_out=suspended')
            ->assertSessionHasErrors(['email' => EndRevokedSessions::MESSAGES['suspended']]);
        $this->assertGuest();
        $this->assertDatabaseMissing('sessions', ['user_id' => $partner->id]);
        $this->assertDatabaseHas('sessions', ['user_id' => $bystander->id]);
        $this->assertSame('suspended', ActivityLog::firstWhere('action', 'session_ended')?->details['reason'] ?? null);

        // The reason still shows if the flashed message was lost with the session.
        $this->get('/login?signed_out=suspended')->assertInertia(fn ($page) => $page
            ->where('notice', EndRevokedSessions::MESSAGES['suspended']));
        // The account row itself is left as the app wrote it.
        $this->assertSame(1, (int) DB::table('users')->where('id', $partner->id)->value('version'));
    }

    public function test_closed_accounts_and_role_changes_end_the_session_too(): void
    {
        $closed = $this->makeUser(['role' => 'merchant']);
        $this->actingAs($closed)->get('/partner-dashboard')->assertOk();
        DB::table('users')->where('id', $closed->id)->update(['status' => 'closed', 'closed_at' => now()]);
        $closed->refresh(); // each request loads the account afresh
        $this->get('/partner-dashboard')->assertRedirect('/login?signed_out=closed');
        $this->assertGuest();

        $demoted = $this->makeUser(['role' => 'merchant']);
        $this->actingAs($demoted)->get('/partner-dashboard')->assertOk();
        DB::table('users')->where('id', $demoted->id)->update(['role' => 'rider']);
        $demoted->refresh(); // each request loads the account afresh
        $this->getJson('/partner-dashboard')->assertUnauthorized()
            ->assertJson(['message' => EndRevokedSessions::MESSAGES['role_changed']]);
        $this->assertGuest();
    }

    public function test_a_password_changed_elsewhere_ends_this_session(): void
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        $this->actingAs($partner)->get('/partner-dashboard')->assertOk();

        // Reset in the RAVU app, or on another device.
        DB::table('users')->where('id', $partner->id)->update(['password' => Hash::make('A-new-password-2026')]);
        $partner->refresh(); // each request loads the account afresh

        $this->get('/partner-dashboard')->assertRedirect('/login?signed_out=password_changed');
        $this->assertGuest();
    }

    public function test_signing_in_as_another_account_in_the_same_browser_is_not_a_password_change(): void
    {
        $first = $this->makeUser(['role' => 'merchant']);
        $second = $this->makeUser(['role' => 'merchant']);

        $this->actingAs($first)->get('/partner-dashboard')->assertOk();
        $this->actingAs($second)->get('/partner-dashboard')->assertOk();
        $this->assertAuthenticatedAs($second);
    }

    public function test_changing_your_own_password_keeps_you_signed_in(): void
    {
        $admin = $this->makeUser(['role' => 'administrator', 'password' => 'OldPassword123']);
        $this->actingAs($admin)->get('/super-admin')->assertOk();

        $this->put('/super-admin/account/password', [
            'current_password' => 'OldPassword123',
            'password' => 'BrandNewPassword2026',
            'password_confirmation' => 'BrandNewPassword2026',
        ])->assertSessionHasNoErrors();

        $this->get('/super-admin')->assertOk();
        $this->assertAuthenticatedAs($admin);
    }

    public function test_partners_check_a_member_number_and_see_only_what_the_counter_needs(): void
    {
        $partner = User::create(['name' => 'Shop Owner', 'email' => 'merchant@example.test', 'password' => 'SecurePassword123', 'role' => 'merchant']);
        $rider = User::create(['name' => 'Juma Ally Mwakasege', 'email' => 'juma@example.test', 'password' => 'SecurePassword123', 'role' => 'rider', 'phone' => '+255712345678']);
        $lapsed = User::create(['name' => 'Neema', 'email' => 'neema@example.test', 'password' => 'SecurePassword123', 'role' => 'rider']);
        $noPlan = User::create(['name' => 'Baraka Nyerere', 'email' => 'baraka@example.test', 'password' => 'SecurePassword123', 'role' => 'rider']);

        $plan = DB::table('membership_plans')->insertGetId(['code' => 'rider', 'name' => 'Rider', 'annual_amount' => 30000]);
        foreach ([[$rider->id, now()->addMonths(6)], [$lapsed->id, now()->subDay()]] as $i => [$userId, $ends]) {
            $payment = DB::table('payments')->insertGetId(['user_id' => $userId, 'membership_plan_id' => $plan, 'reference' => "PAY-{$i}", 'status' => 'settled', 'amount' => 30000]);
            DB::table('memberships')->insert(['user_id' => $userId, 'membership_plan_id' => $plan, 'payment_id' => $payment, 'starts_at' => now()->subMonths(6), 'ends_at' => $ends, 'status' => 'active']);
        }
        DB::table('driver_profiles')->insert(['user_id' => $rider->id, 'vehicle_type' => 'motorcycle', 'vehicle_plate' => 'MC 482 DKL']);

        $check = fn (string $code) => $this->actingAs($partner)->postJson('/partner/members/verify', ['code' => $code])->assertOk();

        $active = $check(sprintf('ravu-%05d', $rider->id))->assertJson([
            'result' => 'active',
            'code' => sprintf('RAVU-%05d', $rider->id),
            'name' => 'Juma M.',
            'plan' => 'Rider',
            'vehicle' => 'Motorcycle (boda boda)',
            'plate' => '•••• DKL',
        ]);
        $this->assertNotNull($active->json('valid_until'));
        // Nothing else about the member: no phone, email or full name.
        $this->assertSame(['code', 'name', 'plan', 'plate', 'result', 'valid_until', 'vehicle'], collect($active->json())->keys()->sort()->values()->all());
        $check("ravu:member:RAVU-{$lapsed->id}")->assertJson(['result' => 'expired', 'name' => 'Neema']);
        $check("RAVU-{$noPlan->id}")->assertJson(['result' => 'no_membership', 'plan' => null]);

        // A suspended account gets no benefits and shows nothing about the person.
        DB::table('users')->where('id', $lapsed->id)->update(['status' => 'suspended']);
        $check("RAVU-{$lapsed->id}")->assertExactJson(['result' => 'inactive', 'code' => sprintf('RAVU-%05d', $lapsed->id), 'name' => null]);

        // Partner and staff accounts, unknown numbers and nonsense all read as "not found".
        $check("RAVU-{$partner->id}")->assertExactJson(['result' => 'not_found', 'code' => sprintf('RAVU-%05d', $partner->id)]);
        $check('RAVU-99999')->assertJson(['result' => 'not_found']);
        $check('hello')->assertJson(['result' => 'not_found', 'code' => 'HELLO']);

        // Only signed-in, active partners can check members.
        auth()->logout();
        $this->postJson('/partner/members/verify', ['code' => "RAVU-{$rider->id}"])->assertUnauthorized();
        $this->actingAs($rider)->postJson('/partner/members/verify', ['code' => "RAVU-{$rider->id}"])->assertUnauthorized();
    }

    public function test_suspended_merchants_and_other_app_roles_cannot_open_the_portal(): void
    {
        $this->get('/partner-dashboard')->assertRedirect('/login');

        $rider = User::create(['name' => 'Rider', 'email' => 'rider@example.test', 'password' => 'SecurePassword123', 'role' => 'rider']);
        $this->actingAs($rider)->get('/partner-dashboard')->assertRedirect('/login?signed_out=role_changed');
        $this->assertGuest();

        $suspended = User::create(['name' => 'Closed Shop', 'email' => 'closed@example.test', 'password' => 'SecurePassword123', 'role' => 'merchant', 'status' => 'suspended']);
        $this->actingAs($suspended)->get('/partner-dashboard')->assertRedirect('/login?signed_out=suspended');
        $this->assertGuest();
    }

    public function test_a_partner_updates_contact_details_and_a_new_phone_must_be_confirmed_again(): void
    {
        $partner = User::create(['name' => 'Juma', 'email' => 'juma@example.test', 'password' => 'SecurePassword123', 'role' => 'merchant', 'phone' => '+255712345678']);
        $partner->forceFill(['phone_verified_at' => now(), 'whatsapp_opt_in' => true])->save();
        User::create(['name' => 'Other', 'email' => 'other@example.test', 'password' => 'SecurePassword123', 'role' => 'rider', 'phone' => '+255713000000']);

        $this->actingAs($partner)->patch('/partner/account', ['name' => 'Juma Ally', 'phone' => '0713 000 000', 'preferred_communication' => 'email'])
            ->assertSessionHasErrors('phone');

        $this->actingAs($partner)->patch('/partner/account', ['name' => 'Juma Ally', 'phone' => '0754 111 222', 'preferred_communication' => 'email'])
            ->assertSessionHasNoErrors();
        $partner->refresh();
        $this->assertSame('Juma Ally', $partner->name);
        $this->assertSame('+255754111222', $partner->phone);
        $this->assertNull($partner->phone_verified_at);
        $this->assertFalse($partner->whatsapp_opt_in);
        $this->assertSame(3, $partner->version); // created, verified, then updated
    }

    public function test_portal_notifications_are_the_apps_user_notifications(): void
    {
        Notification::fake();
        $partner = User::create(['name' => 'Juma', 'email' => 'juma@example.test', 'password' => 'SecurePassword123', 'role' => 'merchant']);
        $note = UserNotification::create([
            'user_id' => $partner->id, 'type' => 'website.partner',
            'title' => ['en' => 'Welcome', 'sw' => 'Karibu'], 'body' => ['en' => 'Hello', 'sw' => 'Habari'], 'data' => ['url' => '/partner-dashboard'],
        ]);

        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn ($page) => $page
            ->where('notifications.0.data.subject', 'Welcome')
            ->where('notifications.0.read_at', null));
        $this->actingAs($partner)->post("/partner/notifications/{$note->id}/read")->assertRedirect();
        $this->assertNotNull($note->fresh()->read_at);
    }

    public function test_app_administrators_sign_in_as_super_admins_and_inactive_accounts_are_refused(): void
    {
        config(['ravu_app.super_admin_roles' => ['administrator']]);
        $admin = User::create(['name' => 'App Admin', 'email' => 'admin@example.test', 'password' => 'SecurePassword123', 'role' => 'administrator']);
        $admin->forceFill(['email_verified_at' => now()])->save();

        $this->assertTrue($admin->isSuperAdmin());
        $this->post('/login', ['email' => 'admin@example.test', 'password' => 'SecurePassword123'])->assertRedirect('/super-admin')
            ->assertCookie(LoginProfile::COOKIE);

        auth()->logout();
        $rider = User::create(['name' => 'Rider', 'email' => 'rider@example.test', 'password' => 'SecurePassword123', 'role' => 'rider']);
        $this->post('/login', ['email' => 'rider@example.test', 'password' => 'SecurePassword123'])->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->assertNull($rider->fresh()->last_login_at);
    }

    public function test_session_cookies_stay_on_localhost_when_the_live_cookie_domain_is_configured(): void
    {
        $middleware = new LocalSessionCookies;
        $pass = fn () => response('ok');

        foreach (['http://127.0.0.1:8000/register', 'http://localhost:8000/register', 'http://ravu.test/register'] as $url) {
            config(['session.domain' => '.ravultd.com', 'session.secure' => true]);
            $middleware->handle(Request::create($url), $pass);

            $cookie = app('cookie')->make('probe', 'value');
            $this->assertNull(config('session.domain'), $url);
            $this->assertNull($cookie->getDomain(), $url);
            $this->assertFalse($cookie->isSecure(), $url);
        }

        config(['session.domain' => '.ravultd.com', 'session.secure' => true]);
        $middleware->handle(Request::create('https://website.ravultd.com/register'), $pass);
        $this->assertSame('.ravultd.com', config('session.domain'));
        $this->assertTrue(config('session.secure'));
    }

    public function test_visitors_behind_the_hosting_proxy_do_not_share_one_registration_limit(): void
    {
        $attempt = fn (string $visitorIp, string $email, string $peer = '10.0.1.4') => $this
            ->withServerVariables(['REMOTE_ADDR' => $peer])
            ->withHeaders(['CF-Connecting-IP' => $visitorIp])
            ->post('/register/account', ['email' => $email]); // incomplete on purpose: validation fails, the attempt still counts
        $limited = 'Too many registration attempts. Please wait a while and try again.';

        // Twelve different visitors through the same proxy: nobody is blocked.
        foreach (range(1, 12) as $i) {
            $attempt("41.59.0.{$i}", "visitor{$i}@example.test")->assertSessionDoesntHaveErrors(['email' => $limited]);
        }

        // One visitor: ten attempts an hour, then blocked.
        foreach (range(1, 10) as $i) {
            $attempt('41.59.1.1', "same{$i}@example.test")->assertSessionDoesntHaveErrors(['email' => $limited]);
        }
        $attempt('41.59.1.1', 'same11@example.test')->assertSessionHasErrors(['email' => $limited]);

        // One email: five attempts an hour, whatever the IP.
        foreach (range(1, 5) as $i) {
            $attempt("41.59.2.{$i}", 'repeat@example.test');
        }
        $attempt('41.59.2.9', 'repeat@example.test')->assertSessionHasErrors(['email' => $limited]);

        // A request that does not come through the proxy cannot pick its IP with the header.
        $request = Request::create('/register', 'POST', server: ['REMOTE_ADDR' => '197.250.1.1', 'HTTP_CF_CONNECTING_IP' => '1.2.3.4']);
        (new ResolveClientIp)->handle($request, fn () => response('ok'));
        $this->assertNull($request->headers->get('X-Forwarded-For'));

        // The Cloudflare worker's header wins over CF-Connecting-IP (the worker's own address).
        $request = Request::create('/register', 'POST', server: ['REMOTE_ADDR' => '10.0.1.4', 'HTTP_CF_CONNECTING_IP' => '2a06:98c0:3600::103', 'HTTP_CF_ORIGINAL_IP' => '41.59.3.3']);
        (new ResolveClientIp)->handle($request, fn () => response('ok'));
        $this->assertSame('41.59.3.3', $request->headers->get('X-Forwarded-For'));
    }

    public function test_redirects_stay_on_https_behind_the_hosting_proxy(): void
    {
        $viaProxy = fn () => $this->withServerVariables(['REMOTE_ADDR' => '10.0.1.4'])->withHeaders([
            'X-Forwarded-Proto' => 'https', 'X-Forwarded-Port' => '443', 'X-Forwarded-Host' => 'website.ravultd.com',
            'CF-Connecting-IP' => '102.202.74.139',
        ]);

        // A guest is sent to the https login page, never http://.
        $viaProxy()->get('http://website.ravultd.com/partner-dashboard')->assertRedirect('https://website.ravultd.com/login');

        // A partner who signs in is sent to the https dashboard, and the session keeps the visitor's IP.
        Notification::fake();
        $this->registerPartner([
            'business_name' => 'Https Garage', 'category_id' => 'Spare Parts Dealers', 'address' => 'Dar es Salaam',
            'name' => 'Https Owner', 'email' => 'https-owner@example.test', 'phone' => '0754 000 111', 'password' => 'SecurePassword123',
        ])->assertRedirect('/partner-dashboard');
        auth()->logout();

        $viaProxy()->post('http://website.ravultd.com/login', ['email' => 'https-owner@example.test', 'password' => 'SecurePassword123'])
            ->assertRedirect('https://website.ravultd.com/partner-dashboard');
        $this->assertAuthenticated();
        $this->assertTrue(ActivityLog::where('action', 'signed_in')->get()->contains('ip_address', '102.202.74.139'));

        // Without the proxy, a client cannot claim https or another IP with forwarded headers.
        auth()->logout();
        $this->withServerVariables(['REMOTE_ADDR' => '197.250.1.1'])->withHeaders(['X-Forwarded-Proto' => 'https', 'X-Forwarded-For' => '1.2.3.4'])
            ->get('http://website.ravultd.com/partner-dashboard')->assertRedirect('http://website.ravultd.com/login');
    }
}
