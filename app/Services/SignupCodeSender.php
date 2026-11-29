<?php

namespace App\Services;

use App\Notifications\PartnerSignupCode;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Throwable;

/**
 * Sends the one-time code a new partner enters to confirm their email or WhatsApp number.
 *
 * WhatsApp goes through a self-hosted OpenWA gateway (github.com/rmyndharis/OpenWA) linked to
 * RAVU's WhatsApp number, so it is only offered when OPENWA_URL, OPENWA_API_KEY and
 * OPENWA_SESSION_ID are set. Email uses the app's normal mailer.
 */
class SignupCodeSender
{
    public function whatsappAvailable(): bool
    {
        return filled(config('services.openwa.url'))
            && filled(config('services.openwa.api_key'))
            && filled(config('services.openwa.session_id'));
    }

    /** @return array<int, string> */
    public function channels(): array
    {
        return $this->whatsappAvailable() ? ['whatsapp', 'email'] : ['email'];
    }

    /**
     * Deliver the code. Returns true when the email was handed to the mailer or OpenWA
     * accepted the WhatsApp message; false when delivery failed.
     */
    public function send(string $channel, string $email, string $phone, string $code): bool
    {
        try {
            return $channel === 'whatsapp'
                ? $this->sendWhatsApp($phone, $code)
                : $this->sendEmail($email, $code);
        } catch (Throwable $e) {
            report($e);

            return false;
        }
    }

    private function sendEmail(string $email, string $code): bool
    {
        Notification::route('mail', $email)->notifyNow(new PartnerSignupCode($code));

        return true;
    }

    private function sendWhatsApp(string $phone, string $code): bool
    {
        if (! $this->whatsappAvailable()) {
            return false;
        }

        $digits = preg_replace('/\D+/', '', $phone);
        $url = rtrim((string) config('services.openwa.url'), '/')
            .'/api/sessions/'.rawurlencode((string) config('services.openwa.session_id')).'/messages/send-text';

        $response = Http::acceptJson()
            ->withHeaders(['X-API-Key' => (string) config('services.openwa.api_key')])
            ->timeout(15)
            ->post($url, [
                'chatId' => $digits.'@c.us',
                'text' => "Your RAVU verification code is {$code}. It expires in 10 minutes. Never share this code with anyone.",
            ]);

        if ($response->successful()) {
            return true;
        }

        Log::warning('Partner sign-up WhatsApp code was not accepted by OpenWA.', [
            'status' => $response->status(),
            'error' => $response->json('message') ?? $response->json('error'),
        ]);

        return false;
    }
}
