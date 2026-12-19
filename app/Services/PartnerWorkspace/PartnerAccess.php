<?php

namespace App\Services\PartnerWorkspace;

use App\Models\PartnerBusiness;
use App\Models\User;

/**
 * Who may do what in a partner business's workspace, checked on the server for every request.
 *
 * The business owner (shops.owner_id) holds every permission at every branch. Team members get the
 * permissions and branches their role grants (see PartnerTeam). A user never reaches another business:
 * every query in the workspace is scoped to the business this class returns.
 */
class PartnerAccess
{
    public const PERMISSIONS = [
        'products.view' => 'View products and services',
        'products.create' => 'Add products and services',
        'products.update' => 'Edit and archive products and services',
        'orders.view' => 'View orders and transactions',
        'orders.accept' => 'Accept or reject orders',
        'orders.complete' => 'Progress and complete orders',
        'bookings.confirm' => 'Confirm, reschedule and complete bookings',
        'bookings.quotation' => 'Send quotations',
        'payments.record' => 'Record payments',
        'returns.manage' => 'Decide returns and refunds',
        'reviews.respond' => 'Respond to and report reviews',
        'customers.view' => 'View customers',
        'benefits.redeem' => 'Check members and record redemptions',
        'benefits.manage' => 'Create and change member benefits',
        'branches.manage' => 'Manage branches',
        'reports.view' => 'View reports',
        'payment_methods.manage' => 'Manage payment methods',
        'team.manage' => 'Manage team members and permissions',
    ];

    /** @var array<int, array{business: ?PartnerBusiness, member: ?object}> */
    private array $resolved = [];

    /** The business this user works in: their own, else the one they are an active team member of. */
    public function business(User $user): ?PartnerBusiness
    {
        return $this->resolve($user)['business'];
    }

    public function isOwner(User $user): bool
    {
        $business = $this->business($user);

        return $business !== null && (int) $business->owner_id === (int) $user->id;
    }

    /** Whether the user holds a permission in their business, optionally at one branch. */
    public function can(User $user, string $permission, ?int $locationId = null): bool
    {
        $resolved = $this->resolve($user);
        if (! $resolved['business']) {
            return false;
        }
        if ($this->isOwner($user)) {
            return true;
        }
        $member = $resolved['member'];
        if (! $member || ! in_array($permission, $member->permissions, true)) {
            return false;
        }

        return $locationId === null || $member->locations === [] || in_array($locationId, $member->locations, true);
    }

    /** The branches the user may act at, or null for every branch of the business. */
    public function locations(User $user): ?array
    {
        if ($this->isOwner($user)) {
            return null;
        }
        $member = $this->resolve($user)['member'];

        return $member && $member->locations !== [] ? $member->locations : null;
    }

    /** Every permission the user holds, for the portal to show only what they can use. */
    public function permissions(User $user): array
    {
        if ($this->isOwner($user)) {
            return array_keys(self::PERMISSIONS);
        }

        return $this->resolve($user)['member']?->permissions ?? [];
    }

    /** @return array{business: ?PartnerBusiness, member: ?object} */
    private function resolve(User $user): array
    {
        return $this->resolved[$user->id] ??= (function () use ($user) {
            $own = PartnerBusiness::ownedBy($user);
            if ($own) {
                return ['business' => $own, 'member' => null];
            }
            $member = app(PartnerTeam::class)->membershipFor($user);

            return $member ? ['business' => $member->business, 'member' => $member] : ['business' => null, 'member' => null];
        })();
    }
}
