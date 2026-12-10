<?php

namespace App\Console\Commands;

use App\Models\PartnerBusiness;
use App\Models\PartnerDocument;
use App\Notifications\Channels\PortalChannel;
use App\Notifications\PartnerPortalNotification;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Throwable;

class SendSupportingDocumentReminders extends Command
{
    protected $signature = 'partner:document-reminders';

    protected $description = 'Remind partners about missing supporting documents before and after their seven-day deadline';

    public function handle(): int
    {
        $types = collect(config('partner.documents'))->reject(fn (array $type) => $type['required']);
        $sent = 0;

        // Include overdue businesses, including those whose earlier reminders were missed.
        PartnerBusiness::with('owner')->whereNotIn('status', PartnerBusiness::LOCKED)
            ->where('created_at', '<=', now()->subDays(4))
            ->chunkById(100, function ($businesses) use ($types, &$sent) {
                $files = PartnerDocument::forBusinesses($businesses->pluck('id')->all())->get()->groupBy('business_id');
                foreach ($businesses as $business) {
                    $owner = $business->owner;
                    if (! $owner?->isPartnerUser() || PartnerBusiness::ownedBy($owner)?->id !== $business->id) {
                        continue;
                    }
                    $due = $business->supportingDocumentsDueAt();
                    $seconds = $due->timestamp - now()->timestamp;
                    $overdue = $seconds <= 0;
                    $days = $overdue ? 'overdue' : ($seconds <= 86400 ? 1 : 3);
                    $uploaded = ($files->get($business->id) ?? collect())->whereNull('location_id')->pluck('type');
                    $missing = $types->except($uploaded->all())->pluck('label')->all();
                    if (! $missing) {
                        continue;
                    }

                    $notice = new PartnerPortalNotification(
                        $overdue ? 'Your supporting business documents are overdue' : 'Upload your remaining business documents',
                        "For {$business->name}, please upload: ".implode(', ', $missing)
                            .($overdue ? '. The seven-day deadline passed on ' : '. These supporting documents are due by ')
                            .$due->copy()->timezone(config('partner.licence_verification.timezone'))->format('j M Y, H:i T')
                            .'. Open Business registration in your Partner Portal to upload them.',
                    );
                    $key = "website.partner.document-reminder.{$business->id}.{$due->timestamp}.{$days}";
                    // Claim this milestone atomically. If the portal write fails, roll back the claim
                    // so the next run can retry. Concurrent scheduler runs cannot duplicate the notice.
                    $claimed = DB::transaction(function () use ($key, $owner, $notice) {
                        if (! DB::table('system_settings')->insertOrIgnore([
                            'key' => $key, 'value' => json_encode(['sent_at' => now()->toIso8601String()]),
                            'version' => 1, 'created_at' => now(), 'updated_at' => now(),
                        ])) {
                            return false;
                        }
                        Notification::sendNow($owner, $notice, [PortalChannel::class]);

                        return true;
                    });
                    if (! $claimed) {
                        continue;
                    }
                    // Keep the delivered portal reminder if the mail provider is unavailable.
                    try {
                        Notification::sendNow($owner, $notice, ['mail']);
                    } catch (Throwable $exception) {
                        Log::error('Supporting document reminder email failed', ['business_id' => $business->id, 'error' => $exception->getMessage()]);
                    }
                    $sent++;
                }
            });

        $this->info("{$sent} supporting document reminder(s) sent.");

        return self::SUCCESS;
    }
}
