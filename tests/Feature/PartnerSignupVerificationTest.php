<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\PartnerSignupCode;
use App\Services\SignupCodeSender;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class PartnerSignupVerificationTest extends TestCase
{
    use RefreshDatabase;

    private array $account = [
        'email' => 'neema@example.test', 'phone' => '0712 000 111', 'password' => 'SecurePassword123',
        'channel' => 'whatsapp', 'terms' => '1',
    ];

    private array $business = [
        'business_name' => 'Neema Spares', 'category_id' => 'Spare Parts Dealers', 'address' => 'Kariakoo, Dar es Salaam',
        'name' => 'Neema Owner',
    ];

    public function test_the_account_step_sends_a_code_and_creates_no_user_until_the_business_step(): void
    {
        $sender = $this->fakeSignupCodes();

        $this->post('/register/account', $this->account)->assertRedirect('/register');

        $this->assertCount(1, $sender->sent);
        $this->assertSame('whatsapp', $sender->sent[0]['channel']);
        $this->assertSame('+255712000111', $sender->sent[0]['phone']);
        $this->assertMatchesRegularExpression('/^\d{6}$/', $sender->lastCode());
        $this->assertDatabaseMissing('users', ['email' => 'neema@example.test']);

        $this->get('/register')->assertInertia(fn ($page) => $page
            ->component('Website/Register')
            ->where('signup.step', 'verify')
            ->where('signup.channel', 'whatsapp')
            ->where('signup.destination', '+255 ••• ••• 111'));

        // The business form is refused before the code is confirmed.
        $this->post('/register', $this->business)->assertRedirect('/register')->assertSessionHasErrors('email');
        $this->assertDatabaseMissing('users', ['email' => 'neema@example.test']);
        $this->assertGuest();
    }

    public function test_a_wrong_code_counts_down_and_locks_after_five_tries(): void
    {
        $sender = $this->fakeSignupCodes();
        $this->post('/register/account', $this->account);
        $wrong = $sender->lastCode() === '000000' ? '111111' : '000000';

        $this->post('/register/verify', ['code' => '12'])->assertSessionHasErrors(['code' => 'Enter the 6-digit code.']);
        $this->post('/register/verify', ['code' => $wrong])->assertSessionHasErrors(['code' => 'That code is not right. 4 tries left.']);
        foreach (range(1, 4) as $i) {
            $this->post('/register/verify', ['code' => $wrong]);
        }

        // Even the right code is refused now; a new code is needed.
        $this->post('/register/verify', ['code' => $sender->lastCode()])
            ->assertSessionHasErrors(['code' => 'Too many wrong codes. Send a new code.']);
        $this->get('/register')->assertInertia(fn ($page) => $page->where('signup.step', 'verify'));
    }

    public function test_an_expired_code_is_refused(): void
    {
        $sender = $this->fakeSignupCodes();
        $this->post('/register/account', $this->account);

        $this->travel(11)->minutes();
        $this->post('/register/verify', ['code' => $sender->lastCode()])
            ->assertSessionHasErrors(['code' => 'This code has expired. Send a new code.']);
    }

    public function test_resend_waits_a_minute_and_can_switch_to_email(): void
    {
        $sender = $this->fakeSignupCodes();
        $this->post('/register/account', $this->account);
        $firstCode = $sender->lastCode();

        $this->post('/register/resend', ['channel' => 'email'])->assertSessionHasErrors('code');
        $this->assertCount(1, $sender->sent);

        $this->travel(61)->seconds();
        $this->post('/register/resend', ['channel' => 'email'])->assertRedirect('/register')->assertSessionHasNoErrors();
        $this->assertCount(2, $sender->sent);
        $this->assertSame('email', $sender->sent[1]['channel']);

        // Only the newest code works.
        if ($firstCode !== $sender->lastCode()) {
            $this->post('/register/verify', ['code' => $firstCode])->assertSessionHasErrors('code');
        }
        $this->post('/register/verify', ['code' => $sender->lastCode()])->assertSessionHasNoErrors();

        // A code confirmed by email marks the email as verified.
        $this->post('/register', $this->business)->assertRedirect('/partner-dashboard');
        $user = User::where('email', 'neema@example.test')->firstOrFail();
        $this->assertTrue($user->hasVerifiedEmail());
        $this->assertSame('Neema Owner', $user->name);
        $this->assertTrue(\Illuminate\Support\Facades\Hash::check('SecurePassword123', $user->password));
        $this->assertNull(session('partner_signup'));
    }

    public function test_whatsapp_is_not_offered_when_nextsms_is_not_configured(): void
    {
        config(['services.nextsms.token' => null]);

        $this->get('/register')->assertInertia(fn ($page) => $page->where('channels', ['email']));
        $this->post('/register/account', $this->account)->assertSessionHasErrors('channel');
    }

    public function test_a_failed_delivery_keeps_the_partner_on_the_account_step(): void
    {
        $sender = $this->fakeSignupCodes();
        $sender->fail = true;

        $this->post('/register/account', $this->account)
            ->assertSessionHasErrors(['phone' => 'We could not send a WhatsApp code to that number. Check it, or get the code by email.']);
        $this->assertNull(session('partner_signup'));
    }

    public function test_restart_goes_back_to_the_account_step(): void
    {
        $this->fakeSignupCodes();
        $this->post('/register/account', $this->account);

        $this->post('/register/restart')->assertRedirect('/register');
        $this->get('/register')->assertInertia(fn ($page) => $page->where('signup.step', 'account'));
    }

    public function test_the_real_sender_posts_the_code_to_the_nextsms_whatsapp_template(): void
    {
        config([
            'services.nextsms.url' => 'https://messaging-service.co.tz',
            'services.nextsms.token' => 'test-token',
            'services.nextsms.whatsapp_account' => 'ravu-wa',
            'services.nextsms.otp_template' => 'ravu_signup_code',
        ]);
        Http::fake([
            'messaging-service.co.tz/*' => Http::response(['messages' => [['messageId' => 'abc', 'status' => ['groupName' => 'PENDING']]]]),
        ]);

        $sender = new SignupCodeSender;
        $this->assertSame(['whatsapp', 'email'], $sender->channels());
        $this->assertTrue($sender->send('whatsapp', 'x@example.test', '+255712000111', '123456'));

        Http::assertSent(fn (HttpRequest $request) => $request->url() === 'https://messaging-service.co.tz/api/whatsapp/v2/text/single'
            && $request->hasHeader('Authorization', 'Bearer test-token')
            && $request['to'] === [255712000111]
            && $request['account'] === 'ravu-wa'
            && $request['template'] === 'ravu_signup_code'
            && $request['personalisation'] === [['123456']]);

        Http::fake(['messaging-service.co.tz/*' => Http::response(['messages' => [['status' => ['groupName' => 'REJECTED']]]])]);
        $this->assertFalse($sender->send('whatsapp', 'x@example.test', '+255712000111', '123456'));
    }

    public function test_the_real_sender_emails_the_code(): void
    {
        Notification::fake();

        $this->assertTrue((new SignupCodeSender)->send('email', 'neema@example.test', '+255712000111', '654321'));

        Notification::assertSentOnDemand(PartnerSignupCode::class, function (PartnerSignupCode $notification, array $channels, object $notifiable) {
            return $notifiable->routes['mail'] === 'neema@example.test' && $notification->code() === '654321';
        });
    }
}
