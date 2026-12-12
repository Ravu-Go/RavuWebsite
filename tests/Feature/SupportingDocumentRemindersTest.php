<?php

namespace Tests\Feature;

use App\Models\PartnerBusiness;
use App\Models\PartnerDocument;
use App\Models\UserNotification;
use App\Notifications\Channels\PortalChannel;
use App\Notifications\PartnerPortalNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class SupportingDocumentRemindersTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();
        $this->travelTo(now()->startOfSecond());
    }

    private function business(int $age = 4): PartnerBusiness
    {
        $owner = $this->makeUser(['role' => 'merchant']);

        return PartnerBusiness::forceCreate([
            'owner_id' => $owner->id, 'name' => 'Test Garage', 'business_category' => 'Garage',
            'phone' => '+255712345678', 'address' => 'Dar es Salaam', 'area_code' => 'DSM',
            'created_at' => now()->subDays($age),
        ]);
    }

    private function upload(PartnerBusiness $business, string $type): void
    {
        PartnerDocument::create([
            'key' => PartnerDocument::keyFor($business->id, $type), 'business_id' => $business->id,
            'type' => $type, 'path' => 'private/document.pdf', 'uploaded_at' => now(),
        ]);
    }

    public function test_reminders_list_only_missing_documents_and_each_milestone_is_sent_once(): void
    {
        $business = $this->business();
        $this->upload($business, 'owner_id');
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $notice = UserNotification::sole();
        $this->assertSame($business->owner_id, $notice->user_id);
        $this->assertStringContainsString('BRELA registration', $notice->body['en']);
        $this->assertStringNotContainsString("Owner's ID", $notice->body['en']);
        // The reminder prints the due date in the licence-verification timezone, so compare in the
        // same zone — otherwise this flakes when the suite runs near the EAT midnight boundary.
        $dueDate = $business->supportingDocumentsDueAt()->copy()
            ->timezone(config('partner.licence_verification.timezone'))->format('j M Y');
        $this->assertStringContainsString($dueDate, $notice->body['en']);

        $this->travel(2)->days();
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $this->assertSame(2, UserNotification::count());
        $this->assertSame(2, DB::table('system_settings')->where('key', 'like', 'website.partner.document-reminder.%')->count());
    }

    public function test_completing_uploads_stops_later_reminders(): void
    {
        $business = $this->business();
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $this->upload($business, 'owner_id');
        $this->upload($business, 'brela_registration');
        $this->travel(2)->days();
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $this->assertSame(1, UserNotification::count());
        $this->travel(1)->days();
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $this->assertSame(1, UserNotification::count());
    }

    public function test_a_missed_run_sends_only_the_nearest_reminder(): void
    {
        $this->business(6);
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $this->assertSame(1, UserNotification::count());
    }

    public function test_each_reminder_uses_both_portal_and_email_channels(): void
    {
        Notification::fake();
        $business = $this->business();
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $this->artisan('partner:document-reminders')->assertSuccessful();
        Notification::assertSentToTimes($business->owner, PartnerPortalNotification::class, 2);
        Notification::assertSentTo($business->owner, PartnerPortalNotification::class,
            fn ($notice, $channels) => $channels === [PortalChannel::class]);
        Notification::assertSentTo($business->owner, PartnerPortalNotification::class,
            fn ($notice, $channels) => $channels === ['mail']);
    }

    public function test_reminders_skip_early_locked_inactive_and_superseded_businesses(): void
    {
        $this->business(3);
        $this->business()->forceFill(['status' => 'suspended'])->save();
        $this->business()->owner->forceFill(['status' => 'suspended'])->save();
        $old = $this->business();
        $new = $old->replicate();
        $new->created_at = now();
        $new->save();
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $this->assertSame(0, UserNotification::count());
    }

    public function test_an_overdue_reminder_is_sent_once_at_the_deadline_with_only_missing_documents(): void
    {
        $business = $this->business(7);
        $this->upload($business, 'owner_id');
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $notice = UserNotification::sole();
        $this->assertStringContainsString('overdue', $notice->title['en']);
        $this->assertStringContainsString('BRELA registration', $notice->body['en']);
        $this->assertStringNotContainsString("Owner's ID", $notice->body['en']);
        $this->travel(10)->days();
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $this->assertSame(1, UserNotification::count());
    }

    public function test_completed_documents_do_not_trigger_an_overdue_notice(): void
    {
        $business = $this->business(8);
        $this->upload($business, 'owner_id');
        $this->upload($business, 'brela_registration');
        $this->artisan('partner:document-reminders')->assertSuccessful();
        $this->assertSame(0, UserNotification::count());
    }
}
