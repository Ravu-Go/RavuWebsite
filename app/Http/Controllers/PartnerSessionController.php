<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\User;
use App\Services\UserSessions;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Ending partner sign-in sessions: a partner on their own devices, and staff on any partner
 * account (a lost phone, a shared login, an account being suspended).
 */
class PartnerSessionController extends Controller
{
    public function __construct(private readonly UserSessions $sessions) {}

    /** Partner: sign out one of their own devices. */
    public function destroy(Request $request, string $key): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $device = collect($this->sessions->forUser($user))->firstWhere('key', $key);

        if ($device && $device['key'] === $this->currentKey($request, $user)) {
            return back()->with('error', 'That is this device. Use Sign out to leave it.');
        }

        abort_unless($this->sessions->end($user, $key), 404);
        ActivityLog::record('auth', 'sessions_ended', ['scope' => 'one', 'device' => $device['device'] ?? null], $user, $user);

        return back()->with('success', 'That device is signed out.');
    }

    /** Partner: sign out every device except this one. */
    public function destroyOthers(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $count = $this->sessions->endAll($user, $request->session()->getId());
        ActivityLog::record('auth', 'sessions_ended', ['scope' => 'others', 'count' => $count], $user, $user);

        return back()->with('success', $count === 1 ? '1 other device is signed out.' : "{$count} other devices are signed out.");
    }

    /** Staff: sign a partner out of every device. Only partner accounts can be targeted here. */
    public function destroyForPartner(int $partner): RedirectResponse
    {
        $user = User::query()->withPortalRole(['partner'])->findOrFail($partner);
        $count = $this->sessions->endAll($user);
        ActivityLog::record('auth', 'partner_sessions_ended', ['email' => $user->email, 'count' => $count], $user);

        return back()->with('success', "{$user->name} is signed out of every device.");
    }

    private function currentKey(Request $request, User $user): ?string
    {
        return collect($this->sessions->forUser($user, $request->session()->getId()))->firstWhere('current', true)['key'] ?? null;
    }
}
