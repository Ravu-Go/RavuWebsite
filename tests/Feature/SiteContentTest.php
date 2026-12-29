<?php

namespace Tests\Feature;

use App\Models\SiteContent;
use App\Models\User;
use App\Services\SiteContentService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class SiteContentTest extends TestCase
{
    use RefreshDatabase;

    private function superAdmin(): User
    {
        return $this->makeUser(['role' => 'super_admin', 'email_verified_at' => now()]);
    }

    private function homeWith(string $eyebrow): array
    {
        $content = app(SiteContentService::class)->defaults('home');
        $content['hero']['eyebrow'] = $eyebrow;

        return $content;
    }

    public function test_public_pages_render_default_content_when_nothing_is_published(): void
    {
        $this->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Website/Home')
                ->where('content.hero.eyebrow', '')
                ->where('content.ecosystem.ctaHref', '/about-ravu')
                ->where('site.global.brand.siteName', 'Ravu')
                ->where('site.preview', false));

        foreach (['/about-ravu', '/membership', '/partners', '/support'] as $path) {
            $this->get($path)->assertOk()->assertInertia(fn (Assert $page) => $page->has('content.seo.title'));
        }
    }

    public function test_removed_pages_send_old_links_on(): void
    {
        foreach (['/for-riders', '/benefits', '/how-it-works'] as $path) {
            $this->get($path)->assertStatus(301)->assertRedirect('/membership');
        }
        $this->get('/https:/partners')->assertStatus(301)->assertRedirect('/partners');
        $this->get('/http:/partners')->assertRedirect('/partners');
    }

    public function test_visitors_can_read_the_public_pages_in_kiswahili(): void
    {
        $this->withUnencryptedCookie(SiteContentService::LOCALE_COOKIE, 'sw')
            ->get('/')
            ->assertOk()
            ->assertSee('<html lang="sw">', false)
            ->assertInertia(fn (Assert $page) => $page
                ->where('site.locale', 'sw')
                ->where('content.seo.title', 'Uanachama Mmoja, Fursa Zisizo na Kikomo')
                ->where('site.global.navigation.signInLabel', 'Ingia')
                // Links stay as they are.
                ->where('content.ecosystem.ctaHref', '/about-ravu'));

        // Every page has a translation file that matches its English shape.
        $content = app(SiteContentService::class);
        foreach (array_keys($content->pages()) as $key) {
            $this->assertFileExists(resource_path("content/sw/{$key}.json"));
            $this->assertNotSame($content->defaults($key), $content->translated($key, 'sw'), $key);
        }
    }

    public function test_unknown_languages_fall_back_to_english(): void
    {
        $this->withUnencryptedCookie(SiteContentService::LOCALE_COOKIE, 'fr')
            ->get('/')
            ->assertOk()
            ->assertSee('<html lang="en">', false)
            ->assertInertia(fn (Assert $page) => $page
                ->where('site.locale', 'en')
                ->where('site.global.navigation.signInLabel', 'Sign in'));
    }

    public function test_draft_is_private_until_published(): void
    {
        $admin = $this->superAdmin();

        $this->actingAs($admin)
            ->put('/super-admin/content/home', ['content' => $this->homeWith('DRAFT EYEBROW')])
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        // Visitors still see the live version.
        auth()->logout();
        $this->get('/')->assertInertia(fn (Assert $page) => $page->where('content.hero.eyebrow', ''));

        // The admin can preview the draft across the site.
        $this->actingAs($admin)->get('/super-admin/preview/home')->assertRedirect('/');
        $this->actingAs($admin)->get('/')->assertInertia(fn (Assert $page) => $page
            ->where('content.hero.eyebrow', 'DRAFT EYEBROW')
            ->where('site.preview', true));
        $this->actingAs($admin)->get('/super-admin/preview-exit')->assertRedirect('/super-admin');
        $this->actingAs($admin)->get('/')->assertInertia(fn (Assert $page) => $page->where('content.hero.eyebrow', ''));

        // Publishing makes it live.
        $this->actingAs($admin)->post('/super-admin/content/home/publish')->assertSessionHasNoErrors();
        auth()->logout();
        $this->get('/')->assertInertia(fn (Assert $page) => $page->where('content.hero.eyebrow', 'DRAFT EYEBROW'));

        $record = SiteContent::forPage('home');
        $this->assertNull($record->draft);
        $this->assertSame($admin->id, $record->published_by);
        $this->assertSame('published', $record->status);
        $this->assertDatabaseHas('content_entries', ['key' => 'website.home', 'status' => 'published']);
    }

    public function test_publish_can_save_and_publish_in_one_step(): void
    {
        $admin = $this->superAdmin();

        $this->actingAs($admin)->post('/super-admin/content/home/publish', ['content' => $this->homeWith('FIRST')]);
        $this->actingAs($admin)->post('/super-admin/content/home/publish', ['content' => $this->homeWith('SECOND')]);
        $this->get('/')->assertInertia(fn (Assert $page) => $page->where('content.hero.eyebrow', 'SECOND'));

        // One app content entry per page; the app's version counter moves on each change.
        $this->assertSame(1, DB::table('content_entries')->where('key', 'website.home')->count());
        $this->assertGreaterThan(1, SiteContent::forPage('home')->version);
    }

    public function test_discarding_a_draft_keeps_the_live_version(): void
    {
        $admin = $this->superAdmin();
        $this->actingAs($admin)->post('/super-admin/content/home/publish', ['content' => $this->homeWith('LIVE')]);
        $this->actingAs($admin)->put('/super-admin/content/home', ['content' => $this->homeWith('ABANDONED')]);

        $this->actingAs($admin)->delete('/super-admin/content/home/draft')->assertRedirect();

        $this->assertNull(SiteContent::forPage('home')->draft);
        $this->get('/')->assertInertia(fn (Assert $page) => $page->where('content.hero.eyebrow', 'LIVE'));
    }

    public function test_global_content_changes_navigation_for_every_page(): void
    {
        $admin = $this->superAdmin();
        $global = app(SiteContentService::class)->defaults('global');
        $global['navigation']['links'][] = ['label' => 'Careers', 'href' => '/support'];

        $this->actingAs($admin)->post('/super-admin/content/global/publish', ['content' => $global]);
        auth()->logout();

        $this->get('/membership')->assertInertia(fn (Assert $page) => $page
            ->where('site.global.navigation.links.5.label', 'Careers'));
    }

    public function test_join_opens_whatsapp_with_the_chat_number(): void
    {
        $this->get('/join')->assertRedirect('https://wa.me/255779832301?text='.rawurlencode('Hello RAVU, I would like to register my interest in RAVU membership.'));

        $version = app(\App\Http\Middleware\HandleInertiaRequests::class)->version(request());
        $this->get('/join', ['X-Inertia' => 'true', 'X-Inertia-Version' => (string) $version])
            ->assertStatus(409)
            ->assertHeader('X-Inertia-Location', 'https://wa.me/255779832301?text='.rawurlencode('Hello RAVU, I would like to register my interest in RAVU membership.'));
    }

    public function test_join_falls_back_to_support_without_a_whatsapp_number(): void
    {
        $global = app(SiteContentService::class)->defaults('global');
        $global['chat']['whatsappNumber'] = '';
        $this->actingAs($this->superAdmin())->post('/super-admin/content/global/publish', ['content' => $global]);
        auth()->logout();

        $this->get('/join')->assertRedirect('/support');
    }

    public function test_content_is_validated_against_the_page_schema(): void
    {
        $admin = $this->superAdmin();

        $content = $this->homeWith('OK');
        $content['hero']['title'] = ['not', 'text'];
        $this->actingAs($admin)->put('/super-admin/content/home', ['content' => $content])
            ->assertSessionHasErrors('content.hero.title');

        $content = $this->homeWith('OK');
        $content['slideshow']['slides'][0]['ctaHref'] = 'javascript:alert(1)';
        $this->actingAs($admin)->put('/super-admin/content/home', ['content' => $content])
            ->assertSessionHasErrors('content.slideshow.slides.0.ctaHref');

        $content = $this->homeWith('OK');
        $content['appShowcase']['image'] = '../../.env';
        $this->actingAs($admin)->put('/super-admin/content/home', ['content' => $content])
            ->assertSessionHasErrors('content.appShowcase.image');

        $this->assertDatabaseMissing('content_entries', ['key' => 'website.home']);

        // Unknown fields are dropped rather than stored.
        $content = $this->homeWith('OK');
        $content['hero']['injected'] = '<script>';
        $content['extra'] = ['x' => 1];
        $this->actingAs($admin)->put('/super-admin/content/home', ['content' => $content])->assertSessionHasNoErrors();
        $draft = SiteContent::forPage('home')->draft;
        $this->assertArrayNotHasKey('injected', $draft['hero']);
        $this->assertArrayNotHasKey('extra', $draft);
    }

    public function test_only_super_admins_can_manage_content(): void
    {
        $reviewer = $this->makeUser(['role' => 'rider', 'email_verified_at' => now()]);
        $partner = $this->makeUser(['role' => 'merchant', 'email_verified_at' => now()]);

        $this->actingAs($partner)->get('/super-admin')->assertForbidden();
        $this->actingAs($partner)->put('/super-admin/content/home', ['content' => $this->homeWith('X')])->assertForbidden();
        $this->actingAs($partner)->post('/super-admin/content/home/publish')->assertForbidden();
        $this->actingAs($partner)->get('/super-admin/preview/home')->assertForbidden();

        // An account with no portal role at all is signed out before it reaches anything.
        $this->actingAs($reviewer)->put('/super-admin/content/home', ['content' => $this->homeWith('X')])->assertRedirect('/login?signed_out=role_changed');
        auth()->logout();
        $this->put('/super-admin/content/home', ['content' => $this->homeWith('X')])->assertRedirect('/login');

        $this->assertDatabaseCount('content_entries', 0);
    }

    public function test_preview_flag_is_ignored_for_non_admins(): void
    {
        $admin = $this->superAdmin();
        $this->actingAs($admin)->put('/super-admin/content/home', ['content' => $this->homeWith('SECRET DRAFT')]);

        $partner = $this->makeUser(['role' => 'merchant', 'email_verified_at' => now()]);
        $this->actingAs($partner)
            ->withSession([SiteContentService::PREVIEW_SESSION_KEY => true])
            ->get('/')
            ->assertInertia(fn (Assert $page) => $page->where('content.hero.eyebrow', ''));
    }

    public function test_image_fields_take_site_paths_or_https_urls(): void
    {
        $admin = $this->superAdmin();

        $content = $this->homeWith('OK');
        $content['appShowcase']['image'] = 'https://cdn.ravultd.com/app-showcase.png';
        $this->actingAs($admin)->put('/super-admin/content/home', ['content' => $content])->assertSessionHasNoErrors();

        // There is no media library on the website any more.
        $this->actingAs($admin)->post('/super-admin/media')->assertNotFound();
    }

    public function test_dashboard_shows_content_status_and_partner_accounts(): void
    {
        $admin = $this->superAdmin();
        $this->makeUser(['name' => 'Mwenge Auto Spares', 'role' => 'merchant']);
        $this->makeUser(['name' => 'A rider', 'role' => 'rider']);
        $this->actingAs($admin)->put('/super-admin/content/support', ['content' => app(SiteContentService::class)->defaults('support')]);

        $this->actingAs($admin)->get('/super-admin')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Website/SuperAdminDashboard')
                ->has('pages', count(config('site_content.pages')))
                ->where('pages.5.key', 'support')
                ->where('pages.5.has_draft', true)
                ->where('partnerSummary.total', 1)
                ->where('partnerSummary.recent.0.name', 'Mwenge Auto Spares')
                ->where('editor', null));

        $this->actingAs($admin)->get('/admin')->assertRedirect('/super-admin');
    }

    public function test_content_section_sends_only_the_draft_being_edited(): void
    {
        $admin = $this->superAdmin();

        $this->actingAs($admin)->get('/super-admin?section=content&page=support')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('editor.key', 'support')
                ->has('editor.draft.intro')
                ->missing('documents'));

        // Missing or unknown page keys open the home page instead of failing.
        $this->actingAs($admin)->get('/super-admin?section=content&page=nope')
            ->assertInertia(fn (Assert $page) => $page->where('editor.key', 'home'));

        // Switching pages is a partial reload that carries only the editor.
        $this->actingAs($admin)
            ->withHeaders([
                'X-Inertia' => 'true',
                'X-Inertia-Version' => (string) app(\App\Http\Middleware\HandleInertiaRequests::class)->version(request()),
                'X-Inertia-Partial-Component' => 'Website/SuperAdminDashboard', 'X-Inertia-Partial-Data' => 'editor',
            ])
            ->get('/super-admin?section=content&page=home')
            ->assertOk()
            ->assertJsonPath('props.editor.key', 'home')
            ->assertJsonMissingPath('props.revisions')
            ->assertJsonMissingPath('props.partnerSummary');
    }
}
