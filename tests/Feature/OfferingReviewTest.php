<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\Offering;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class OfferingReviewTest extends TestCase
{
    use RefreshDatabase;

    private function partnerWithOffering(string $name = 'Oil change', array $extra = []): array
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        DB::table('shops')->insert(['owner_id' => $partner->id, 'name' => 'Juma Garage', 'business_category' => 'Automotive', 'phone' => '+255712345678',
            'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($partner)->post('/partner/offerings', array_replace(['kind' => 'service', 'name' => $name, 'category' => 'Maintenance',
            'description' => 'Engine oil and filter', 'pricing_model' => 'fixed', 'price_tzs' => 50000, 'availability' => 'available'], $extra))
            ->assertSessionHasNoErrors();

        return [$partner, Offering::where('name', $name)->sole()];
    }

    private function admin(): User
    {
        return $this->makeUser(['role' => 'administrator']);
    }

    public function test_admins_see_the_queue_and_approve_an_offering_on_its_own(): void
    {
        Storage::fake(config('partner.documents_disk'));
        [$partner, $offering] = $this->partnerWithOffering('Oil change', ['image' => UploadedFile::fake()->image('oil.jpg')]);
        $admin = $this->admin();

        $this->actingAs($admin)->get('/super-admin?section=offerings')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('partnerSummary.offerings_to_review', 1)
            ->where('offeringReviews.filter', 'pending')
            ->where('offeringReviews.counts.pending', 1)
            ->has('offeringReviews.items', 1)
            ->where('offeringReviews.items.0.name', 'Oil change')
            ->where('offeringReviews.items.0.business.name', 'Juma Garage')
            ->where('offeringReviews.items.0.business.status', 'pending')
            ->where('offeringReviews.items.0.image_url', fn ($url) => str_contains($url, "/super-admin/offerings/{$offering->id}/image")));
        $this->actingAs($admin)->get("/super-admin/offerings/{$offering->id}/image")->assertOk();

        $this->actingAs($admin)->post("/super-admin/offerings/{$offering->id}/approve", ['version' => $offering->version])
            ->assertSessionHasNoErrors()->assertSessionHas('success');

        $offering->refresh();
        $this->assertSame('approved', $offering->review_status);
        $this->assertSame($admin->id, (int) $offering->reviewed_by);
        $this->assertNotNull($offering->reviewed_at);
        // The business itself is still waiting for its own review.
        $this->assertSame('pending', DB::table('shops')->value('status'));
        $this->assertSame(1, ActivityLog::where('action', 'offering_reviewed')->count());

        $this->actingAs($admin)->get('/super-admin?section=offerings')->assertInertia(fn (Assert $page) => $page
            ->where('partnerSummary.offerings_to_review', 0)->has('offeringReviews.items', 0));
        $this->actingAs($admin)->get('/super-admin?section=offerings&review=approved&q=juma')->assertInertia(fn (Assert $page) => $page
            ->has('offeringReviews.items', 1));
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page->where('offerings.0.review_status', 'approved'));
    }

    public function test_rejecting_needs_a_reason_the_partner_sees_and_an_edit_sends_it_back(): void
    {
        [$partner, $offering] = $this->partnerWithOffering();
        $admin = $this->admin();

        $this->actingAs($admin)->post("/super-admin/offerings/{$offering->id}/reject", ['version' => $offering->version])->assertSessionHasErrors('reason');
        $this->actingAs($admin)->post("/super-admin/offerings/{$offering->id}/reject", ['version' => $offering->version, 'reason' => 'Add a picture of the service.'])
            ->assertSessionHasNoErrors();
        $offering->refresh();
        $this->assertSame('rejected', $offering->review_status);
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('offerings.0.review_status', 'rejected')->where('offerings.0.review_reason', 'Add a picture of the service.'));

        // The partner fixes it: it goes back to the queue, and a decision on the old details is refused.
        $this->actingAs($partner)->post("/partner/offerings/{$offering->id}", ['kind' => 'service', 'name' => 'Oil change', 'category' => 'Maintenance',
            'description' => 'Engine oil, filter and a check of all fluids', 'pricing_model' => 'fixed', 'price_tzs' => 50000, 'availability' => 'available',
            'version' => $offering->version])->assertSessionHasNoErrors();
        $this->assertSame('pending', $offering->fresh()->review_status);
        $this->actingAs($admin)->post("/super-admin/offerings/{$offering->id}/approve", ['version' => $offering->version])->assertSessionHasErrors('offering');
        $this->assertSame('pending', $offering->fresh()->review_status);
        $this->actingAs($admin)->post("/super-admin/offerings/{$offering->id}/approve", ['version' => $offering->fresh()->version])->assertSessionHasNoErrors();
        $this->assertSame('approved', $offering->fresh()->review_status);
        $this->assertNull($offering->fresh()->review_reason);
    }

    public function test_only_super_admins_review_and_archived_offerings_wait(): void
    {
        Storage::fake(config('partner.documents_disk'));
        [$partner, $offering] = $this->partnerWithOffering('Oil change', ['image' => UploadedFile::fake()->image('oil.jpg')]);
        [$other] = $this->partnerWithOffering('Car wash');

        $this->actingAs($partner)->post("/super-admin/offerings/{$offering->id}/approve", ['version' => 1])->assertForbidden();
        $this->actingAs($other)->get("/super-admin/offerings/{$offering->id}/image")->assertForbidden();
        $this->actingAs($other)->get("/partner/offerings/{$offering->id}/image")->assertNotFound();
        $this->assertSame('pending', $offering->fresh()->review_status);

        $this->actingAs($partner)->post("/partner/offerings/{$offering->id}/archive")->assertSessionHasNoErrors();
        $admin = $this->admin();
        $this->actingAs($admin)->post("/super-admin/offerings/{$offering->id}/approve", ['version' => $offering->fresh()->version])->assertSessionHasErrors('offering');
        $this->actingAs($admin)->get('/super-admin?section=offerings')->assertInertia(fn (Assert $page) => $page
            ->has('offeringReviews.items', 1)->where('offeringReviews.items.0.name', 'Car wash'));
        $this->actingAs($admin)->get('/super-admin?section=offerings&review=archived')->assertInertia(fn (Assert $page) => $page
            ->has('offeringReviews.items', 1)->where('offeringReviews.items.0.name', 'Oil change'));
    }
}
