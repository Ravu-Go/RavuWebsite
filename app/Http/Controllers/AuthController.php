<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\User;
use App\Services\RavuApp\AppDatabase;
use App\Services\SignupCodeSender;
use App\Support\LoginProfile;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Auth\Events\Registered;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

class AuthController extends Controller
{
    public function showLogin(Request $request): Response|RedirectResponse
    {
        if ($home = $this->portalHomeForSignedInUser($request)) {
            return redirect()->to($home);
        }

        // Reasons passed in the URL: from a failed Google sign-in, or from the edge worker
        // when the server could not finish a sign-in request.
        $notice = match (true) {
            $request->query('notice') === 'unavailable' => 'Sign-in could not be completed right now. Please try again shortly.',
            $request->has('signed_out') => \App\Http\Middleware\EndRevokedSessions::MESSAGES[(string) $request->query('signed_out')] ?? null,
            default => \App\Http\Controllers\GoogleAuthController::FAILURES[(string) $request->query('google')] ?? null,
        };

        return Inertia::render('Website/Login', [...$this->authPageProps($request), 'status' => session('status'), 'notice' => $notice]);
    }

    /**
     * Where an already signed-in partner or super admin belongs: their portal, not the sign-in
     * or sign-up form. Null for guests and for accounts that cannot open a portal, who still
     * see the form (and can sign in as someone else).
     */
    private function portalHomeForSignedInUser(Request $request): ?string
    {
        /** @var User|null $user */
        $user = $request->user();
        if (! $user || ! $user->isActiveAccount()) {
            return null;
        }

        $role = $user->portalRole();

        return in_array($role, ['partner', 'super_admin'], true) ? LoginProfile::homeFor($role) : null;
    }

    public function login(Request $request): SymfonyResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $credentials['email'] = strtolower(trim($credentials['email']));

        // Check the password first, then portal access, and only then start a session, so an
        // account without access is recorded as "denied" rather than a sign-in followed by a sign-out.
        if (! Auth::validate($credentials)) {
            event(new Failed('web', Auth::getLastAttempted(), $credentials));
            throw ValidationException::withMessages(['email' => 'These credentials do not match our records.']);
        }

        /** @var User $user */
        $user = Auth::getLastAttempted();
        $role = $user->portalRole();

        if (! $user->isActiveAccount()) {
            ActivityLog::record('auth', 'sign_in_denied', ['email' => $user->email, 'reason' => 'Account is not active'], user: $user);
            throw ValidationException::withMessages(['email' => 'This account is not active. Contact RAVU support.']);
        }

        if (! in_array($role, ['partner', 'super_admin'], true)) {
            ActivityLog::record('auth', 'sign_in_denied', ['email' => $user->email, 'reason' => 'No partner portal access'], user: $user);
            throw ValidationException::withMessages(['email' => 'This account does not have RAVU Partner Portal access.']);
        }

        Auth::login($user, $request->boolean('remember'));
        $request->session()->regenerate();
        LoginProfile::capture($request, $user, 'password');

        return redirect()->to(LoginProfile::homeFor($role))->with('success', 'Welcome back to the RAVU Partner Portal.');
    }

    /*
    |--------------------------------------------------------------------------
    | Partner sign-up
    |--------------------------------------------------------------------------
    | 1. Account: email, phone and password. A 6-digit code goes to WhatsApp or email.
    | 2. Verify: the partner enters the code.
    | 3. Business: business details; only then are the user and partner records created.
    | Steps 1-2 live in the session, so an abandoned sign-up leaves no account behind.
    */

    private const SIGNUP_KEY = 'partner_signup';

    private const CODE_TTL_MINUTES = 10;

    private const MAX_CODE_ATTEMPTS = 5;

    private const MAX_CODE_SENDS = 5;

    private const RESEND_COOLDOWN_SECONDS = 60;

    public function showRegister(Request $request, SignupCodeSender $sender): Response|RedirectResponse
    {
        if ($home = $this->portalHomeForSignedInUser($request)) {
            return redirect()->to($home);
        }

        return Inertia::render('Website/Register', [
            ...$this->authPageProps($request, $sender),
            'notice' => \App\Http\Controllers\GoogleAuthController::FAILURES[(string) $request->query('google')] ?? null,
        ]);
    }

    /**
     * Sign in, sign up and forgot password are one chained page (three cards), so each of
     * the three routes sends what every card needs. Route-specific notes (status, notice)
     * are added by the route itself.
     */
    private function authPageProps(Request $request, ?SignupCodeSender $sender = null): array
    {
        $sender ??= app(SignupCodeSender::class);
        $signup = $request->session()->get(self::SIGNUP_KEY);

        return [
            'policyLinks' => [
                'terms' => config('partner.terms_url', '#terms'),
                'privacy' => config('partner.privacy_url', '#privacy'),
            ],
            'channels' => $sender->channels(),
            'signup' => $signup ? [
                'step' => 'verify',
                'email' => $signup['email'],
                'phone' => $signup['phone'],
                'channel' => $signup['channel'],
                'destination' => $signup['channel'] === 'whatsapp' ? $this->maskPhone($signup['phone']) : $this->maskEmail($signup['email']),
                'resendIn' => max(0, ($signup['sent_at'] + self::RESEND_COOLDOWN_SECONDS) - now()->timestamp),
            ] : ['step' => 'account'],
        ];
    }

    /** Step 1: check the account details and send the first code. */
    public function startSignup(Request $request, SignupCodeSender $sender): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255'],
            'phone' => ['required', 'string', 'max:50'],
            'password' => ['required', 'string', PasswordRule::min(8)],
            'channel' => ['required', 'in:'.implode(',', $sender->channels())],
            'terms' => ['accepted'],
        ], [
            'terms.accepted' => 'Accept the Terms and Privacy Policy to continue.',
            'channel.in' => 'Choose where to send your code.',
        ]);

        $email = strtolower(trim($validated['email']));
        $phone = $this->appPhone($validated['phone']);

        $errors = [];
        if (! $phone) {
            $errors['phone'] = 'Enter a Tanzanian mobile number, e.g. 0712 345 678.';
        } elseif (User::where('phone', $phone)->exists()) {
            $errors['phone'] = 'This phone number already has a RAVU account. Sign in, or use another number.';
        }
        if (User::whereRaw('LOWER(email) = ?', [$email])->exists()) {
            $errors['email'] = 'This email already has a RAVU account. Sign in instead.';
        }
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }

        $signup = [
            'name' => trim($validated['name']),
            'email' => $email,
            'phone' => $phone,
            'password' => Hash::make($validated['password']),
            'channel' => $validated['channel'],
            'terms_accepted_at' => now(),
            'sends' => 0,
            'sent_at' => 0,
        ];

        $signup = $this->issueCode($request, $sender, $signup, $signup['channel'] === 'whatsapp' ? 'phone' : 'email');
        ActivityLog::record('auth', 'signup_code_sent', ['email' => $email, 'channel' => $signup['channel']]);

        return redirect()->route('register');
    }

    /** Step 2: check the code. */
    public function verifySignup(Request $request): RedirectResponse
    {
        $signup = $this->pendingSignup($request);
        $code = preg_replace('/\D+/', '', (string) $request->input('code'));

        if (strlen($code) !== 6) {
            throw ValidationException::withMessages(['code' => 'Enter the 6-digit code.']);
        }
        if (($signup['attempts'] ?? 0) >= self::MAX_CODE_ATTEMPTS) {
            throw ValidationException::withMessages(['code' => 'Too many wrong codes. Send a new code.']);
        }
        if (now()->timestamp > $signup['expires_at']) {
            throw ValidationException::withMessages(['code' => 'This code has expired. Send a new code.']);
        }

        if (! hash_equals($signup['code_hash'], $this->hashCode($code))) {
            $signup['attempts'] = ($signup['attempts'] ?? 0) + 1;
            $request->session()->put(self::SIGNUP_KEY, $signup);
            $left = self::MAX_CODE_ATTEMPTS - $signup['attempts'];

            throw ValidationException::withMessages(['code' => $left > 0
                ? "That code is not right. {$left} ".($left === 1 ? 'try' : 'tries').' left.'
                : 'Too many wrong codes. Send a new code.']);
        }

        // Someone may have registered the same email or phone since step 1.
        if (User::whereRaw('LOWER(email) = ?', [$signup['email']])->exists() || User::where('phone', $signup['phone'])->exists()) {
            $request->session()->forget(self::SIGNUP_KEY);

            return redirect()->route('register')->withErrors(['email' => 'This email or phone number already has a RAVU account. Sign in instead.']);
        }

        $now = now();
        $user = new User;
        $user->forceFill([
            'name' => $signup['name'],
            'email' => $signup['email'],
            'phone' => $signup['phone'],
            'password' => $signup['password'],
            'role' => config('ravu_app.partner_role', 'merchant'),
            'status' => 'active',
            // The code proved they own this inbox or WhatsApp number.
            'email_verified_at' => $signup['channel'] === 'email' ? $now : null,
            'phone_verified_at' => $signup['channel'] === 'whatsapp' ? $now : null,
            'whatsapp_opt_in' => $signup['channel'] === 'whatsapp',
        ])->save();
        $request->session()->forget(self::SIGNUP_KEY);

        ActivityLog::record('auth', 'partner_registered', ['email' => $user->email, 'channel' => $signup['channel']], $user, $user);
        event(new Registered($user));
        Auth::login($user);
        $request->session()->regenerate();
        LoginProfile::capture($request, $user, 'password');

        return redirect()->to('/partner-dashboard')->with('success', 'Partner account created. Welcome to RAVU.');
    }

    /** Send a new code, optionally to the other channel. */
    public function resendSignupCode(Request $request, SignupCodeSender $sender): RedirectResponse
    {
        $signup = $this->pendingSignup($request);
        $channel = $request->input('channel', $signup['channel']);

        if (! in_array($channel, $sender->channels(), true)) {
            throw ValidationException::withMessages(['code' => 'That option is not available. Use email instead.']);
        }
        $wait = ($signup['sent_at'] + self::RESEND_COOLDOWN_SECONDS) - now()->timestamp;
        if ($wait > 0) {
            throw ValidationException::withMessages(['code' => "Wait {$wait} seconds before sending another code."]);
        }

        $signup['channel'] = $channel;
        $this->issueCode($request, $sender, $signup, 'code');

        return redirect()->route('register')->with('success', 'A new code is on its way.');
    }

    /** Go back to step 1 to change the email, phone or password. */
    public function restartSignup(Request $request): RedirectResponse
    {
        $request->session()->forget(self::SIGNUP_KEY);

        return redirect()->route('register');
    }

    /** The sign-up in progress, or back to step 1 when there is none. */
    private function pendingSignup(Request $request): array
    {
        $signup = $request->session()->get(self::SIGNUP_KEY);
        if (! $signup) {
            throw ValidationException::withMessages(['email' => 'Your sign-up session expired. Start again.'])->redirectTo(route('register'));
        }

        return $signup;
    }

    /** Generate, store and send a fresh code. Errors are reported on $errorField. */
    private function issueCode(Request $request, SignupCodeSender $sender, array $signup, string $errorField): array
    {
        if (($signup['sends'] ?? 0) >= self::MAX_CODE_SENDS) {
            throw ValidationException::withMessages([$errorField => 'Too many codes sent. Wait an hour and start again.']);
        }

        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);

        if (! $sender->send($signup['channel'], $signup['email'], $signup['phone'], $code)) {
            throw ValidationException::withMessages([$errorField => $signup['channel'] === 'whatsapp'
                ? 'We could not send a WhatsApp code to that number. Check it, or get the code by email.'
                : 'We could not send the email. Check the address and try again.']);
        }

        $signup['code_hash'] = $this->hashCode($code);
        $signup['expires_at'] = now()->addMinutes(self::CODE_TTL_MINUTES)->timestamp;
        $signup['attempts'] = 0;
        $signup['sends'] = ($signup['sends'] ?? 0) + 1;
        $signup['sent_at'] = now()->timestamp;
        $request->session()->put(self::SIGNUP_KEY, $signup);

        return $signup;
    }

    private function hashCode(string $code): string
    {
        return hash_hmac('sha256', $code, (string) config('app.key'));
    }

    private function maskEmail(string $email): string
    {
        [$local, $domain] = array_pad(explode('@', $email, 2), 2, '');

        return Str::substr($local, 0, 2).str_repeat('•', max(1, Str::length($local) - 2)).'@'.$domain;
    }

    private function maskPhone(string $phone): string
    {
        $digits = preg_replace('/\D+/', '', $phone);

        return '+'.Str::substr($digits, 0, 3).' ••• ••• '.Str::substr($digits, -3);
    }

    public function showForgotPassword(Request $request): Response
    {
        return Inertia::render('Website/ForgotPassword', [...$this->authPageProps($request), 'status' => session('status')]);
    }

    public function sendResetLink(Request $request): RedirectResponse
    {
        $request->validate(['email' => ['required', 'email']]);
        $email = strtolower(trim($request->string('email')->toString()));
        $status = Password::sendResetLink(['email' => $email]);
        ActivityLog::record('auth', 'password_reset_requested', [
            'email' => $email,
            'outcome' => $status === Password::RESET_LINK_SENT ? 'Link sent' : __($status),
        ], user: User::whereRaw('LOWER(email) = ?', [$email])->first());

        if ($status !== Password::RESET_LINK_SENT) {
            throw ValidationException::withMessages(['email' => __($status)]);
        }

        return back()->with('status', __($status));
    }

    public function showResetPassword(Request $request, string $token): Response
    {
        return Inertia::render('Website/ResetPassword', [
            'email' => $request->query('email'),
            'token' => $token,
        ]);
    }

    public function resetPassword(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'token' => ['required'],
            'email' => ['required', 'email'],
            'password' => ['required', 'confirmed', PasswordRule::min(12)->letters()->numbers()],
        ]);

        $status = Password::reset($validated, function (User $user, string $password) {
            $user->forceFill([
                'password' => Hash::make($password),
                'remember_token' => Str::random(60),
            ])->save();
            event(new PasswordReset($user));
        });

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages(['email' => __($status)]);
        }

        return redirect()->route('login')->with('status', __($status));
    }

    public function logout(Request $request): RedirectResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/login')->with('success', 'You have been signed out.');
    }

    public function forgetProfile(): RedirectResponse
    {
        LoginProfile::forget();

        return redirect('/login');
    }

    /** The RAVU app stores phones as E.164 (+255…); other numbers are kept as typed outside shared mode. */
    private function appPhone(string $value): ?string
    {
        return AppDatabase::phone($value);
    }
}
