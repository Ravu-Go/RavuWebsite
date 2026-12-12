<?php

namespace Tests\Feature;

use App\Models\PartnerLogo;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PartnerLogoTest extends TestCase
{
    use RefreshDatabase;

    private function partner(string $status): array
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        $shop = (int) DB::table('shops')->insertGetId(['owner_id' => $partner->id, 'name' => 'Juma Garage', 'business_category' => 'Automotive',
            'phone' => '+255712345678', 'address' => 'Kariakoo', 'area_code' => 'DAR', 'status' => $status, 'created_at' => now(), 'updated_at' => now()]);

        return [$partner, $shop];
    }

    public function test_a_partner_adds_replaces_and_removes_an_optional_logo_without_a_new_review(): void
    {
        Storage::fake(config('partner.documents_disk'));
        $disk = Storage::disk(config('partner.documents_disk'));
        [$partner, $shop] = $this->partner('approved');

        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page->where('business.logo_url', null));

        $this->actingAs($partner)->post('/partner/business/logo', ['file' => UploadedFile::fake()->image('logo.png', 400, 400)])->assertSessionHasNoErrors();
        $first = PartnerLogo::forBusiness($shop);
        $this->assertNotNull($first);
        $disk->assertExists($first->path);
        $this->assertSame('approved', DB::table('shops')->where('id', $shop)->value('status'));
        $this->actingAs($partner)->get('/partner/business/logo')->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('business.logo_url', fn ($url) => str_contains((string) $url, '/partner/business/logo?v=')));

        // A replacement deletes the old file.
        $this->actingAs($partner)->post('/partner/business/logo', ['file' => UploadedFile::fake()->image('logo.jpg', 300, 300)])->assertSessionHasNoErrors();
        $second = PartnerLogo::forBusiness($shop);
        $disk->assertMissing($first->path);
        $disk->assertExists($second->path);
        $this->assertSame(1, PartnerLogo::count());

        // Members see the logo of a listed business; anyone else's is not found.
        $this->app['auth']->forgetGuards();
        $this->get("/benefits/businesses/{$shop}/logo")->assertOk();

        $this->actingAs($partner)->delete('/partner/business/logo')->assertSessionHasNoErrors();
        $this->assertNull(PartnerLogo::forBusiness($shop));
        $disk->assertMissing($second->path);
        $this->app['auth']->forgetGuards();
        $this->get("/benefits/businesses/{$shop}/logo")->assertNotFound();
    }

    public function test_only_pictures_are_accepted_and_unapproved_logos_stay_private(): void
    {
        Storage::fake(config('partner.documents_disk'));
        [$partner, $shop] = $this->partner('pending');
        $other = $this->makeUser(['role' => 'merchant']);

        $this->actingAs($partner)->post('/partner/business/logo', ['file' => UploadedFile::fake()->create('logo.pdf', 20, 'application/pdf')])->assertSessionHasErrors('file');
        $this->actingAs($partner)->post('/partner/business/logo', ['file' => UploadedFile::fake()->image('big.png')->size(3000)])->assertSessionHasErrors('file');
        $this->actingAs($other)->post('/partner/business/logo', ['file' => UploadedFile::fake()->image('logo.png')])->assertSessionHasErrors('business');
        $this->assertSame(0, PartnerLogo::count());

        $this->actingAs($partner)->post('/partner/business/logo', ['file' => UploadedFile::fake()->image('logo.png')])->assertSessionHasNoErrors();
        $this->assertSame('pending', DB::table('shops')->where('id', $shop)->value('status'));
        $this->actingAs($other)->get('/partner/business/logo')->assertNotFound();
        $this->app['auth']->forgetGuards();
        $this->get("/benefits/businesses/{$shop}/logo")->assertNotFound();
    }
}
