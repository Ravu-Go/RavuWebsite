<?php

namespace App\Http\Middleware;

use App\Models\ActivityLog;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Ends a signed-in visitor's sessions as soon as the RAVU app takes their access away.
 *
 * The RAVU app ends access by revoking the account's app tokens when staff suspend or close
 * an account, change its role, or its password changes. The website never sees those tokens,
 * so it reads the same changes from the shared users table on every request: the account's
 * status, its role, and its password. When one of them no longer allows this session, every
 * website session of the account is deleted (not only this one) and the visitor is sent to
 * the sign-in page with the reason.
 *
 * The account row is never written to here: the app owns it, and a write would move its
 * version number under the admin console.
 */
class EndRevokedSessions
{
    /** Session key for a fingerprint of the password the session was signed in with. */
    public const PASSWORD_KEY = 'portal_password_fingerprint';

    /** Session key for the Unix time of this session's last request, for the idle timeout. */
    public const IDLE_KEY = 'portal_idle_last_seen';

    /** Reasons that end every session of the account, not just this one. */
    private const ACCOUNT_LOST = ['suspended', 'closed', 'inactive', 'role_changed'];

    public const MESSAGES = [
        'suspended' => 'Your RAVU account has been suspended, so you were signed out. Contact RAVU support if you think this is a mistake.',
        'closed' => 'This RAVU account has been closed, so you were signed out.',
        'inactive' => 'This RAVU account can no longer sign in, so you were signed out. Contact RAVU support.',
        'role_changed' => 'This account no longer has access to the RAVU portals, so you were signed out.',
        'password_changed' => 'Your password was changed, so you were signed out here. Sign in with your new password.',
        'idle' => 'You were signed out after a period of inactivity. Please sign in again.',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user instanceof User && ($reason = $this->revokedReason($request, $user))) {
            return $this->end($request, $user, $reason);
        }

        if ($user instanceof User && $this->idleTimedOut($request, $user)) {
            return $this->end($request, $user, 'idle');
        }

        $response = $next($request);

        // Remember the password this session runs on (after the request, so a password
        // changed by this very request keeps this session and ends the others).
        if (($current = $request->user()) instanceof User && $request->hasSession()) {
            $request->session()->put(self::PASSWORD_KEY, self::fingerprint($current));

            // Stamp this request's time so the next one can measure how long the visitor was away.
            // The portals ping the keep-alive route while the visitor is using the page, so the
            // stamp only goes stale once they stop.
            $minutes = self::idleMinutes($current);
            if ($minutes > 0) {
                $request->session()->put(self::IDLE_KEY, now()->timestamp);
                $response->headers->set('X-Session-Expires-In', (string) ($minutes * 60));
            }
        }

        return $response;
    }

    /**
     * Minutes without activity after which this account's session ends: the partner limit for
     * partners, the Super Admin limit for Super Admins, and never for anyone else. 0 disables it.
     */
    public static function idleMinutes(User $user): int
    {
        $minutes = match ($user->portalRole()) {
            'partner' => (int) config('partner.idle_minutes', 10),
            'super_admin' => (int) config('session.super_admin_idle_minutes', 30),
            default => 0,
        };

        return max(0, $minutes);
    }

    /**
     * Whether the session has been idle past the account's limit. The first request after
     * sign-in has no stamp yet, so it is never counted as idle.
     */
    private function idleTimedOut(Request $request, User $user): bool
    {
        $minutes = self::idleMinutes($user);
        if ($minutes <= 0 || ! $request->hasSession()) {
            return false;
        }

        $lastSeen = $request->session()->get(self::IDLE_KEY);

        return is_int($lastSeen) && (now()->timestamp - $lastSeen) >= $minutes * 60;
    }

    private function revokedReason(Request $request, User $user): ?string
    {
        $status = $user->getAttributes()['status'] ?? null;

        if (($user->getAttributes()['closed_at'] ?? null) !== null || $status === 'closed') {
            return 'closed';
        }
        if ($status === 'suspended') {
            return 'suspended';
        }
        if (! $user->isActiveAccount()) {
            return 'inactive';
        }
        if (! in_array($user->portalRole(), ['partner', 'super_admin'], true)) {
            return 'role_changed';
        }

        // Only a fingerprint taken for this same account counts: a session that now holds a
        // different account (signed in as someone else) simply starts a new fingerprint.
        $signedInWith = $request->hasSession() ? $request->session()->get(self::PASSWORD_KEY) : null;
        $current = self::fingerprint($user);
        if (is_string($signedInWith) && str_starts_with($signedInWith, $user->getAuthIdentifier().':')
            && ! hash_equals($signedInWith, $current)) {
            return 'password_changed';
        }

        return null;
    }

    private function end(Request $request, User $user, string $reason): Response
    {
        try {
            ActivityLog::record('auth', 'session_ended', ['reason' => $reason, 'email' => $user->email], user: $user);
        } catch (Throwable $e) {
            report($e);
        }

        // A lost account ends every session at once. A changed password or an idle timeout ends
        // only this one; the account's other sessions each see a change on their next request.
        if (in_array($reason, self::ACCOUNT_LOST, true)) {
            $this->deleteSessions($user);
        }

        // Signs this browser out and forgets its remember-me cookie without saving the account.
        Auth::guard('web')->logoutCurrentDevice();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        $message = self::MESSAGES[$reason];

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['message' => $message], 401);
        }

        return redirect('/login?signed_out='.$reason)->withErrors(['email' => $message]);
    }

    /** Every website session of the account, from the session store the website uses. */
    private function deleteSessions(User $user): void
    {
        if (config('session.driver') !== 'database') {
            return;
        }

        try {
            DB::connection(config('session.connection'))
                ->table(config('session.table', 'sessions'))
                ->where('user_id', $user->getAuthIdentifier())
                ->delete();
        } catch (Throwable $e) {
            report($e);
        }
    }

    /** "<account id>:<keyed hash of the stored password hash>": changes whenever the password does. */
    public static function fingerprint(User $user): string
    {
        return $user->getAuthIdentifier().':'.hash_hmac('sha256', (string) $user->getAuthPassword(), (string) config('app.key'));
    }
}
