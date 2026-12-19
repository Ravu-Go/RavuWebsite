<?php

namespace App\Http\Controllers;

use App\Models\PartnerBusiness;
use App\Models\User;
use App\Services\PartnerDeletion;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

/**
 * A partner deleting their business, or their whole account, from the portal. Each needs the
 * partner to type a name back (the business name, or their email) so it can't happen by a slip.
 */
class PartnerDeletionController extends Controller
{
    public function destroyBusiness(Request $request, PartnerDeletion $deletion): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $business = PartnerBusiness::ownedBy($user);
        if (! $business) {
            throw ValidationException::withMessages(['confirm_name' => 'There is no business to delete.']);
        }
        if ($business->status === 'suspended') {
            // A suspension stays until RAVU lifts it; deleting must not become a way round it.
            throw ValidationException::withMessages(['confirm_name' => 'This business is suspended. Contact RAVU to close it.']);
        }

        $typed = (string) $request->validate(['confirm_name' => ['required', 'string', 'max:200']])['confirm_name'];
        if (! self::matches($typed, $business->name)) {
            throw ValidationException::withMessages(['confirm_name' => 'Type the business name exactly as shown to confirm.']);
        }

        $deletion->deleteBusiness($business, $user);

        return redirect()->route('partner-dashboard')->with('success', "{$business->name} was deleted.");
    }

    public function destroyAccount(Request $request, PartnerDeletion $deletion): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $expected = $user->email ?: 'DELETE';
        $typed = (string) $request->validate(['confirm' => ['required', 'string', 'max:255']])['confirm'];
        if (! self::matches($typed, $expected)) {
            throw ValidationException::withMessages(['confirm' => $user->email ? 'Type your email address exactly as shown to confirm.' : 'Type DELETE to confirm.']);
        }

        $deletion->deleteAccount($user);

        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/login')->with('success', 'Your RAVU partner account was deleted and you were signed out.');
    }

    /** Case and surrounding spaces don't matter; everything else must match. */
    private static function matches(string $typed, string $expected): bool
    {
        return mb_strtolower(trim($typed)) === mb_strtolower(trim($expected));
    }
}
