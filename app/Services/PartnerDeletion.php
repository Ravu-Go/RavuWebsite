<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\Offering;
use App\Models\OfferRequest;
use App\Models\PartnerBusiness;
use App\Models\User;
use App\Support\AppSchema;
use Illuminate\Support\Facades\DB;

/**
 * A partner deleting their business or their whole account from the portal.
 *
 * The RAVU API owns these tables and never hard-deletes them: member passes, redemptions and the
 * audit trail point at the rows. So the website deletes the way the API does:
 *  - a business is archived (the API's owner "delete"): it leaves the app and the member directory,
 *    its live discounts stop (partner_offers 'deleted'), discounts still waiting for review are
 *    withdrawn and its products and services are archived;
 *  - an account is closed (the API's AccountClosure): status 'closed' and closed_at, its app tokens
 *    revoked, every website session ended. Every business it owns is deleted first.
 */
class PartnerDeletion
{
    public function __construct(private UserSessions $sessions) {}

    public function deleteBusiness(PartnerBusiness $business, User $by): void
    {
        DB::transaction(function () use ($business, $by) {
            $shop = PartnerBusiness::whereKey($business->id)->lockForUpdate()->first();
            if (! $shop || $shop->status === 'archived') {
                return;
            }

            $withdrawn = 0;
            $stopped = 0;
            if (OfferRequest::available()) {
                $withdrawn = OfferRequest::where('shop_id', $shop->id)->where('status', OfferRequest::SUBMITTED)
                    ->update(['status' => OfferRequest::WITHDRAWN, 'version' => DB::raw('version + 1'), 'updated_at' => now()]);
                $partnerIds = DB::table(AppSchema::publicTable('partners'))->where('shop_id', $shop->id)->pluck('id');
                if ($partnerIds->isNotEmpty()) {
                    // Issued terms stay as they were; only the status changes, so passes and redemptions keep their history.
                    $stopped = DB::table('partner_offers')->whereIn('partner_id', $partnerIds)->whereNotIn('status', ['deleted'])
                        ->update(['status' => 'deleted', 'updated_by' => $by->id, 'version' => DB::raw('version + 1'), 'updated_at' => now()]);
                }
            }

            $archived = Offering::available()
                ? Offering::where('shop_id', $shop->id)->where('status', '!=', 'archived')->update(['status' => 'archived', 'updated_at' => now()])
                : 0;

            $shop->forceFill(['status' => 'archived', 'version' => (int) $shop->version + 1, 'updated_by' => $by->id])->save();

            ActivityLog::record('partner', 'business_deleted', [
                'business' => $shop->name,
                'offers_stopped' => $stopped,
                'offers_withdrawn' => $withdrawn,
                'offerings_archived' => $archived,
            ], $shop, $by);
        }, 3);
    }

    /** Close the account. The caller signs the current browser out. */
    public function deleteAccount(User $user): void
    {
        DB::transaction(function () use ($user) {
            PartnerBusiness::where('owner_id', $user->id)->where('status', '!=', 'archived')->orderBy('id')->get()
                ->each(fn (PartnerBusiness $business) => $this->deleteBusiness($business, $user));

            $user->forceFill(['status' => 'closed', 'closed_at' => now()])->save(); // BumpsAppVersion bumps version

            if (AppSchema::hasTable('personal_access_tokens')) {
                // Sign the RAVU app out too, as the API's own account closure does.
                DB::table(AppSchema::publicTable('personal_access_tokens'))->where('tokenable_id', $user->id)
                    ->where('tokenable_type', 'like', '%User')->delete();
            }

            ActivityLog::record('partner', 'account_deleted', ['email' => $user->email], $user, $user);
        }, 3);

        $this->sessions->endAll($user);
    }
}
