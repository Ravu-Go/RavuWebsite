<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\BusinessTypeList;
use App\Models\PartnerBusiness;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class BusinessTypesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        DB::table('operating_areas')->insert(['code' => 'Kinondoni', 'name' => 'Kinondoni', 'created_at' => now(), 'updated_at' => now()]);
        config(['partner.default_categories' => ['Automotive', 'Retail', 'Other']]);
    }

    private function register(User $partner, string $type, string $tin = '123456789'): void
    {
        $this->actingAs($partner)->post('/partner/business', [
            'name' => 'Juma Garage', 'business_category' => $type, 'offer_types' => ['service'], 'business_type' => 'Maintenance & repairs',
            'phone' => '0712 345 678', 'address' => 'Kawawa Road', 'area_code' => 'Kinondoni',
            'tin' => $tin, 'consent_confirmed' => true, 'brela_number' => 'B'.preg_replace('/\D/', '', $tin), 'region' => 'Dar es Salaam', 'district' => 'Kinondoni',
        ])->assertSessionHasNoErrors();
    }

    private function idOf(string $name): string
    {
        return collect(BusinessTypeList::types())->firstWhere('name', $name)['id'];
    }

    private function partnerSees(User $partner): array
    {
        $categories = null;
        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(function (Assert $page) use (&$categories) {
            $categories = $page->toArray()['props']['categories'];
        });

        return $categories;
    }

    public function test_admins_manage_the_list_partners_choose_from_and_partners_can_still_type_their_own(): void
    {
        $admin = $this->makeUser(['role' => 'super_admin']);
        $partner = $this->makeUser(['role' => 'merchant']);

        // Until an admin changes it, the list is the starting list.
        $this->actingAs($admin)->get('/super-admin?section=business-types')->assertInertia(fn (Assert $page) => $page
            ->where('businessTypes.saved', false)
            ->where('businessTypes.types.0.name', 'Automotive')
            ->where('businessTypes.typed', []));
        $this->assertSame(['Automotive', 'Retail', 'Other'], $this->partnerSees($partner));

        // A partner types a type that isn't listed: it is kept, and shown to the admin, not to other partners.
        $this->register($partner, '  garage   and repairs ');
        $this->assertSame('garage and repairs', PartnerBusiness::sole()->business_category);
        $this->actingAs($admin)->get('/super-admin?section=business-types')->assertInertia(fn (Assert $page) => $page
            ->where('businessTypes.typed', [['name' => 'garage and repairs', 'businesses' => 1]]));

        // The admin adds it; it is on the list, counted, and no longer listed as typed.
        $this->actingAs($admin)->post('/super-admin/business-types', ['name' => 'Garage and repairs', 'name_sw' => 'Gereji'])
            ->assertSessionHasNoErrors()->assertSessionHas('success', 'Garage and repairs added. Partners can choose it now.');
        $this->actingAs($admin)->get('/super-admin?section=business-types')->assertInertia(fn (Assert $page) => $page
            ->where('businessTypes.saved', true)
            ->where('businessTypes.types.3.name', 'Garage and repairs')
            ->where('businessTypes.types.3.name_sw', 'Gereji')
            ->where('businessTypes.types.3.businesses', 1)
            ->where('businessTypes.typed', []));

        // No duplicates, whatever the case.
        $this->actingAs($admin)->post('/super-admin/business-types', ['name' => 'AUTOMOTIVE'])
            ->assertSessionHasErrors(['name' => 'Automotive is already on the list.']);

        // Hidden types leave the dropdown, and can't be added twice either.
        $this->actingAs($admin)->post('/super-admin/business-types/'.$this->idOf('Other').'/hide')->assertSessionHasNoErrors();
        $this->assertSame(['Automotive', 'Retail', 'Garage and repairs'], $this->partnerSees($partner));
        $this->actingAs($admin)->post('/super-admin/business-types', ['name' => 'other'])
            ->assertSessionHasErrors(['name' => 'Other is already on the list, hidden. Show it instead.']);

        // Reordering changes what partners see first (the first move only passes hidden "Other").
        foreach ([1, 2] as $move) {
            $this->actingAs($admin)->post('/super-admin/business-types/'.$this->idOf('Garage and repairs').'/move', ['direction' => 'up'])->assertSessionHasNoErrors();
        }
        $this->assertSame(['Automotive', 'Garage and repairs', 'Retail'], $this->partnerSees($partner));

        // A type in use can't be deleted; an unused one can.
        $this->actingAs($admin)->delete('/super-admin/business-types/'.$this->idOf('Garage and repairs'))->assertSessionHasErrors('type');
        $this->actingAs($admin)->delete('/super-admin/business-types/'.$this->idOf('Retail'))->assertSessionHasNoErrors();
        $this->assertSame(['Automotive', 'Garage and repairs'], $this->partnerSees($partner));

        // Renaming moves the businesses that use it, without sending them back for review.
        $business = PartnerBusiness::sole();
        $business->forceFill(['status' => 'approved'])->save();
        $this->actingAs($admin)->put('/super-admin/business-types/'.$this->idOf('Garage and repairs'), ['name' => 'Garages & repairs', 'name_sw' => 'Gereji'])
            ->assertSessionHas('success', 'Renamed to Garages & repairs. 1 business now shows it.');
        $business->refresh();
        $this->assertSame(['Garages & repairs', 'approved'], [$business->business_category, $business->status]);
        $this->assertTrue(ActivityLog::query()->where('action', 'business_type_renamed')->exists());

        // A partner typing a listed type in another case gets the list's spelling.
        $other = $this->makeUser(['role' => 'merchant']);
        $this->register($other, 'garages & REPAIRS', '987654321');
        $this->assertSame('Garages & repairs', PartnerBusiness::where('owner_id', $other->id)->sole()->business_category);
    }

    public function test_only_super_admins_can_change_the_list(): void
    {
        $partner = $this->makeUser(['role' => 'merchant']);
        $this->actingAs($partner)->post('/super-admin/business-types', ['name' => 'Car wash'])->assertForbidden();
        $this->assertFalse(BusinessTypeList::isSaved());
    }

    public function test_a_change_to_a_type_someone_else_removed_says_so(): void
    {
        $admin = $this->makeUser(['role' => 'super_admin']);
        $this->actingAs($admin)->post('/super-admin/business-types/nosuchtype/hide')
            ->assertSessionHasErrors(['type' => 'That business category was changed or removed by someone else. The list has been refreshed.']);
    }
}
