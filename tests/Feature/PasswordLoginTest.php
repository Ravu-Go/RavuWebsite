<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * Email and password sign-in for accounts the RAVU app created, which can differ from the
 * website's own: bcrypt hashes with a $2a$/$2b$ prefix, mixed-case emails, no password.
 */
class PasswordLoginTest extends TestCase
{
    use RefreshDatabase;

    private function appMerchant(string $email, ?string $hash): User
    {
        $id = DB::table('users')->insertGetId([
            'name' => 'App Merchant',
            'email' => $email,
            'password' => $hash ?? '',
            'role' => 'merchant',
            'status' => 'active',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return User::findOrFail($id);
    }

    /** A bcrypt hash as Node's bcrypt libraries write it. */
    private function appHash(string $password, string $prefix): string
    {
        return '$'.$prefix.substr(password_hash($password, PASSWORD_BCRYPT), 3);
    }

    public function test_app_accounts_with_2b_and_2a_bcrypt_hashes_can_sign_in(): void
    {
        foreach (['2b', '2a'] as $i => $prefix) {
            $hash = $this->appHash('AppPassword123', $prefix);
            $merchant = $this->appMerchant("merchant{$i}@example.test", $hash);

            $this->post('/login', ['email' => $merchant->email, 'password' => 'AppPassword123'])
                ->assertSessionHasNoErrors()
                ->assertRedirect('/partner-dashboard');
            $this->assertAuthenticatedAs($merchant);

            // The app's hash is left as it was.
            $this->assertSame($hash, DB::table('users')->where('id', $merchant->id)->value('password'));
            $this->post('/logout');
        }
    }

    public function test_a_wrong_password_on_an_app_hash_is_a_normal_error(): void
    {
        $this->appMerchant('merchant@example.test', $this->appHash('AppPassword123', '2b'));

        $this->post('/login', ['email' => 'merchant@example.test', 'password' => 'nope'])
            ->assertSessionHasErrors(['email' => 'These credentials do not match our records.']);
        $this->assertGuest();
    }

    public function test_emails_stored_with_capitals_sign_in_whatever_case_is_typed(): void
    {
        $merchant = $this->appMerchant('Jane.Doe@Example.com', $this->appHash('AppPassword123', '2b'));

        $this->post('/login', ['email' => 'jane.doe@example.com', 'password' => 'AppPassword123'])
            ->assertSessionHasNoErrors()
            ->assertRedirect('/partner-dashboard');
        $this->assertAuthenticatedAs($merchant);
    }

    public function test_accounts_without_a_password_get_the_normal_error(): void
    {
        $this->appMerchant('phone-only@example.test', null);

        $this->post('/login', ['email' => 'phone-only@example.test', 'password' => 'anything'])
            ->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_password_reset_finds_mixed_case_emails(): void
    {
        Notification::fake();
        $this->appMerchant('Jane.Doe@Example.com', $this->appHash('AppPassword123', '2b'));

        $this->post('/password/forgot', ['email' => 'jane.doe@example.com'])->assertSessionHasNoErrors();
    }
}
