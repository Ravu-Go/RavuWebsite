<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\RavuApp\AppDatabase;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * The partner portal. A partner is a RAVU app account with the merchant role
 * (config ravu_app.partner_role); the portal shows the account and its notifications.
 */
class PartnerPortalController extends Controller
{
    public function index(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();

        return Inertia::render('Website/PartnerDashboard', [
            'account' => [
                'name' => $user->name,
                'email' => $user->email,
                'email_verified' => $user->hasVerifiedEmail(),
                'phone' => $user->phone,
                'phone_verified' => $user->phone_verified_at !== null,
                'preferred_communication' => $user->preferred_communication,
                'status' => $user->getAttributeFromArray('status') ?? 'active',
                'member_since' => $user->created_at?->toIso8601String(),
            ],
            'notifications' => $user->notifications()->limit(20)->get()->map(fn (UserNotification $notification) => [
                'id' => $notification->id,
                'data' => $notification->portalData(),
                'read_at' => $notification->read_at?->toIso8601String(),
                'created_at' => $notification->created_at?->toIso8601String(),
            ]),
            'support' => [
                'whatsapp' => config('site_content.support_whatsapp'),
            ],
        ]);
    }

    public function saveAccount(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'max:50'],
            'preferred_communication' => ['required', 'in:email,whatsapp'],
        ]);

        $phone = AppDatabase::phone($data['phone']);
        if (! $phone) {
            throw ValidationException::withMessages(['phone' => 'Enter a Tanzanian mobile number, e.g. 0712 345 678.']);
        }
        if (User::where('phone', $phone)->whereKeyNot($user->id)->exists()) {
            throw ValidationException::withMessages(['phone' => 'This phone number belongs to another RAVU account.']);
        }

        $user->fill(['name' => trim($data['name']), 'preferred_communication' => $data['preferred_communication']]);
        if ($phone !== $user->phone) {
            // A new number has to be confirmed again in the app.
            $user->forceFill(['phone' => $phone, 'phone_verified_at' => null]);
        }
        $changed = array_keys($user->getDirty());
        $user->save();
        if ($changed) {
            ActivityLog::record('partner', 'partner_contact_updated', ['changed' => $changed], $user);
        }

        return back()->with('success', 'Account details updated.');
    }

    public function markNotificationRead(Request $request, string $notification): RedirectResponse
    {
        $request->user()->notifications()->whereKey($notification)->firstOrFail()->markAsRead();

        return back();
    }
}
