<?php

namespace App\Services\PartnerWorkspace;

use App\Models\PartnerBusiness;
use App\Models\User;
use App\Support\AppSchema;
use Illuminate\Support\Facades\DB;

/**
 * A business's team members (partner_team_members, RAVU API 2026_12_26_000004): RAVU accounts that work
 * in a business they do not own, with a role, granular permissions and optional branch scope.
 */
class PartnerTeam
{
    public static function available(): bool
    {
        return AppSchema::hasTable('partner_team_members');
    }

    /** The active membership of a user who owns no business, or null. */
    public function membershipFor(User $user): ?object
    {
        if (! self::available()) {
            return null;
        }
        $row = DB::table('partner_team_members')->where('user_id', $user->id)->where('status', 'active')->orderBy('id')->first();
        if (! $row) {
            return null;
        }
        $business = PartnerBusiness::where('id', $row->shop_id)->whereNotIn('status', PartnerBusiness::LOCKED)->first();
        if (! $business) {
            return null;
        }

        return (object) [
            'id' => (int) $row->id,
            'business' => $business,
            'role' => $row->role,
            'permissions' => array_values(array_intersect(array_keys(PartnerAccess::PERMISSIONS), (array) json_decode((string) $row->permissions, true))),
            'locations' => DB::table('partner_team_member_locations')->where('partner_team_member_id', $row->id)->pluck('shop_location_id')->map(fn ($id) => (int) $id)->all(),
        ];
    }
}
