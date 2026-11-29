<?php

namespace Tests;

use App\Services\SignupCodeSender;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Arr;
use Illuminate\Testing\TestResponse;
use Tests\Support\FakeSignupCodeSender;

abstract class TestCase extends BaseTestCase
{
    /** Swap in a code sender that records codes instead of sending them. */
    protected function fakeSignupCodes(array $channels = ['whatsapp', 'email']): FakeSignupCodeSender
    {
        $sender = new FakeSignupCodeSender($channels);
        $this->app->instance(SignupCodeSender::class, $sender);

        return $sender;
    }

    /**
     * Walk a partner through sign-up: account details, the code, then the business form.
     * Returns the response to the final business step.
     */
    protected function registerPartner(array $data, string $channel = 'whatsapp'): TestResponse
    {
        $sender = $this->app->bound(SignupCodeSender::class) && $this->app->make(SignupCodeSender::class) instanceof FakeSignupCodeSender
            ? $this->app->make(SignupCodeSender::class)
            : $this->fakeSignupCodes();

        $this->post('/register/account', [
            'email' => $data['email'],
            'phone' => $data['phone'],
            'password' => $data['password'] ?? 'SecurePassword123',
            'channel' => $channel,
            'terms' => '1',
        ])->assertSessionHasNoErrors()->assertRedirect('/register');

        $this->post('/register/verify', ['code' => $sender->lastCode()])
            ->assertSessionHasNoErrors()->assertRedirect('/register');

        return $this->post('/register', Arr::only($data, [
            'business_name', 'category_id', 'address', 'business_phone', 'latitude', 'longitude',
            'name', 'position', 'preferred_communication',
        ]));
    }
}
