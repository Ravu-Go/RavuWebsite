<?php

namespace App\Services\PartnerWorkspace;

use App\Models\ActivityLog;
use App\Models\PartnerBusiness;
use App\Models\User;
use App\Notifications\PartnerPortalNotification;
use App\Services\RavuApp\AppDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Team Members & Permissions: the owner (or a team member allowed to manage the team) adds existing
 * RAVU accounts to the business with a role, the permissions that role starts from, and optionally the
 * branches they work at. Members are suspended or removed, never deleted, so history keeps who did what.
 */
class TeamService
{
    public const ROLES = [
        'business_manager' => 'Business manager',
        'branch_manager' => 'Branch manager',
        'sales_staff' => 'Sales staff',
        'service_staff' => 'Service staff',
        'redemption_staff' => 'Benefit redemption staff',
        'custom' => 'Custom',
    ];

    /** What each role starts with; the owner can tick more or fewer. */
    public const ROLE_PERMISSIONS = [
        'business_manager' => ['products.view', 'products.create', 'products.update', 'orders.view', 'orders.accept', 'orders.complete', 'bookings.confirm',
            'bookings.quotation', 'payments.record', 'returns.manage', 'reviews.respond', 'customers.view', 'benefits.redeem', 'benefits.manage',
            'branches.manage', 'reports.view', 'payment_methods.manage', 'team.manage'],
        'branch_manager' => ['products.view', 'orders.view', 'orders.accept', 'orders.complete', 'bookings.confirm', 'bookings.quotation', 'payments.record',
            'returns.manage', 'reviews.respond', 'customers.view', 'benefits.redeem', 'reports.view'],
        'sales_staff' => ['products.view', 'orders.view', 'orders.accept', 'orders.complete', 'payments.record', 'customers.view', 'benefits.redeem'],
        'service_staff' => ['products.view', 'orders.view', 'bookings.confirm', 'bookings.quotation', 'payments.record', 'customers.view', 'benefits.redeem'],
        'redemption_staff' => ['benefits.redeem'],
        'custom' => [],
    ];

    public const STATUSES = ['active' => 'Active', 'suspended' => 'Suspended', 'removed' => 'Removed'];

    public function __construct(private PartnerAccess $access) {}

    public static function available(): bool
    {
        return PartnerTeam::available();
    }

    public function list(User $user): array
    {
        $business = $this->business($user);
        $members = DB::table('partner_team_members as m')->join('users as u', 'u.id', '=', 'm.user_id')
            ->where('m.shop_id', $business->id)->where('m.status', '<>', 'removed')
            ->orderByRaw("CASE WHEN m.status = 'active' THEN 0 ELSE 1 END")->orderBy('u.name')
            ->get(['m.*', 'u.name', 'u.email']);
        $locations = DB::table('partner_team_member_locations')->whereIn('partner_team_member_id', $members->pluck('id'))->get()
            ->groupBy('partner_team_member_id')->map(fn ($rows) => $rows->pluck('shop_location_id')->map(fn ($id) => (int) $id)->all());

        return [
            'roles' => collect(self::ROLES)->map(fn ($label, $id) => ['id' => $id, 'label' => $label, 'permissions' => self::ROLE_PERMISSIONS[$id]])->values()->all(),
            'permissions' => collect(PartnerAccess::PERMISSIONS)->map(fn ($label, $id) => ['id' => $id, 'label' => $label])->values()->all(),
            'grantable' => $this->access->permissions($user),
            'own_branches' => $this->access->locations($user),
            'owner' => ['name' => $business->owner?->name, 'email' => $business->owner?->email, 'is_you' => (int) $business->owner_id === (int) $user->id],
            'members' => $members->map(fn ($m) => [
                'id' => (int) $m->id,
                'name' => $m->name,
                'email' => $m->email,
                'ref' => AppDatabase::ref($m->user_id),
                'role' => $m->role,
                'role_label' => self::ROLES[$m->role] ?? $m->role,
                'permissions' => array_values(array_intersect(array_keys(PartnerAccess::PERMISSIONS), (array) json_decode((string) $m->permissions, true))),
                'location_ids' => $locations[$m->id] ?? [],
                'status' => $m->status,
                'is_you' => (int) $m->user_id === (int) $user->id,
                'version' => (int) $m->version,
                'added_at' => TransactionService::iso($m->created_at),
            ])->all(),
        ];
    }

    /** Add an existing RAVU account, found by email or Member ID. */
    public function add(User $user, array $data): void
    {
        $business = $this->business($user);
        $person = $this->findAccount($data['account']);
        if ((int) $person->id === (int) $business->owner_id) {
            throw ValidationException::withMessages(['account' => 'That is the business owner, who already has every permission.']);
        }
        if (PartnerBusiness::ownedBy($person)) {
            throw ValidationException::withMessages(['account' => 'That account owns a RAVU business of its own, so it cannot join another team.']);
        }
        $elsewhere = DB::table('partner_team_members')->where('user_id', $person->id)->where('status', 'active')->where('shop_id', '<>', $business->id)->exists();
        if ($elsewhere) {
            throw ValidationException::withMessages(['account' => 'That account already works in another business on RAVU.']);
        }
        [$permissions, $locations] = $this->clean($user, $business, $data);

        DB::transaction(function () use ($user, $business, $person, $data, $permissions, $locations) {
            $existing = DB::table('partner_team_members')->where('shop_id', $business->id)->where('user_id', $person->id)->lockForUpdate()->first();
            if ($existing && $existing->status !== 'removed') {
                throw ValidationException::withMessages(['account' => $person->name.' is already on your team.']);
            }
            $values = ['role' => $data['role'], 'permissions' => json_encode($permissions), 'status' => 'active', 'updated_by' => $user->id, 'updated_at' => now()];
            if ($existing) {
                DB::table('partner_team_members')->where('id', $existing->id)->update($values + ['invited_by' => $user->id, 'version' => (int) $existing->version + 1]);
                $id = (int) $existing->id;
            } else {
                $id = DB::table('partner_team_members')->insertGetId($values + ['shop_id' => $business->id, 'user_id' => $person->id, 'invited_by' => $user->id, 'version' => 1, 'created_at' => now()]);
            }
            $this->syncLocations($id, $locations);
            ActivityLog::record('partner', 'team_member_added', ['member' => AppDatabase::ref($person->id), 'role' => $data['role']]);
        });

        rescue(fn () => $person->notify(new PartnerPortalNotification(
            "You were added to {$business->name} on RAVU",
            "{$user->name} added you to the {$business->name} team as ".mb_strtolower(self::ROLES[$data['role']]).'. Sign in to the RAVU Partner Portal with this account to start.',
        )), report: true);
    }

    public function update(User $user, int $id, array $data): void
    {
        $business = $this->business($user);
        $member = $this->member($business, $id);
        $this->guardSelf($user, $member);
        [$permissions, $locations] = $this->clean($user, $business, $data);

        DB::transaction(function () use ($user, $member, $data, $permissions, $locations) {
            $this->write($member, (int) $data['version'], ['role' => $data['role'], 'permissions' => json_encode($permissions)], $user);
            $this->syncLocations((int) $member->id, $locations);
            ActivityLog::record('partner', 'team_member_updated', ['member' => AppDatabase::ref($member->user_id), 'role' => $data['role']]);
        });
    }

    public function setStatus(User $user, int $id, string $status, int $version): void
    {
        $business = $this->business($user);
        $member = $this->member($business, $id);
        $this->guardSelf($user, $member);
        if ($status === 'active' && DB::table('partner_team_members')->where('user_id', $member->user_id)->where('status', 'active')->where('shop_id', '<>', $business->id)->exists()) {
            throw ValidationException::withMessages(['status' => 'That account now works in another business on RAVU.']);
        }
        $this->write($member, $version, ['status' => $status], $user);
        ActivityLog::record('partner', 'team_member_'.$status, ['member' => AppDatabase::ref($member->user_id)]);
    }

    private function business(User $user): PartnerBusiness
    {
        $business = $this->access->business($user) ?? throw new NotFoundHttpException;
        if (! $this->access->can($user, 'team.manage')) {
            abort(403, 'You do not have permission to manage the team.');
        }
        if ($business->isLocked()) {
            throw ValidationException::withMessages(['account' => 'Your business is '.$business->status.', so its team cannot change. Contact RAVU support.']);
        }

        return $business;
    }

    private function member(PartnerBusiness $business, int $id): object
    {
        return DB::table('partner_team_members')->where('id', $id)->where('shop_id', $business->id)->where('status', '<>', 'removed')->first()
            ?? throw new NotFoundHttpException;
    }

    /** A manager cannot change their own access: someone else has to. */
    private function guardSelf(User $user, object $member): void
    {
        if ((int) $member->user_id === (int) $user->id) {
            throw ValidationException::withMessages(['role' => 'You cannot change your own access. Ask the business owner.']);
        }
    }

    private function findAccount(string $value): User
    {
        $value = trim($value);
        $id = AppDatabase::idFromRef($value);
        $person = $id ? User::find($id) : User::whereRaw('LOWER(email) = ?', [mb_strtolower($value)])->first();
        if (! $person || ! $person->isActiveAccount()) {
            throw ValidationException::withMessages(['account' => 'No active RAVU account has that email or Member ID. Ask them to sign up in the RAVU app first.']);
        }
        if ($person->portalRole() === 'super_admin') {
            throw ValidationException::withMessages(['account' => 'RAVU staff accounts cannot join a business team.']);
        }

        return $person;
    }

    /** Only known permissions, only the business's branches, and nobody grants what they do not hold themselves. */
    private function clean(User $user, PartnerBusiness $business, array $data): array
    {
        $permissions = array_values(array_intersect(array_keys(PartnerAccess::PERMISSIONS), $data['permissions'] ?? []));
        if ($permissions === []) {
            throw ValidationException::withMessages(['permissions' => 'Tick at least one thing they can do.']);
        }
        if ($beyond = array_diff($permissions, $this->access->permissions($user))) {
            throw ValidationException::withMessages(['permissions' => 'You cannot give permissions you do not have: '.implode(', ', array_map(fn ($p) => PartnerAccess::PERMISSIONS[$p], $beyond)).'.']);
        }
        $locations = array_values(array_unique(array_map('intval', $data['location_ids'] ?? [])));
        $valid = DB::table('shop_locations')->where('shop_id', $business->id)->whereIn('id', $locations)->pluck('id')->map(fn ($id) => (int) $id)->all();
        if (count($valid) !== count($locations)) {
            throw ValidationException::withMessages(['location_ids' => 'Choose from your own branches.']);
        }
        // A manager limited to some branches can only give access to those branches.
        $own = $this->access->locations($user);
        if ($own !== null && ($locations === [] || array_diff($locations, $own))) {
            throw ValidationException::withMessages(['location_ids' => 'Choose only the branches you manage.']);
        }

        return [$permissions, $locations];
    }

    private function write(object $member, int $version, array $changes, User $user): void
    {
        $updated = DB::table('partner_team_members')->where('id', $member->id)->where('version', $version)
            ->update($changes + ['version' => $version + 1, 'updated_by' => $user->id, 'updated_at' => now()]);
        if (! $updated) {
            throw ValidationException::withMessages(['version' => 'Someone changed this team member while you had it open. Reload and try again.']);
        }
    }

    private function syncLocations(int $memberId, array $locations): void
    {
        DB::table('partner_team_member_locations')->where('partner_team_member_id', $memberId)->whereNotIn('shop_location_id', $locations ?: [0])->delete();
        $existing = DB::table('partner_team_member_locations')->where('partner_team_member_id', $memberId)->pluck('shop_location_id')->map(fn ($id) => (int) $id)->all();
        foreach (array_diff($locations, $existing) as $location) {
            DB::table('partner_team_member_locations')->insert(['partner_team_member_id' => $memberId, 'shop_location_id' => $location, 'created_at' => now(), 'updated_at' => now()]);
        }
    }
}
