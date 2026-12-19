<?php

namespace Tests\Feature;

use App\Models\UserNotification;
use App\Notifications\Channels\PortalChannel;
use App\Notifications\PartnerPortalNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** Notification settings in the partner portal: email copies can be turned off, updates marked read together. */
class PartnerNotificationSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_email_copies_are_on_until_turned_off(): void
    {
        Notification::fake();
        $partner = $this->makeUser(['role' => 'merchant']);

        $partner->notify(new PartnerPortalNotification('Business approved', 'Your business is live.'));
        Notification::assertSentTo($partner, PartnerPortalNotification::class, fn ($n, array $channels) => $channels === [PortalChannel::class, 'mail']);

        $this->actingAs($partner)->put('/partner/notification-preferences', ['email_updates' => false])->assertRedirect();
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn ($page) => $page->where('account.email_updates', false));

        Notification::fake();
        $partner->notify(new PartnerPortalNotification('Business approved', 'Your business is live.'));
        Notification::assertSentTo($partner, PartnerPortalNotification::class, fn ($n, array $channels) => $channels === [PortalChannel::class]);

        $this->actingAs($partner)->put('/partner/notification-preferences', ['email_updates' => 'maybe'])->assertSessionHasErrors('email_updates');
    }

    public function test_all_updates_are_marked_read_together_for_this_person_only(): void
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        $other = $this->makeUser(['role' => 'merchant']);
        foreach ([$partner, $partner, $other] as $user) {
            UserNotification::create(['user_id' => $user->id, 'type' => 'website.partner', 'title' => ['en' => 'Hi'], 'body' => ['en' => 'Hello'], 'data' => []]);
        }

        $this->actingAs($partner)->post('/partner/notifications/read-all')->assertRedirect();

        $this->assertSame(0, UserNotification::where('user_id', $partner->id)->whereNull('read_at')->count());
        $this->assertSame(1, UserNotification::where('user_id', $other->id)->whereNull('read_at')->count());
    }

    public function test_new_updates_since_the_last_one_seen_are_listed_for_this_person_only(): void
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        $other = $this->makeUser(['role' => 'merchant']);
        $make = fn ($user, string $title) => UserNotification::create(['user_id' => $user->id, 'type' => 'partner.order', 'title' => ['en' => $title], 'body' => ['en' => 'Placed in the RAVU app'], 'data' => ['url' => '/partner-dashboard#orders']]);
        $seen = $make($partner, 'Old order');
        $make($other, 'Someone else');
        $make($partner, 'New app order');

        $this->actingAs($partner)->getJson('/partner/notifications/latest?after='.$seen->id)
            ->assertOk()
            ->assertJsonCount(1, 'notifications')
            ->assertJsonPath('notifications.0.data.subject', 'New app order')
            ->assertJsonPath('notifications.0.data.url', '/partner-dashboard#orders');

        $this->actingAs($partner)->getJson('/partner/notifications/latest')->assertJsonCount(2, 'notifications');
        $this->actingAs($partner)->getJson('/partner/notifications/latest?after=x')->assertStatus(422);
    }
}
