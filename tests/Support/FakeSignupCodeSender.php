<?php

namespace Tests\Support;

use App\Services\SignupCodeSender;

/** Records sign-up codes instead of sending them. */
class FakeSignupCodeSender extends SignupCodeSender
{
    /** @var array<int, array{channel: string, email: string, phone: string, code: string}> */
    public array $sent = [];

    public bool $fail = false;

    /** @param array<int, string> $channels */
    public function __construct(private array $available = ['whatsapp', 'email']) {}

    public function whatsappAvailable(): bool
    {
        return in_array('whatsapp', $this->available, true);
    }

    public function channels(): array
    {
        return $this->available;
    }

    public function send(string $channel, string $email, string $phone, string $code): bool
    {
        if ($this->fail) {
            return false;
        }
        $this->sent[] = compact('channel', 'email', 'phone', 'code');

        return true;
    }

    public function lastCode(): ?string
    {
        return $this->sent ? end($this->sent)['code'] : null;
    }
}
