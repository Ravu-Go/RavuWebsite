<?php

namespace App\Notifications\Channels;

use App\Models\User;
use App\Models\UserNotification;
use App\Notifications\PartnerPortalNotification;

/** Saves a portal notification in the RAVU app's user_notifications, so the app can show it too. */
class PortalChannel
{
    public function send(object $notifiable, PartnerPortalNotification $notification): void
    {
        if (! $notifiable instanceof User) {
            return;
        }

        UserNotification::create([
            'user_id' => $notifiable->getKey(),
            'type' => 'website.partner',
            'title' => ['en' => $notification->subject, 'sw' => $notification->subject],
            'body' => ['en' => $notification->message, 'sw' => $notification->message],
            'data' => ['url' => $notification->url],
        ]);
    }
}
