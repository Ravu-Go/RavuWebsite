<?php

namespace Tests;

use App\Services\SignupCodeSender;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Testing\TestResponse;
use Tests\Support\FakeSignupCodeSender;

abstract class TestCase extends BaseTestCase
{
    /**
     * The website has no migrations: it runs on the RAVU app's tables. Tests build a copy
     * of those tables from tests/database/migrations.
     */
    protected function migrateFreshUsing(): array
    {
        return [
            '--drop-views' => false,
            '--drop-types' => false,
            '--path' => 'tests/database/migrations',
            '--seed' => false,
        ];
    }

    /** Swap in a code sender that records codes instead of sending them. */
    protected function fakeSignupCodes(array $channels = ['whatsapp', 'email']): FakeSignupCodeSender
    {
        $sender = new FakeSignupCodeSender($channels);
        $this->app->instance(SignupCodeSender::class, $sender);

        return $sender;
    }

    /**
     * Walk a partner through sign-up: account details, then the code. Returns the response
     * to the code step (a redirect to the partner portal on success).
     */
    protected function registerPartner(array $data, string $channel = 'whatsapp'): TestResponse
    {
        $sender = $this->app->bound(SignupCodeSender::class) && $this->app->make(SignupCodeSender::class) instanceof FakeSignupCodeSender
            ? $this->app->make(SignupCodeSender::class)
            : $this->fakeSignupCodes();

        $this->post('/register/account', [
            'name' => $data['name'] ?? 'Partner Owner',
            'email' => $data['email'],
            'phone' => $data['phone'],
            'password' => $data['password'] ?? 'SecurePassword123',
            'channel' => $channel,
            'terms' => '1',
        ])->assertSessionHasNoErrors()->assertRedirect('/register');

        return $this->post('/register/verify', ['code' => $sender->lastCode()]);
    }
}
