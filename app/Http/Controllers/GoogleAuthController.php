<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\LoginProfile;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

/**
 * Google OAuth 2.0 / OpenID Connect sign-in for Partners and Super Admins.
 */
class GoogleAuthController extends Controller
{
    private const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';

    private const TOKEN_URL = 'https://oauth2.googleapis.com/token';

    private const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

    /** Whether this round trip started on the sign-up page. */
    private bool $signup = false;

    /**
     * Send the user to Google's consent screen.
     */
    public function redirect(Request $request): RedirectResponse
    {
        $clientId = config('services.google.client_id');

        $signup = $request->query('intent') === 'signup';

        if (! $clientId || ! config('services.google.client_secret')) {
            return redirect($signup ? '/register' : '/login')->withErrors([
                'email' => 'Google sign-in is not configured yet. Please use your email and password.',
            ]);
        }

        // Google only accepts callback URLs registered in Google Cloud Console, so the whole
        // sign-in runs on the one canonical host. Someone who opened the site on another host
        // (127.0.0.1 vs localhost, www vs bare domain) is moved there first, so the session
        // holding the OAuth state lives on the same host Google sends them back to.
        if ($canonical = $this->canonicalUrlFor($request)) {
            return redirect()->away($canonical);
        }

        // "signup" lets the callback create a partner account for a new Google email; a plain
        // sign-in never creates one. Kept in the session with the state, never taken from Google.
        $state = Str::random(40);
        $request->session()->put('google_oauth_state', $state);
        $request->session()->put('google_oauth_intent', $signup ? 'signup' : 'login');

        $params = [
            'client_id' => $clientId,
            'redirect_uri' => $this->redirectUri($request),
            'response_type' => 'code',
            'scope' => 'openid email profile',
            'state' => $state,
            'access_type' => 'online',
            'include_granted_scopes' => 'true',
        ];

        // Pre-select the remembered account; otherwise let the user choose.
        $hint = $request->query('login_hint') ?: LoginProfile::read($request)['email'] ?? null;
        if ($hint && filter_var($hint, FILTER_VALIDATE_EMAIL)) {
            $params['login_hint'] = $hint;
        } else {
            $params['prompt'] = 'select_account';
        }

        return redirect()->away(self::AUTH_URL.'?'.http_build_query($params));
    }

    /**
     * Handle Google's redirect back to the app.
     */
    public function callback(Request $request): RedirectResponse
    {
        $expectedState = $request->session()->pull('google_oauth_state');
        $this->signup = $request->session()->pull('google_oauth_intent') === 'signup';

        if ($request->filled('error')) {
            return $this->fail($request->query('error') === 'access_denied' ? 'cancelled' : 'failed');
        }

        if (! $expectedState || ! hash_equals($expectedState, (string) $request->query('state'))) {
            return $this->fail('expired');
        }

        if (! $request->filled('code')) {
            return $this->fail('no_code');
        }

        try {
            $token = Http::asForm()->timeout(15)->post(self::TOKEN_URL, [
                'code' => $request->query('code'),
                'client_id' => config('services.google.client_id'),
                'client_secret' => config('services.google.client_secret'),
                'redirect_uri' => $this->redirectUri($request),
                'grant_type' => 'authorization_code',
            ]);

            if ($token->failed() || ! $token->json('access_token')) {
                report(new \RuntimeException('Google token exchange failed: '.$token->body()));

                return $this->fail('verify');
            }

            $profile = Http::withToken($token->json('access_token'))
                ->timeout(15)
                ->get(self::USERINFO_URL);

            if ($profile->failed()) {
                return $this->fail('profile');
            }
        } catch (Throwable $e) {
            report($e);

            return $this->fail('unreachable');
        }

        $googleId = (string) $profile->json('sub');
        $email = strtolower((string) $profile->json('email'));
        $name = (string) ($profile->json('name') ?: $email);

        if (! $googleId || ! $email || ! $profile->json('email_verified')) {
            return $this->fail('unverified', $email);
        }

        try {
            return $this->signIn($request, $email, $name);
        } catch (Throwable $e) {
            report($e); // e.g. the app database or session store is unreachable

            return $this->fail('error', $email);
        }
    }

    private function signIn(Request $request, string $email, string $name): RedirectResponse
    {
        // RAVU accounts are matched by their (Google-verified) email address.
        $user = User::whereRaw('LOWER(email) = ?', [$email])->first();

        if (! $user && $this->signup) {
            $user = $this->createPartner($request, $email, $name);
        }

        if (! $user) {
            return $this->fail('no_account', $email);
        }

        $role = $user->portalRole();
        if (! $user->isActiveAccount() || ! in_array($role, ['partner', 'super_admin'], true)) {
            return $this->fail('no_access', $email, $user, 'sign_in_denied');
        }

        if (! $user->email_verified_at) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }
        Auth::login($user, true);

        $request->session()->regenerate();
        LoginProfile::capture($request, $user, 'google');

        $destination = LoginProfile::homeFor($role);

        return redirect()->to($destination)->with('success', match (true) {
            $user->wasRecentlyCreated => 'Partner account created with Google. Add your phone number so RAVU can reach you.',
            $role === 'super_admin' => 'Signed in with Google. Welcome back, Super Admin!',
            default => 'Signed in with Google. Welcome back to your RAVU Partner Portal!',
        });
    }

    /**
     * A new partner account in the app's users table for a Google-verified email. Google
     * vouches for the email, so it is verified; the phone is added later in the portal. The
     * password is random and unknown: the partner signs in with Google, or sets one with
     * "Forgot password".
     */
    private function createPartner(Request $request, string $email, string $name): User
    {
        $user = new User;
        $user->forceFill([
            'name' => Str::limit(trim($name) !== '' && $name !== $email ? trim($name) : Str::before($email, '@'), 255, ''),
            'email' => $email,
            'password' => Str::password(40),
            'role' => config('ravu_app.partner_role', 'merchant'),
            'status' => 'active',
            'email_verified_at' => now(),
            'whatsapp_opt_in' => false,
        ])->save();

        \App\Models\ActivityLog::record('auth', 'partner_registered', ['email' => $email, 'channel' => 'google'], $user, $user);
        event(new \Illuminate\Auth\Events\Registered($user));

        return $user;
    }

    /**
     * The exact callback URL sent to Google: GOOGLE_REDIRECT_URI if it is absolute,
     * otherwise that path on APP_URL. Never derived from the incoming request, so it
     * always matches what is registered in Google Cloud Console.
     */
    private function redirectUri(?Request $request = null): string
    {
        $uri = (string) config('services.google.redirect');

        if (Str::startsWith($uri, ['http://', 'https://'])) {
            return $uri;
        }

        return rtrim((string) config('app.url'), '/').'/'.ltrim($uri, '/');
    }

    /** The same URL on the callback's host, when the request arrived on a different host. */
    private function canonicalUrlFor(Request $request): ?string
    {
        $callback = parse_url($this->redirectUri($request));
        if (empty($callback['host'])) {
            return null;
        }

        $host = $callback['host'].(isset($callback['port']) ? ':'.$callback['port'] : '');
        if (strcasecmp($host, $request->getHttpHost()) === 0) {
            return null;
        }

        return ($callback['scheme'] ?? 'https').'://'.$host.$request->getRequestUri();
    }

    /** Messages for each failure, shown on the sign-in page (see AuthController::showLogin). */
    public const FAILURES = [
        'cancelled' => 'Google sign-in was cancelled.',
        'failed' => 'Google sign-in failed. Please try again.',
        'expired' => 'Your Google sign-in session expired before Google sent you back. Please try again.',
        'no_code' => 'Google did not return an authorization code. Please try again.',
        'verify' => 'Could not verify your Google account. Please try again.',
        'profile' => 'Could not read your Google profile. Please try again.',
        'unreachable' => 'Unable to reach Google right now. Please use your email and password.',
        'unverified' => 'Your Google account email is not verified.',
        'no_account' => 'No RAVU partner account uses this Google email. Sign up with Google first.',
        'no_access' => 'This Google email belongs to a RAVU account that cannot open the Partner Portal.',
        'error' => 'Google sign-in could not be completed right now. Please try again or use your email and password.',
    ];

    /**
     * Back to the sign-in page with the reason. The reason also travels in the URL, so it is
     * shown even when the session (and with it the flashed error) did not survive the trip.
     */
    private function fail(string $reason, ?string $email = null, ?User $user = null, string $action = 'sign_in_failed'): RedirectResponse
    {
        $message = self::FAILURES[$reason];

        try {
            \App\Models\ActivityLog::record('auth', $action, ['method' => 'google', 'email' => $email, 'reason' => $message], user: $user);
        } catch (Throwable $e) {
            report($e);
        }

        return redirect(($this->signup ? '/register' : '/login').'?google='.$reason)->withErrors(['email' => $message]);
    }
}
