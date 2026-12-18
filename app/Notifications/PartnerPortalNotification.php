<?php

namespace App\Notifications;

use App\Models\PartnerNotificationPreference;
use App\Models\User;
use App\Notifications\Channels\PortalChannel;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class PartnerPortalNotification extends Notification
{
    use Queueable;

    public function __construct(
        public string $subject,
        public string $message,
        public string $url = '/partner-dashboard',
    ) {}

    public function via(object $notifiable): array
    {
        // Always in the portal and the RAVU app; by email too unless the person turned email copies off.
        if ($notifiable instanceof User && ! PartnerNotificationPreference::emailsUpdates($notifiable)) {
            return [PortalChannel::class];
        }

        return [PortalChannel::class, 'mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject($this->subject)
            ->greeting('Hello '.($notifiable->name ?? 'there').',')
            ->line($this->message)
            ->action('Open RAVU Partner Portal', url($this->url))
            ->salutation('RAVU Partner Team');
    }

    public function toArray(object $notifiable): array
    {
        return [
            'subject' => $this->subject,
            'message' => $this->message,
            'url' => $this->url,
        ];
    }
}
