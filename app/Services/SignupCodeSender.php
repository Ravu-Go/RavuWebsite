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
 * WhatsApp goes through NextSMS with an approved authentication template (the same gateway
 * the RAVU app uses), so it is only offered when NEXTSMS_TOKEN, NEXTSMS_WHATSAPP_ACCOUNT and
 * NEXTSMS_OTP_TEMPLATE are set. Email uses the app's normal mailer.
 */
class SignupCodeSender
{
    public function whatsappAvailable(): bool
    {
        return filled(config('services.nextsms.token'))
            && filled(config('services.nextsms.whatsapp_account'))
            && filled(config('services.nextsms.otp_template'));
    }

    /** @return array<int, string> */
    public function channels(): array
    {
        return $this->whatsappAvailable() ? ['whatsapp', 'email'] : ['email'];
    }

    /**
     * Deliver the code. Returns true when the email was handed to the mailer or NextSMS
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

        $response = Http::acceptJson()
            ->withToken((string) config('services.nextsms.token'))
            ->timeout(15)
            ->post(rtrim((string) config('services.nextsms.url'), '/').'/api/whatsapp/v2/text/single', [
                'to' => [(int) preg_replace('/\D+/', '', $phone)],
                'account' => config('services.nextsms.whatsapp_account'),
                'template' => config('services.nextsms.otp_template'),
                'personalisation' => [[$code]],
                'reference' => 'RVU-SIGNUP-'.now()->format('YmdHis').'-'.random_int(1000, 9999),
            ]);

        $item = $response->json('messages.0') ?? [];
        $rejected = in_array($item['status']['groupName'] ?? '', ['REJECTED', 'FAILED'], true);

        if ($response->successful() && isset($item['messageId']) && ! $rejected) {
            return true;
        }

        Log::warning('Partner sign-up WhatsApp code was not accepted by NextSMS.', [
            'status' => $response->status(),
            'group' => $item['status']['groupName'] ?? null,
        ]);

        return false;
    }
}
