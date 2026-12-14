<?php

namespace Tests\Feature;

use App\Http\Controllers\PartnerBusinessController;
use App\Http\Middleware\EndRevokedSessions;
use App\Models\ActivityLog;
use App\Models\PartnerBranchProfile;
use App\Models\PartnerBusiness;
use App\Models\PartnerBusinessProfile;
use App\Models\PartnerBusinessType;
use App\Models\PartnerDocument;
use App\Models\PartnerOfferTypes;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Partner business registration: the RAVU app's shop and shop_locations rows, plus documents
 * kept privately on the website.
 */
class PartnerBusinessRegistrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_duplicate_tin_is_rejected_without_changing_the_original_business(): void
    {
        $first = $this->partner();
        $this->actingAs($first)->post('/partner/business', $this->details())->assertSessionHasNoErrors();
        $second = $this->partner();
        $this->actingAs($second)->post('/partner/business', $this->details())->assertSessionHasErrors('tin');
        $this->assertSame(1, PartnerBusiness::count());
    }

    public function test_missing_branch_tables_do_not_make_a_registered_business_look_unregistered(): void
    {
        $partner = $this->partner();
        $this->actingAs($partner)->post('/partner/business', $this->details())->assertSessionHasNoErrors();
        Schema::drop('shop_locations');
        $this->get('/partner-dashboard')->assertInertia(fn ($page) => $page
            ->where('business_available', true)
            ->where('business.name', 'Juma Garage')
            ->where('documents.0.type', 'business_licence')
            ->where('business.locations', []));
    }

    public function test_a_failed_business_read_is_reported_as_unavailable_instead_of_a_new_registration(): void
    {
        $partner = $this->partner();
        Schema::drop('shops');
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn ($page) => $page
            ->where('business_available', false)
            ->where('documents.0.type', 'business_licence')
            ->where('documents.1.type', 'tin_certificate'));
    }

    public function test_a_failed_area_lookup_does_not_hide_the_saved_business_documents_or_categories(): void
    {
        Storage::fake('local');
        $partner = $this->partner();
        $this->actingAs($partner)->post('/partner/business', $this->details())->assertSessionHasNoErrors();
        $this->post('/partner/business/documents/tin_certificate', [
            'file' => UploadedFile::fake()->create('tin.pdf', 100, 'application/pdf'),
        ])->assertSessionHasNoErrors();
        DB::table('partner_categories')->insert(['name' => 'Database category']);
        DB::listen(function ($query) {
            if (str_contains($query->sql, 'from "operating_areas"')) {
                throw new \RuntimeException('Operating area lookup unavailable');
            }
        });

        $this->get('/partner-dashboard')->assertInertia(fn ($page) => $page
            ->where('business.name', 'Juma Garage')
            ->where('documents.1.file.name', 'tin.pdf')
            ->where('categories', ['Database category']));
    }

    public function test_operating_areas_can_use_the_is_active_flag(): void
    {
        Schema::table('operating_areas', fn ($table) => $table->renameColumn('active', 'is_active'));
        DB::table('operating_areas')->insert([
            ['code' => 'DSM', 'name' => '{"en":"Dar es Salaam"}', 'is_active' => true],
            ['code' => 'OLD', 'name' => '{"en":"Closed"}', 'is_active' => false],
        ]);
        $this->assertSame([['code' => 'DSM', 'name' => 'Dar es Salaam']], PartnerBusinessController::areaOptions()->all());
    }

    public function test_the_business_says_whether_it_offers_products_services_or_both(): void
    {
        $partner = $this->partner();

        // At least one is required, and only products or services.
        $this->actingAs($partner)->post('/partner/business', $this->details(['offer_types' => []]))->assertSessionHasErrors(['offer_types' => 'Choose products, services or both.']);
        $this->actingAs($partner)->post('/partner/business', $this->details(['offer_types' => ['rentals']]))->assertSessionHasErrors('offer_types.0');
        $this->assertNull(PartnerBusiness::ownedBy($partner));

        $this->actingAs($partner)->post('/partner/business', $this->details(['offer_types' => ['service', 'product']]))
            ->assertSessionHasNoErrors()->assertSessionHas('success', 'Business registered. Next, upload your documents, then add your offerings.');
        $business = PartnerBusiness::ownedBy($partner);
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page->where('business.offer_types', ['product', 'service']));

        // Changing only this is not a change RAVU reviews: an approved business stays approved.
        $business->forceFill(['status' => 'approved'])->save();
        $this->actingAs($partner)->post('/partner/business', $this->details(['offer_types' => ['service']]))
            ->assertSessionHasNoErrors()->assertSessionHas('success', 'Business details saved.');
        $this->assertSame('approved', $business->fresh()->status);
        $this->assertSame(['service'], PartnerOfferTypes::forBusiness($business->id));
        $this->actingAs($partner)->post('/partner/business', $this->details(['offer_types' => ['service']]))->assertSessionHas('success', 'No changes to save.');
    }

    public function test_the_business_chooses_a_type_from_the_list_beside_its_category(): void
    {
        $partner = $this->partner();

        $this->actingAs($partner)->post('/partner/business', $this->details(['business_type' => '']))->assertSessionHasErrors(['business_type' => 'Choose your business category.']);
        $this->actingAs($partner)->post('/partner/business', $this->details(['business_type' => 'Space travel']))->assertSessionHasErrors(['business_type' => 'Choose a business category from the list.']);
        $this->assertNull(PartnerBusiness::ownedBy($partner));

        $this->actingAs($partner)->post('/partner/business', $this->details())->assertSessionHasNoErrors();
        $business = PartnerBusiness::ownedBy($partner);
        $this->assertSame('Garage and repairs', $business->business_category);
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('business.business_type', 'Maintenance & repairs')
            ->where('business_types', config('partner.business_types')));

        // The type is the partner's own grouping: changing only it keeps an approved business approved.
        $business->forceFill(['status' => 'approved'])->save();
        $this->actingAs($partner)->post('/partner/business', $this->details(['business_type' => 'Spare parts']))
            ->assertSessionHasNoErrors()->assertSessionHas('success', 'Business details saved.');
        $this->assertSame('approved', $business->fresh()->status);
        $this->assertSame('Spare parts', PartnerBusinessType::forBusiness($business->id));
    }

    public function test_a_partner_records_the_brela_number_location_coverage_and_hours(): void
    {
        $partner = $this->partner();

        $this->actingAs($partner)->post('/partner/business', $this->details([
            'brela_number' => '', 'region' => 'Atlantis', 'district' => 'Kinondoni',
        ]))->assertSessionHasErrors(['brela_number' => 'Enter your BRELA registration number.', 'region']);
        // A district must be in the region chosen.
        $this->actingAs($partner)->post('/partner/business', $this->details(['region' => 'Arusha', 'district' => 'Kinondoni']))
            ->assertSessionHasErrors(['district' => 'Choose a district in the region you chose.']);
        // A point outside Tanzania (latitude typed without its minus) and an open day without times.
        $this->actingAs($partner)->post('/partner/business', $this->details([
            'latitude' => '6.79', 'longitude' => '39.2',
            'coverage' => 'regions', 'coverage_regions' => [],
            'operating_hours' => ['mon' => ['mode' => 'open', 'opens' => '08:00', 'closes' => '']],
        ]))->assertSessionHasErrors(['latitude', 'coverage_regions', 'operating_hours.mon.closes']);
        $this->assertNull(PartnerBusiness::ownedBy($partner));

        $this->actingAs($partner)->post('/partner/business', $this->details([
            'brela_number' => ' 154 321 ', 'latitude' => '-6.7924', 'longitude' => '39.2083',
            'coverage' => 'regions', 'coverage_regions' => ['Pwani', 'Dar es Salaam'],
            'operating_hours' => [
                'sun' => ['mode' => 'closed', 'opens' => '09:00'],
                'mon' => ['mode' => 'open', 'opens' => '08:00', 'closes' => '18:00'],
                'tue' => ['mode' => '24h'],
                'wed' => ['mode' => ''],
            ],
        ]))->assertSessionHasNoErrors();
        $business = PartnerBusiness::ownedBy($partner);
        $profile = PartnerBusinessProfile::forBusiness($business->id);
        $this->assertSame('154 321', $profile['brela_number']);
        $this->assertSame(['Dar es Salaam', 'Pwani'], $profile['coverage_regions']);
        $this->assertSame([
            'mon' => ['mode' => 'open', 'opens' => '08:00', 'closes' => '18:00'],
            'tue' => ['mode' => '24h'],
            'sun' => ['mode' => 'closed'],
        ], $profile['operating_hours']);
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('business.brela_number', '154 321')
            ->where('business.region', 'Dar es Salaam')
            ->where('business.district', 'Kinondoni')
            ->where('business.latitude', -6.7924)
            ->where('business.longitude', 39.2083)
            ->where('regions.Arusha', config('tanzania.regions.Arusha')));

        // Hours and coverage are the partner's own description: an approved business stays approved.
        $business->forceFill(['status' => 'approved'])->save();
        $this->actingAs($partner)->post('/partner/business', $this->details([
            'brela_number' => '154 321', 'latitude' => '-6.7924', 'longitude' => '39.2083', 'coverage' => 'nationwide',
        ]))->assertSessionHasNoErrors()->assertSessionHas('success', 'Business details saved.');
        $this->assertSame('approved', $business->fresh()->status);
        $this->assertNull(PartnerBusinessProfile::forBusiness($business->id)['operating_hours']);

        // The registration number and location are registered details: a change goes back for review.
        $this->actingAs($partner)->post('/partner/business', $this->details([
            'brela_number' => '154 321', 'latitude' => '-6.7924', 'longitude' => '39.2083', 'coverage' => 'nationwide',
            'region' => 'Dar es Salaam', 'district' => 'Ubungo',
        ]))->assertSessionHasNoErrors()->assertSessionHas('success', 'Business details saved. RAVU will review the changes.');
        $this->assertSame('pending', $business->fresh()->status);
        $this->assertSame('Ubungo', PartnerBusinessProfile::forBusiness($business->id)['district']);
    }

    public function test_a_brela_number_belongs_to_one_business(): void
    {
        $this->actingAs($this->partner())->post('/partner/business', $this->details())->assertSessionHasNoErrors();
        $this->actingAs($this->partner())->post('/partner/business', $this->details(['tin' => '987-654-321', 'business_licence_number' => 'BL-2026-0099', 'brela_number' => '154321']))
            ->assertSessionHasErrors(['brela_number' => 'Another business is already registered with this BRELA number.']);
        $this->assertSame(1, PartnerBusiness::count());
    }

    public function test_each_branch_has_its_region_district_and_gps_point(): void
    {
        $partner = $this->partner();
        $this->actingAs($partner)->post('/partner/business', $this->details(['latitude' => '-6.7924', 'longitude' => '39.2083']))->assertSessionHasNoErrors();
        $business = PartnerBusiness::ownedBy($partner);
        $main = $business->locations()->sole();

        // Until its own details are saved, the main location starts from the business's location.
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('business.locations.0.region', 'Dar es Salaam')
            ->where('business.locations.0.district', 'Kinondoni')
            ->where('business.locations.0.latitude', -6.7924));

        $mainRow = ['id' => $main->id, 'label' => 'Main', 'address' => 'Kawawa Road', 'area_code' => 'Kinondoni', 'is_primary' => true, 'region' => 'Dar es Salaam', 'district' => 'Kinondoni'];
        $this->actingAs($partner)->put('/partner/business/branches', ['locations' => [
            $mainRow,
            ['label' => 'Arusha', 'address' => 'Sokoine Road', 'area_code' => 'Kinondoni', 'region' => 'Arusha', 'district' => 'Kinondoni', 'latitude' => '3.37'],
        ]])->assertSessionHasErrors([
            'locations.1.district' => 'Choose a district in the region you chose.',
            'locations.1.latitude',
        ]);

        $this->actingAs($partner)->put('/partner/business/branches', ['locations' => [
            $mainRow,
            ['label' => 'Arusha', 'address' => 'Sokoine Road', 'area_code' => 'Kinondoni', 'region' => 'Arusha', 'district' => 'Arusha City', 'latitude' => '-3.3869', 'longitude' => '36.6830'],
        ]])->assertSessionHasNoErrors();
        $arusha = $business->locations()->where('label', 'Arusha')->sole();
        $this->assertSame(
            ['region' => 'Arusha', 'district' => 'Arusha City', 'latitude' => -3.3869, 'longitude' => 36.683],
            PartnerBranchProfile::forLocations([$arusha->id])->get($arusha->id),
        );
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('business.locations.0.latitude', null)
            ->where('business.locations.1.district', 'Arusha City'));

        // A removed branch's details go with it.
        $this->actingAs($partner)->put('/partner/business/branches', ['locations' => [$mainRow]])->assertSessionHasNoErrors();
        $this->assertTrue(PartnerBranchProfile::forLocations([$arusha->id])->isEmpty());
    }

    private function details(array $overrides = []): array
    {
        return [
            'name' => 'Juma Garage', 'business_category' => 'Garage and repairs', 'description' => 'Boda boda servicing',
            'phone' => '0712 345 678', 'address' => 'Kawawa Road, Kinondoni', 'area_code' => 'Kinondoni',
            'tin' => '123-456-789', 'business_licence_number' => 'BL-2026-0042',
            'business_licence_expires_on' => now()->addYear()->format('Y-m-d'), 'consent_confirmed' => true,
            'brela_number' => '154321', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni',
            'offer_types' => ['product', 'service'],
            'business_type' => 'Maintenance & repairs',
            ...$overrides,
        ];
    }

    private function partner(array $attributes = []): User
    {
        return $this->makeUser(['role' => 'merchant', ...$attributes]);
    }

    public function test_only_the_licence_and_tin_are_required_for_initial_verification(): void
    {
        $partner = $this->partner();
        $this->actingAs($partner)->post('/partner/business', $this->details())->assertSessionHasNoErrors();
        $business = PartnerBusiness::sole();
        $due = $business->created_at->copy()->addWeek()->toIso8601String();

        $this->get('/partner-dashboard')->assertInertia(fn ($page) => $page
            ->where('documents.0.type', 'business_licence')
            ->where('documents.0.required', true)
            ->where('documents.1.type', 'tin_certificate')
            ->where('documents.1.required', true)
            ->where('documents.2.type', 'brela_registration')
            ->where('documents.2.required', false)
            ->where('documents.3.type', 'owner_id')
            ->where('documents.3.required', false)
            ->where('business.supporting_documents_due_at', $due));

        // The date is anchored to registration, not moved by edits or follow-up uploads.
        $this->travel(8)->days();
        Storage::fake('local');
        $this->withSession([EndRevokedSessions::IDLE_KEY => now()->timestamp])
            ->post('/partner/business/documents/owner_id', [
                'file' => UploadedFile::fake()->create('owner-id.pdf', 100, 'application/pdf'),
            ])->assertSessionHasNoErrors();
        $this->get('/partner-dashboard')->assertInertia(fn ($page) => $page
            ->where('business.supporting_documents_due_at', $due)
            ->where('documents.3.file.name', 'owner-id.pdf'));
    }

    public function test_a_partner_registers_their_business_with_the_apis_rules(): void
    {
        $partner = $this->partner();

        $this->actingAs($partner)->post('/partner/business', $this->details([
            'tin' => '12345', 'phone' => '12', 'business_licence_expires_on' => now()->subDay()->format('Y-m-d'), 'consent_confirmed' => false,
        ]))->assertSessionHasErrors(['tin', 'phone', 'business_licence_expires_on', 'consent_confirmed']);
        $this->assertSame(0, PartnerBusiness::count());

        $this->actingAs($partner)->post('/partner/business', $this->details())->assertSessionHasNoErrors()->assertRedirect();

        $business = PartnerBusiness::sole();
        $this->assertSame($partner->id, $business->owner_id);
        $this->assertSame('pending', $business->status);
        $this->assertSame('123456789', $business->tin);
        $this->assertSame('+255712345678', $business->phone);
        $this->assertTrue($business->consent_confirmed);
        $this->assertSame(1, $business->version);
        // Like the API: a new business gets one primary location at its registered address.
        $this->assertSame([['Main location', 'Kawawa Road, Kinondoni', true]], $business->locations->map(fn ($l) => [$l->label, $l->address, $l->is_primary])->all());

        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn ($page) => $page
            ->where('business.name', 'Juma Garage')
            ->where('business.tin', '123-456-789')
            ->where('business.status', 'pending')
            ->where('documents.0.type', 'business_licence')
            ->where('documents.0.file', null));
    }

    public function test_changing_a_reviewed_business_sends_it_back_for_review(): void
    {
        $partner = $this->partner();
        $this->actingAs($partner)->post('/partner/business', $this->details());
        $business = PartnerBusiness::sole();
        $business->forceFill(['status' => 'approved', 'review_reason' => 'All documents checked', 'reviewed_at' => now()])->save();

        $this->actingAs($partner)->post('/partner/business', $this->details())->assertSessionHas('success', 'No changes to save.');
        $this->assertSame('approved', $business->fresh()->status);

        $this->actingAs($partner)->post('/partner/business', $this->details(['address' => 'Morogoro Road']))->assertSessionHasNoErrors();
        $business->refresh();
        $this->assertSame('pending', $business->status);
        $this->assertNull($business->review_reason);
        $this->assertSame(2, $business->version);

        $business->forceFill(['status' => 'suspended'])->save();
        $this->actingAs($partner)->post('/partner/business', $this->details(['name' => 'New name']))->assertSessionHasErrors('business');
        $this->assertSame('Juma Garage', $business->fresh()->name);
    }

    public function test_branches_share_the_business_tin_and_licence_unless_they_have_their_own(): void
    {
        $partner = $this->partner();
        $this->actingAs($partner)->put('/partner/business/branches', ['locations' => [['label' => 'Main', 'address' => 'A', 'area_code' => 'Ilala']]])
            ->assertSessionHasErrors('business');
        $this->actingAs($partner)->post('/partner/business', $this->details());

        $this->actingAs($partner)->put('/partner/business/branches', ['locations' => [
            ['label' => 'Kinondoni', 'address' => 'Kawawa Road', 'area_code' => 'Kinondoni', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni', 'uses_business_tin' => false, 'uses_business_licence' => true],
        ]])->assertSessionHasErrors('locations.0.tin');
        $this->actingAs($partner)->put('/partner/business/branches', ['locations' => [
            ['label' => 'A', 'address' => 'A', 'area_code' => 'Ilala', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni', 'is_primary' => true],
            ['label' => 'B', 'address' => 'B', 'area_code' => 'Ilala', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni', 'is_primary' => true],
        ]])->assertSessionHasErrors('locations');

        $this->actingAs($partner)->put('/partner/business/branches', ['locations' => [
            ['label' => 'Kariakoo', 'address' => 'Msimbazi Street', 'area_code' => 'Ilala', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni', 'phone' => '0754 111 222', 'is_primary' => false,
                'uses_business_tin' => false, 'tin' => '987 654 321', 'uses_business_licence' => true, 'business_licence_number' => 'ignored'],
            ['label' => 'Kinondoni', 'address' => 'Kawawa Road', 'area_code' => 'Kinondoni', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni', 'is_primary' => true, 'uses_business_tin' => true, 'uses_business_licence' => true],
        ]])->assertSessionHasNoErrors();

        $locations = PartnerBusiness::sole()->locations;
        $this->assertSame(['Kinondoni', 'Kariakoo'], $locations->pluck('label')->all()); // primary first
        $kariakoo = $locations->firstWhere('label', 'Kariakoo');
        $this->assertSame('987654321', $kariakoo->tin);
        $this->assertSame('+255754111222', $kariakoo->phone);
        $this->assertNull($kariakoo->business_licence_number); // shares the business licence, so nothing stored twice
        $this->assertNull($locations->firstWhere('label', 'Kinondoni')->tin);
    }

    public function test_branches_keep_their_ids_when_saved_again(): void
    {
        $partner = $this->partner();
        $this->actingAs($partner)->post('/partner/business', $this->details());
        $main = PartnerBusiness::sole()->locations->sole();

        $this->actingAs($partner)->put('/partner/business/branches', ['locations' => [
            ['id' => $main->id, 'label' => 'Kinondoni', 'address' => 'Kawawa Road', 'area_code' => 'Kinondoni', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni', 'is_primary' => false],
            ['label' => 'Kariakoo', 'address' => 'Msimbazi Street', 'area_code' => 'Ilala', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni', 'is_primary' => true],
        ]])->assertSessionHasNoErrors();

        $locations = PartnerBusiness::sole()->locations;
        $this->assertSame(['Kariakoo', 'Kinondoni'], $locations->pluck('label')->all());
        $this->assertSame($main->id, $locations->firstWhere('label', 'Kinondoni')->id); // updated in place
        $this->assertFalse($locations->firstWhere('label', 'Kinondoni')->is_primary);

        // A branch left out is removed; an id from another business is refused.
        $kariakoo = $locations->firstWhere('label', 'Kariakoo');
        $this->actingAs($partner)->put('/partner/business/branches', ['locations' => [
            ['id' => $kariakoo->id, 'label' => 'Kariakoo', 'address' => 'Msimbazi Street', 'area_code' => 'Ilala', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni', 'is_primary' => true],
        ]])->assertSessionHasNoErrors();
        $this->assertSame([$kariakoo->id], PartnerBusiness::sole()->locations->pluck('id')->all());
        $this->actingAs($partner)->put('/partner/business/branches', ['locations' => [
            ['id' => 999, 'label' => 'X', 'address' => 'X', 'area_code' => 'Ilala'],
        ]])->assertSessionHasErrors('locations.0.id');
    }

    public function test_a_branch_with_its_own_licence_attaches_that_licence(): void
    {
        Storage::fake('local');
        $partner = $this->partner(['name' => 'Juma']);
        $this->actingAs($partner)->post('/partner/business', $this->details());
        $main = PartnerBusiness::sole()->locations->sole();
        $branch = fn (array $overrides = []) => ['label' => 'Mlimani', 'address' => 'Sam Nujoma Road', 'area_code' => 'Kinondoni', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni', 'uses_business_licence' => false,
            'business_licence_number' => 'BL-2026-0099', 'business_licence_expires_on' => now()->addYear()->format('Y-m-d'), ...$overrides];

        $this->actingAs($partner)->put('/partner/business/branches', ['locations' => [
            ['id' => $main->id, 'label' => 'Main', 'address' => 'Kawawa Road', 'area_code' => 'Kinondoni', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni', 'is_primary' => true],
            $branch(),
        ]])->assertSessionHasNoErrors();
        $mlimani = PartnerBusiness::sole()->locations->firstWhere('label', 'Mlimani');

        // Only a branch with its own licence takes a licence document, and only the owner's.
        $this->actingAs($partner)->postJson("/partner/business/branches/{$main->id}/licence", ['file' => UploadedFile::fake()->create('l.pdf', 50, 'application/pdf')])
            ->assertStatus(422)->assertJsonValidationErrors('file');
        $this->actingAs($this->partner())->postJson("/partner/business/branches/{$mlimani->id}/licence", ['file' => UploadedFile::fake()->create('l.pdf', 50, 'application/pdf')])
            ->assertStatus(422)->assertJsonValidationErrors('business');

        $this->actingAs($partner)->postJson("/partner/business/branches/{$mlimani->id}/licence", ['file' => UploadedFile::fake()->create('Mlimani licence.pdf', 80, 'application/pdf')])
            ->assertOk()->assertJsonPath('message', 'Licence for Mlimani uploaded.');
        $document = PartnerDocument::where('key', PartnerDocument::keyForBranch($mlimani->business->id, $mlimani->id))->sole();
        $this->assertSame(PartnerDocument::BRANCH_LICENCE, $document->type);
        $this->assertSame($mlimani->id, $document->location_id);
        Storage::disk('local')->assertExists($document->path);

        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn ($page) => $page
            ->where('business.locations.1.label', 'Mlimani')
            ->where('business.locations.1.licence_file.name', 'Mlimani licence.pdf')
            ->where('business.locations.0.licence_file', null)
            ->where('documents.0.file', null)); // the business licence itself is still not uploaded
        $this->actingAs($partner)->get("/partner/business/branches/{$mlimani->id}/licence")->assertOk()->assertHeader('Content-Type', 'application/pdf');

        $admin = $this->makeUser(['role' => 'super_admin', 'email' => 'admin@ravu.test']);
        $url = "/super-admin/partner-businesses/{$mlimani->business->id}/branches/{$mlimani->id}/licence";
        $this->actingAs($admin)->get('/super-admin?section=partners')->assertInertia(fn ($page) => $page
            // recent.0 is the other partner made above (newest first); Juma is next.
            ->where('partnerSummary.recent.1.business.branches', 2)
            ->where('partnerSummary.recent.1.business.branch_licences.0.label', 'Mlimani')
            ->where('partnerSummary.recent.1.business.branch_licences.0.url', $url));
        $this->actingAs($admin)->get($url)->assertOk();
        $this->actingAs($partner)->get($url)->assertForbidden();

        // Saving the branch with the business licence again drops its own licence and file.
        $this->actingAs($partner)->put('/partner/business/branches', ['locations' => [
            ['id' => $main->id, 'label' => 'Main', 'address' => 'Kawawa Road', 'area_code' => 'Kinondoni', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni', 'is_primary' => true],
            $branch(['id' => $mlimani->id, 'uses_business_licence' => true]),
        ]])->assertSessionHasNoErrors();
        $this->assertSame(0, PartnerDocument::count());
        Storage::disk('local')->assertMissing($document->path);
        $this->assertNull($mlimani->fresh()->business_licence_number);
    }

    public function test_documents_are_private_files_one_per_type(): void
    {
        Storage::fake('local');
        $partner = $this->partner();
        $pdf = fn (string $name = 'licence.pdf') => UploadedFile::fake()->create($name, 200, 'application/pdf');

        $this->actingAs($partner)->post('/partner/business/documents/tin_certificate', ['file' => $pdf()])->assertSessionHasErrors('business');
        $this->actingAs($partner)->post('/partner/business', $this->details());
        $business = PartnerBusiness::sole();
        $business->forceFill(['status' => 'approved'])->save();

        $this->actingAs($partner)->post('/partner/business/documents/passport_photo', ['file' => $pdf()])->assertNotFound();
        $this->actingAs($partner)->post('/partner/business/documents/tin_certificate', ['file' => UploadedFile::fake()->create('notes.txt', 5, 'text/plain')])
            ->assertSessionHasErrors('file');
        $this->actingAs($partner)->post('/partner/business/documents/tin_certificate', ['file' => UploadedFile::fake()->create('big.pdf', 6000, 'application/pdf')])
            ->assertSessionHasErrors('file');

        $this->actingAs($partner)->post('/partner/business/documents/tin_certificate', ['file' => $pdf('TIN cert.pdf')])->assertSessionHasNoErrors();
        $first = PartnerDocument::sole();
        $this->assertSame("website.partner.document.{$business->id}.tin_certificate", $first->getAttributes()['key']);
        Storage::disk('local')->assertExists($first->path);
        $this->assertSame('TIN cert.pdf', $first->original_name);
        // A new document is new information for review.
        $this->assertSame('pending', $business->fresh()->status);

        // Uploading the same type again replaces the record and the file.
        $this->actingAs($partner)->post('/partner/business/documents/tin_certificate', ['file' => $pdf('TIN cert v2.pdf')])->assertSessionHasNoErrors();
        $second = PartnerDocument::sole();
        Storage::disk('local')->assertMissing($first->path);
        Storage::disk('local')->assertExists($second->path);

        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn ($page) => $page
            ->where('documents.1.type', 'tin_certificate')
            ->where('documents.1.file.name', 'TIN cert v2.pdf')
            ->missing('documents.1.file.path'));

        $this->actingAs($partner)->get('/partner/business/documents/tin_certificate')->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->actingAs($partner)->get('/partner/business/documents/owner_id')->assertNotFound();

        // Another partner only ever reaches their own business: they have none, so nothing.
        $this->actingAs($this->partner())->get('/partner/business/documents/tin_certificate')->assertNotFound();
        $this->actingAs($this->makeUser())->get('/partner/business/documents/tin_certificate')->assertRedirect('/login?signed_out=role_changed');
    }

    public function test_only_a_confirmed_super_admin_can_delete_the_current_upload_and_keep_audit_evidence(): void
    {
        Storage::fake('local');
        $partner = $this->partner();
        $this->actingAs($partner)->post('/partner/business', $this->details())->assertSessionHasNoErrors();
        $this->post('/partner/business/documents/tin_certificate', [
            'file' => UploadedFile::fake()->create('tin.pdf', 100, 'application/pdf'),
        ])->assertSessionHasNoErrors();

        $business = PartnerBusiness::sole();
        $document = PartnerDocument::sole();
        $url = "/super-admin/partner-businesses/{$business->id}/uploads/{$document->id}";
        $payload = ['version' => $document->version, 'current_password' => 'test-password-123', 'confirmed' => true];
        $this->delete($url, $payload)->assertForbidden();

        $admin = $this->makeUser(['role' => 'super_admin', 'password' => 'test-password-123']);
        $this->actingAs($admin)->delete($url, ['current_password' => 'invalid'] + $payload)->assertSessionHasErrors('current_password');
        $this->delete($url, ['version' => $document->version + 1] + $payload)->assertConflict();
        Storage::disk('local')->assertExists($document->path);

        $this->from('/super-admin')->delete($url, $payload)->assertRedirect('/super-admin')->assertSessionHasNoErrors();
        Storage::disk('local')->assertMissing($document->path);
        $this->assertModelMissing($document);
        $audit = ActivityLog::where('action', 'partner_document_deleted')->sole();
        $this->assertSame($admin->id, $audit->user_id);
        $this->assertSame($document->id, $audit->details['document_id']);
        $this->assertArrayNotHasKey('original_name', $audit->details);
    }

    public function test_the_portal_uploads_documents_as_json_within_the_servers_limit(): void
    {
        Storage::fake('local');
        $partner = $this->partner();
        $this->actingAs($partner)->post('/partner/business', $this->details());

        // The limit shown to partners is the configured one, capped by what PHP accepts.
        config(['partner.documents_max_kb' => 100]);
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn ($page) => $page->where('document_limit_kb', 100));

        $this->actingAs($partner)->postJson('/partner/business/documents/owner_id', ['file' => UploadedFile::fake()->create('id.pdf', 150, 'application/pdf')])
            ->assertStatus(422)->assertJsonPath('errors.file.0', 'This file exceeds the maximum size of 100 KB. Choose a smaller file.');
        $this->assertSame(0, PartnerDocument::count());

        $this->actingAs($partner)->postJson('/partner/business/documents/owner_id', ['file' => UploadedFile::fake()->image('id.jpg')])
            ->assertOk()->assertJsonPath('message', "Owner's ID uploaded.")->assertJsonPath('file.name', 'id.jpg')->assertJsonMissingPath('file.path');
        $this->assertSame('owner_id', PartnerDocument::sole()->type);

        config(['partner.documents_max_kb' => 999999]);
        $this->assertLessThanOrEqual((int) floor(UploadedFile::getMaxFilesize() / 1024), PartnerBusinessController::uploadLimitKb());
    }

    public function test_super_admins_see_each_partners_business_and_open_its_documents(): void
    {
        Storage::fake('local');
        $partner = $this->partner(['name' => 'Juma']);
        $this->actingAs($partner)->post('/partner/business', $this->details());
        $this->actingAs($partner)->post('/partner/business/documents/business_licence', ['file' => UploadedFile::fake()->image('licence.jpg')]);
        $business = PartnerBusiness::sole();
        $url = "/super-admin/partner-businesses/{$business->id}/documents/business_licence";

        $this->actingAs($partner)->get($url)->assertForbidden();

        $admin = $this->makeUser(['role' => 'super_admin', 'email' => 'admin@ravu.test']);
        $this->actingAs($admin)->get('/super-admin?section=partners')->assertInertia(fn ($page) => $page
            ->where('partnerSummary.businesses_pending', 1)
            ->where('partnerSummary.recent.0.business.name', 'Juma Garage')
            ->where('partnerSummary.recent.0.business.documents.0.url', $url)
            ->where('partnerSummary.recent.0.business.documents.1.url', null));

        $this->actingAs($admin)->get($url)->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->assertTrue(ActivityLog::where('action', 'partner_document_opened')->exists());
    }

    public function test_active_operating_areas_and_categories_come_from_the_app(): void
    {
        $partner = $this->partner();
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn ($page) => $page
            ->where('areas', [])
            ->where('categories', config('partner.default_categories')));

        DB::table('operating_areas')->insert([
            ['code' => 'dar-kinondoni', 'name' => json_encode(['en' => 'Kinondoni', 'sw' => 'Kinondoni']), 'active' => true],
            ['code' => 'dodoma', 'name' => json_encode(['en' => 'Dodoma']), 'active' => false],
        ]);
        DB::table('partner_categories')->insert(['name' => 'Fuel station']);

        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn ($page) => $page
            ->where('areas', [['code' => 'dar-kinondoni', 'name' => 'Kinondoni']])
            ->where('categories', ['Fuel station']));
        // Once the app has areas, a business must use one of them.
        $this->actingAs($partner)->post('/partner/business', $this->details(['area_code' => 'Kinondoni']))->assertSessionHasErrors('area_code');
        $this->actingAs($partner)->post('/partner/business', $this->details(['area_code' => 'dar-kinondoni']))->assertSessionHasNoErrors();
    }
}
