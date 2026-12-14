<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\Offering;
use App\Models\PartnerBusiness;
use App\Models\User;

/**
 * The partner's own recent activity for Partner Overview: what they changed and what RAVU decided
 * about their offerings, in the partner's words. Member ID checks have their own list.
 */
class PartnerActivityService
{
    private const LIMIT = 8;

    public function recent(User $user, ?PartnerBusiness $business): array
    {
        $offeringIds = $business && Offering::available()
            ? Offering::where('shop_id', $business->id)->pluck('id')->map(fn ($id) => (int) $id)->all()
            : [];

        return ActivityLog::category('partner')
            ->where(function ($query) use ($user, $offeringIds) {
                $query->where(fn ($q) => $q->where('actor_id', $user->id)->where('action', '!=', 'member_checked'));
                if ($offeringIds) {
                    // RAVU's decisions on this partner's offerings, made by staff.
                    $query->orWhere(fn ($q) => $q->where('action', 'offering_reviewed')->whereIn('subject_id', $offeringIds)
                        ->where('changes->subject_type', 'Offering'));
                }
            })
            ->latest('id')->limit(self::LIMIT)->get()
            ->map(fn (ActivityLog $log) => [
                'id' => $log->id,
                'text' => $this->describe($log),
                'tone' => $this->tone($log),
                'at' => $log->created_at?->toIso8601String(),
            ])->all();
    }

    private function describe(ActivityLog $log): string
    {
        $d = $log->details ?? [];
        $offering = $d['offering'] ?? 'an offering';
        $code = isset($d['code']) ? " {$d['code']}" : '';

        return match ($log->action) {
            'business_profile_saved' => 'You updated your business details',
            'business_logo_saved' => ! empty($d['removed']) ? 'You removed your business logo' : 'You updated your business logo',
            'primary_location_saved' => 'You updated your business location',
            'partner_contact_updated' => 'You updated your contact details',
            'business_deleted' => 'You deleted '.($d['business'] ?? 'your business'),
            'document_uploaded' => 'You uploaded '.($d['filename'] ?? 'a document'),
            'partner_document_deleted' => 'You removed a document',
            'partner_document_deletion_requested' => 'You asked RAVU to remove a document',
            'offering_added' => "You added {$offering}",
            'offering_updated' => "You updated {$offering}",
            'offering_archived' => "You archived {$offering}",
            'offering_restored' => "You restored {$offering}",
            'offering_reviewed' => ($d['status'] ?? null) === 'approved' ? "RAVU approved {$offering}" : "RAVU didn't approve {$offering}",
            'offer_published' => "You published discount{$code}",
            'offer_edited' => "You edited discount{$code}",
            'offer_paused' => "You paused discount{$code}",
            'offer_resumed' => "You resumed discount{$code}",
            'offer_disabled' => "You disabled discount{$code}",
            'offer_reactivated' => "You reactivated discount{$code}",
            'offer_withdrawn' => "You withdrew discount{$code}",
            'offer_deleted' => "You deleted discount{$code}",
            default => app(ActivityLogService::class)->describe($log),
        };
    }

    private function tone(ActivityLog $log): string
    {
        if ($log->action === 'offering_reviewed') {
            return ($log->details['status'] ?? null) === 'approved' ? 'positive' : 'negative';
        }

        return str_starts_with($log->action, 'licence_rejected') ? 'negative' : 'neutral';
    }
}
