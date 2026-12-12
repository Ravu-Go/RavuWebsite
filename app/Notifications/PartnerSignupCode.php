<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class PartnerSignupCode extends Notification
{
    public function __construct(private readonly string $code) {}

    /** @return array<int, string> */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Your RAVU verification code: '.$this->code)
            ->greeting('Your verification code')
            ->line('Enter this code on the RAVU sign-up page to confirm your email address:')
            ->line('**'.$this->code.'**')
            ->line('The code expires in 10 minutes. If you did not start creating a RAVU partner account, you can ignore this email.');
    }

    public function code(): string
    {
        return $this->code;
    }
}
