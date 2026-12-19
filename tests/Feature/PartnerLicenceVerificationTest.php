<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\PartnerBusiness;
use App\Models\PartnerLicence;
use App\Models\PartnerLicenceAccount;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\LicenceVerification\LicenceParser;
use App\Services\LicenceVerification\LicenceReadFailed;
use App\Services\LicenceVerification\LicenceTextReader;
use App\Services\LicenceVerification\LicenceVerifier;
use App\Services\LicenceVerification\TesseractLicenceReader;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * The automatic business licence check and its expiry reminders. OCR is replaced by a reader
 * that returns made-up licence text in the two layouts (no real licence data).
 */
class PartnerLicenceVerificationTest extends TestCase
{
    use RefreshDatabase;

    private const NUMBER = 'BL01234562026-2601010001';

    /**
     * The reader the checks use: returns $text (or throws $error). $upright false = the scan is
     * sideways (orientation says turn 90°, and only a turned read works); $onlyFiltered = only
     * a read with the pink pattern filtered out works.
     */
    private object $reader;

    private int $fileSize = 40;

    public function test_a_licence_number_extracted_from_another_business_is_flagged_as_duplicate(): void
    {
        $partner = $this->partnerWithBusiness(['business_licence_number' => null, 'business_licence_expires_on' => null]);
        $this->partnerWithBusiness(['tin' => '987654321']);
        $result = $this->upload($partner, self::digital());
        $this->assertSame(PartnerLicence::DUPLICATE_REGISTRATION, $result->reason_code);
        $this->assertNotSame(PartnerLicence::VERIFIED, $result->status);
    }

    public function test_an_ocr_directory_failure_is_a_retryable_reader_error(): void
    {
        File::shouldReceive('ensureDirectoryExists')->once()
            ->andThrow(new \RuntimeException('Permission denied'));
        $this->expectException(LicenceReadFailed::class);
        $this->expectExceptionMessage('Could not create the temporary OCR directory.');

        app(TesseractLicenceReader::class)->read('/unused', 'application/pdf');
    }

    public function test_a_missing_saved_file_does_not_crash_retries_and_can_be_recovered(): void
    {
        $partner = $this->partnerWithBusiness();
        $licence = $this->upload($partner, self::digital());
        $document = $licence->document();
        $contents = Storage::disk('local')->get($document->path);
        Storage::disk('local')->delete($document->path);
        $licence->status = PartnerLicence::PENDING;
        $licence->save();

        $verifier = app(LicenceVerifier::class);
        $result = $verifier->verify($licence->fresh());
        $this->assertSame(PartnerLicence::PENDING, $result->status);
        $this->assertSame(PartnerLicence::FILE_UNAVAILABLE, $result->reason_code);
        $this->assertSame(0, $this->account()->failed_retry_count);

        Storage::disk('local')->put($document->path, $contents);
        $result = $verifier->verify($licence->fresh());
        $this->assertSame(PartnerLicence::VERIFIED, $result->status);
        $this->assertNull($result->reason_code);
    }

    public function test_pending_ocr_errors_show_a_retry_state_without_exposing_server_errors(): void
    {
        $licence = new PartnerLicence;
        $licence->forceFill(['status' => PartnerLicence::PENDING, 'last_error' => 'tesseract: Permission denied']);
        $this->assertTrue($licence->summary()['retrying']);
        $this->assertArrayNotHasKey('last_error', $licence->summary());
        $licence->status = PartnerLicence::VERIFIED;
        $this->assertFalse($licence->summary()['retrying']);
    }

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        config(['partner.licence_verification.enabled' => true]);
        Carbon::setTestNow(CarbonImmutable::parse('2026-12-03 09:00', 'Africa/Dar_es_Salaam'));

        $this->reader = new class implements LicenceTextReader
        {
            public string $text = '';

            public ?\Throwable $error = null;

            public bool $upright = true;

            public bool $onlyFiltered = false;

            /** @var list<array{0: int, 1: ?int}> */
            public array $reads = [];

            public function orientation(string $path, string $mime): int
            {
                return $this->upright ? 0 : 90;
            }

            public function read(string $path, string $mime, int $rotation = 0, ?int $redCutoff = null): string
            {
                $this->reads[] = [$rotation, $redCutoff];
                if ($this->error) {
                    throw $this->error;
                }
                $readable = ($this->upright || $rotation === 90) && (! $this->onlyFiltered || $redCutoff !== null);

                return $readable ? $this->text : 'l1 ~~ ,, .';
            }
        };
        $this->app->instance(LicenceTextReader::class, $this->reader);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private static function digital(array $o = []): string
    {
        $o += ['number' => self::NUMBER, 'tin' => '123-456-789', 'issue' => '2026-06-19', 'expiry' => '2027-06-18'];

        return <<<TXT
            THE UNITED REPUBLIC OF TANZANIA
            BUSINESS LICENSE
            B.L. NO : {$o['number']}
            The Business Licensing Act (Act No. 25 of 1972)
            License Details
            Issuing Office: KINONDONI MUNICIPAL COUNCIL
            Tax Identification No: {$o['tin']}
            License Issued To: JUMA GARAGE
            For the Business of: MOTOR VEHICLE REPAIRS
            Business Licensing: NEW LICENSE
            Date of Issue: {$o['issue']}
            Expiring Date: {$o['expiry']}
            Principal/Branch: PRINCIPAL
            Business Location
            Region: Dar es Salaam
            TXT;
    }

    /** The paper form's printed labels; its handwritten entries usually come out of OCR as noise. */
    private static function paper(string $tin = '~ ~', string $expiry = '...'): string
    {
        return <<<TXT
            TFN, 226
            JAMHURI YA MUUNGANO WA TANZANIA
            LESENI YA BIASHARA
            B 1917189
            (Imetolewa chini va Sheria ya Leseni za Biashara Na. 25 ya Mwaka
            1972, marekebisho ya mwaka 1980 na masharti yaliyo nyuma)
            *Futa isiyotakiwa.
            1. Ofisi iliyotolewa ...... HALMASHAURI
            2. Nambari ya Ushura wa mapato ...... {$tin}
            3. Leseni imetolewa kwa ...... JUMA GARAGE
            4. Ni va Shina/Tawi*
            Ada Sh...... Nambari ya Stakabadhi
            (ii) Muda wa leseni hii utaishia 30 Juni, 20 ...... {$expiry}
            Sahihi na Muhuri wa Mtoaji Leseni
            TXT;
    }

    private function partnerWithBusiness(array $details = []): User
    {
        $partner = $this->makeUser(['role' => 'merchant', 'name' => 'Juma']);
        $this->actingAs($partner)->post('/partner/business', [
            'name' => 'Juma Garage', 'business_category' => 'Garage and repairs', 'description' => 'Repairs',
            'phone' => '0712 345 678', 'address' => 'Kawawa Road', 'area_code' => 'Kinondoni',
            'tin' => '123-456-789', 'business_licence_number' => self::NUMBER,
            'business_licence_expires_on' => '2027-06-18', 'consent_confirmed' => true, 'offer_types' => ['service'], 'business_type' => 'Maintenance & repairs', 'brela_number' => 'B'.preg_replace('/\D/', '', $details['tin'] ?? '123456789'),
            'region' => 'Dar es Salaam', 'district' => 'Kinondoni', ...$details,
        ])->assertSessionHasNoErrors();

        return $partner;
    }

    /** Upload a business licence (a different file each time unless $same) and return its check. */
    private function upload(User $partner, string $text, bool $same = false, string $kind = 'pdf'): PartnerLicence
    {
        $this->reader->text = $text;
        $size = $same ? $this->fileSize : ++$this->fileSize;
        $file = $kind === 'pdf'
            ? UploadedFile::fake()->createWithContent('licence.pdf', "%PDF-1.4\n% licence {$size}\n%%EOF\n")
            : UploadedFile::fake()->image('licence.jpg', 600 + $size, 800);
        $this->actingAs($partner)->postJson('/partner/business/documents/business_licence', ['file' => $file])->assertOk();

        return PartnerLicence::where('key', PartnerLicence::keyFor(PartnerBusiness::where('owner_id', $partner->id)->sole()->id))->sole();
    }

    private function account(): PartnerLicenceAccount
    {
        return PartnerLicenceAccount::forBusiness(PartnerBusiness::sole()->id);
    }

    private function notices(User $user): array
    {
        return UserNotification::where('user_id', $user->id)->orderBy('id')->get()->map(fn ($n) => $n->title['en'])->all();
    }

    public function test_a_digital_licence_that_matches_the_business_is_verified(): void
    {
        $partner = $this->partnerWithBusiness();
        $licence = $this->upload($partner, self::digital());

        $this->assertSame(PartnerLicence::VERIFIED, $licence->status);
        $this->assertSame('COMPLIANT', $licence->layout_validation_status);
        $this->assertSame('digital', $licence->layout);
        $this->assertSame(self::NUMBER, $licence->license_number);
        $this->assertSame('123456789', $licence->license_tin);
        $this->assertSame('2026-06-19', $licence->issue_date->toDateString());
        $this->assertSame('2027-06-18', $licence->expiry_date->toDateString());
        $this->assertSame(1, $licence->version_number);
        $this->assertSame([], $licence->anomalies);
        $this->assertSame(0, $this->account()->failed_retry_count);
        $this->assertSame(['Business licence verified'], $this->notices($partner));

        // The audit entry points at the file without holding the full TIN.
        $log = ActivityLog::where('action', 'licence_verified')->sole();
        $this->assertSame('***-***-789', $log->details['license_tin']);
        $this->assertStringStartsWith($licence->document_key.'@', $log->details['source_file_ref']);

        $this->actingAs($partner)->get('/partner-dashboard')->assertInertia(fn ($page) => $page
            ->where('documents.0.licence_check.status', 'VERIFIED')
            ->where('documents.0.licence_check.expiry_date', '2027-06-18')
            ->where('documents.0.licence_check.license_tin', '***-***-789')
            ->where('licence_account.state', 'ACTIVE'));
    }

    /** Register without typing a licence number or expiry: they are read from the uploaded licence. */
    private function registerWithoutLicenceFields(): User
    {
        $partner = $this->makeUser(['role' => 'merchant', 'name' => 'Juma']);
        $this->actingAs($partner)->post('/partner/business', [
            'name' => 'Juma Garage', 'business_category' => 'Garage and repairs', 'description' => 'Repairs',
            'phone' => '0712 345 678', 'address' => 'Kawawa Road', 'area_code' => 'Kinondoni',
            'tin' => '123-456-789', 'consent_confirmed' => true, 'offer_types' => ['service'], 'business_type' => 'Maintenance & repairs', 'brela_number' => '154321', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni',
        ])->assertSessionHasNoErrors();

        return $partner;
    }

    public function test_the_business_can_register_without_a_licence_number_or_expiry(): void
    {
        $this->registerWithoutLicenceFields();

        $business = PartnerBusiness::sole();
        $this->assertNull($business->business_licence_number);
        $this->assertNull($business->business_licence_expires_on);
    }

    public function test_a_verified_licence_fills_and_locks_the_business_number_and_expiry(): void
    {
        $partner = $this->registerWithoutLicenceFields();

        $licence = $this->upload($partner, self::digital(['expiry' => '2027-06-18']));

        $this->assertSame(PartnerLicence::VERIFIED, $licence->status);
        $business = PartnerBusiness::sole();
        $this->assertSame(self::NUMBER, $business->business_licence_number);
        $this->assertSame('2027-06-18', $business->business_licence_expires_on?->toDateString());
    }

    public function test_a_tin_that_does_not_match_leaves_the_business_number_and_expiry_unset(): void
    {
        $partner = $this->registerWithoutLicenceFields();

        $licence = $this->upload($partner, self::digital(['tin' => '999-888-777']));

        $this->assertNotSame(PartnerLicence::VERIFIED, $licence->status);
        $business = PartnerBusiness::sole();
        $this->assertNull($business->business_licence_number);
        $this->assertNull($business->business_licence_expires_on);
    }

    public function test_each_step_rejects_with_its_reason_in_order(): void
    {
        $partner = $this->partnerWithBusiness();
        $reason = fn (string $text) => $this->upload($partner, $text)->reason_code;

        // 1. Layout: a TIN certificate is not a licence.
        $this->assertSame(PartnerLicence::LAYOUT_MISMATCH, $reason("TANZANIA REVENUE AUTHORITY\nCERTIFICATE OF REGISTRATION\nTaxpayer Identification Number 123-456-789"));
        $this->assertSame('NON_COMPLIANT', PartnerLicence::sole()->layout_validation_status);
        // 3. Licence number and TIN.
        $this->assertSame(PartnerLicence::INVALID_LICENSE_NUMBER, $reason(self::digital(['number' => 'BL09999992026-2601010009'])));
        $this->assertSame(PartnerLicence::TIN_MISMATCH, $reason(self::digital(['tin' => '987-654-321'])));
        // One digit off is more likely an OCR misread: a person checks it, and it is not counted.
        $this->assertSame(PartnerLicence::TIN_UNCLEAR, $reason(self::digital(['tin' => '123-456-788'])));
        $this->assertSame(PartnerLicence::MANUAL_REVIEW, PartnerLicence::sole()->status);
        $this->assertSame(3, $this->account()->failed_retry_count);
        // 4. Dates.
        $this->assertSame(PartnerLicence::INVALID_DATE, $reason(self::digital(['expiry' => '2027-13-45'])));
        $this->assertSame(PartnerLicence::EXPIRED_LICENSE, $reason(self::digital(['issue' => '2025-11-01', 'expiry' => '2026-12-02'])));
        $this->assertSame(5, $this->account()->failed_retry_count);
        $this->assertSame(1, $this->account()->attemptsLeft());
        $this->assertStringContainsString('One more failed check will put your account on hold.', UserNotification::latest('id')->first()->body['en']);

        // Valid through its expiry date; a term far from one year is flagged, not rejected.
        $licence = $this->upload($partner, self::digital(['issue' => '2025-12-03', 'expiry' => '2026-12-03']));
        $this->assertSame(PartnerLicence::VERIFIED, $licence->status);
        $this->assertSame(0, $this->account()->failed_retry_count);
        $this->assertSame(['Expiry date entered (2027-06-18) differs from the licence.'], $licence->anomalies);
        $licence = $this->upload($partner, self::digital(['issue' => '2025-06-19', 'expiry' => '2027-06-18']));
        $this->assertSame(['Licence term is 729 days, not about one year.'], $licence->anomalies);

        // 2. Business status comes before the licence's own fields. (A suspended business cannot
        // upload, so this is a check that was still waiting when the business was suspended.)
        $this->reader->error = new LicenceReadFailed('busy');
        $waiting = $this->upload($partner, self::digital(['tin' => '987-654-321']));
        PartnerBusiness::sole()->forceFill(['status' => 'suspended'])->save();
        $this->reader->error = null;
        Carbon::setTestNow(now()->addMinutes(5));
        $this->artisan('partner:verify-licences')->assertSuccessful();
        $this->assertSame(PartnerLicence::INACTIVE_BUSINESS, $waiting->fresh()->reason_code);
    }

    public function test_too_many_failures_put_the_account_on_hold_until_a_super_admin_releases_it(): void
    {
        $admin = $this->makeUser(['role' => 'super_admin', 'email' => 'admin@ravu.test']);
        $partner = $this->partnerWithBusiness();
        foreach (range(1, 6) as $attempt) {
            $this->upload($partner, self::digital(['tin' => '987-654-321']));
        }
        $this->assertTrue($this->account()->isOnHold());
        $this->assertSame(6, $this->account()->failed_retry_count);
        $this->assertSame('Licence checks on hold', last($this->notices($partner)));
        $this->assertSame(['Partner on hold: Juma Garage'], $this->notices($admin));

        // On hold, even a good licence goes to a person and is not counted.
        $licence = $this->upload($partner, self::digital());
        $this->assertSame(PartnerLicence::MANUAL_REVIEW, $licence->status);
        $this->assertSame(PartnerLicence::ON_HOLD_REVIEW, $licence->reason_code);
        $this->assertSame(6, $this->account()->failed_retry_count);

        $business = PartnerBusiness::sole();
        $this->actingAs($admin)->get('/super-admin?section=partners')->assertInertia(fn ($page) => $page
            ->where('partnerSummary.licences_to_review', 1)
            ->where('partnerSummary.recent.0.business.licence_account.state', 'ON_HOLD')
            ->where('partnerSummary.recent.0.business.licence_checks.0.status', 'MANUAL_REVIEW')
            ->where('partnerSummary.recent.0.business.licence_checks.0.license_tin', '123-456-789'));
        $this->actingAs($partner)->post("/super-admin/partner-businesses/{$business->id}/licence-hold/release")->assertForbidden();

        // Releasing resets the count and checks the waiting licence again.
        $this->actingAs($admin)->post("/super-admin/partner-businesses/{$business->id}/licence-hold/release")->assertSessionHas('success');
        $this->assertFalse($this->account()->isOnHold());
        $this->assertSame(PartnerLicence::VERIFIED, $licence->fresh()->status);
        $this->assertSame(0, $this->account()->failed_retry_count);
        $this->assertTrue(ActivityLog::where('action', 'licence_hold_released')->exists());
    }

    public function test_the_same_file_again_keeps_its_result_and_is_not_counted_twice(): void
    {
        $partner = $this->partnerWithBusiness();
        $this->upload($partner, self::digital(['tin' => '987-654-321']));
        $this->upload($partner, self::digital(['tin' => '987-654-321']), same: true);
        $this->assertSame(1, $this->account()->failed_retry_count);
        $this->assertCount(1, $this->reader->reads);
    }

    public function test_a_sideways_scan_is_read_turned_and_an_ocr_failure_is_tried_again_later(): void
    {
        $partner = $this->partnerWithBusiness();
        $this->reader->upright = false;
        $this->assertSame(PartnerLicence::VERIFIED, $this->upload($partner, self::digital(), kind: 'jpg')->status);
        $this->assertSame([[90, null]], $this->reader->reads);
        $this->reader->upright = true;

        // OCR itself failing is not the partner's fault: pending, not counted, retried by the command.
        $this->reader->error = new LicenceReadFailed('tesseract: not found');
        $licence = $this->upload($partner, self::digital(['expiry' => '2027-06-17']));
        $this->assertSame(PartnerLicence::PENDING, $licence->status);
        $this->assertSame('tesseract: not found', $licence->last_error);
        $this->assertSame(0, $this->account()->failed_retry_count);

        $this->reader->error = null;
        Carbon::setTestNow(now()->addMinutes(5));
        $this->artisan('partner:verify-licences')->assertSuccessful();
        $this->assertSame(PartnerLicence::VERIFIED, $licence->fresh()->status);
        $this->assertSame(2, $licence->fresh()->version_number);
    }

    public function test_a_paper_licence_with_unreadable_handwriting_is_finished_by_a_reviewer(): void
    {
        $admin = $this->makeUser(['role' => 'super_admin', 'email' => 'admin@ravu.test']);
        $partner = $this->partnerWithBusiness(['business_licence_number' => '1917189']);
        // The pink security pattern hides the page until it is filtered out.
        $this->reader->onlyFiltered = true;
        $licence = $this->upload($partner, self::paper());
        // Handwriting unread at the first level: the other levels are tried for it too.
        $this->assertSame([[0, null], [0, 125], [0, 140], [0, 110]], $this->reader->reads);
        $this->reader->onlyFiltered = false;
        $this->assertSame(PartnerLicence::MANUAL_REVIEW, $licence->status);
        $this->assertSame(PartnerLicence::HANDWRITING_REVIEW, $licence->reason_code);
        $this->assertSame('paper', $licence->layout);
        $this->assertSame('B1917189', $licence->license_number);
        $this->assertSame(0, $this->account()->failed_retry_count);
        $this->assertSame(['Licence to review: Juma Garage'], $this->notices($admin));

        $url = '/super-admin/partner-businesses/'.PartnerBusiness::sole()->id."/licences/{$licence->id}/verify";
        $fields = ['license_number' => 'B 1917189', 'license_tin' => '123-456-780', 'issue_date' => '2026-03-17', 'expiry_date' => '2027-03-16'];
        $this->actingAs($admin)->post($url, $fields)->assertSessionHasErrors('license_tin');
        $this->actingAs($admin)->post($url, ['license_tin' => '123-456-789'] + $fields)->assertSessionHasNoErrors();
        $licence->refresh();
        $this->assertSame(PartnerLicence::VERIFIED, $licence->status);
        $this->assertSame('reviewer:'.$admin->id, $licence->history[0]['by']);

        // A readable paper licence is checked like a digital one.
        $this->assertSame(PartnerLicence::VERIFIED, $this->upload($partner, self::paper('123-456-789', '16/03/2027'))->status);
        $this->assertSame(PartnerLicence::TIN_MISMATCH, $this->upload($partner, self::paper('987-654-321', '16/03/2027'))->reason_code);

        // Other businesses' licence checks are out of reach.
        $other = $this->partnerWithBusiness(['tin' => '987654321', 'business_licence_number' => 'BL09999992026-2601010002']);
        $otherBusiness = PartnerBusiness::where('owner_id', $other->id)->sole();
        $this->actingAs($admin)->post("/super-admin/partner-businesses/{$otherBusiness->id}/licences/{$licence->id}/reject")->assertNotFound();
    }

    public function test_a_branch_licence_is_checked_against_the_branchs_own_tin(): void
    {
        $partner = $this->partnerWithBusiness();
        $main = PartnerBusiness::sole()->locations->sole();
        $this->actingAs($partner)->put('/partner/business/branches', ['locations' => [
            ['id' => $main->id, 'label' => 'Main', 'address' => 'Kawawa Road', 'area_code' => 'Kinondoni', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni', 'is_primary' => true],
            ['label' => 'Mlimani', 'address' => 'Sam Nujoma Road', 'area_code' => 'Kinondoni', 'region' => 'Dar es Salaam', 'district' => 'Kinondoni', 'uses_business_tin' => false, 'tin' => '555-666-777',
                'uses_business_licence' => false, 'business_licence_number' => 'BL07777772026-2601010007', 'business_licence_expires_on' => '2027-06-18'],
        ]])->assertSessionHasNoErrors();
        $branch = PartnerBusiness::sole()->locations->firstWhere('label', 'Mlimani');

        $this->reader->text = self::digital(['number' => 'BL07777772026-2601010007', 'tin' => '555-666-777']);
        $this->actingAs($partner)->postJson("/partner/business/branches/{$branch->id}/licence", ['file' => UploadedFile::fake()->create('m.pdf', 90, 'application/pdf')])
            ->assertOk()->assertJsonPath('licence_check.status', 'PENDING');
        $licence = PartnerLicence::where('key', PartnerLicence::keyFor($branch->shop_id, $branch->id))->sole();
        $this->assertSame(PartnerLicence::VERIFIED, $licence->status);
        $this->assertSame(['Licence for Mlimani verified'], $this->notices($partner));
    }

    public function test_reminders_go_out_once_per_threshold_and_version_then_the_licence_expires(): void
    {
        // This test moves the clock forward by weeks between partner uploads. The partner idle
        // timeout measures the gap between requests, so leave it off here: it isn't what this
        // test exercises, and the jumps would otherwise read as inactivity.
        config(['partner.idle_minutes' => 0]);

        $partner = $this->partnerWithBusiness(['business_licence_expires_on' => '2027-01-02']);
        $licence = $this->upload($partner, self::digital(['issue' => '2026-01-03', 'expiry' => '2027-01-02']));
        $this->assertSame(PartnerLicence::VERIFIED, $licence->status);
        $titles = fn () => array_values(array_filter($this->notices($partner), fn ($t) => str_contains($t, 'expire')));
        $run = function (string $day) {
            Carbon::setTestNow(CarbonImmutable::parse($day.' 08:00', 'Africa/Dar_es_Salaam'));
            $this->artisan('partner:licence-reminders')->assertSuccessful();
        };

        $run('2026-12-01'); // 32 days: nothing yet
        $run('2026-12-03'); // 30 days
        $run('2026-12-03'); // again the same day: not sent twice
        $this->assertSame(['Business licence expires in 30 days'], $titles());

        $run('2026-12-28'); // 5 days: the 14-day run was missed; only the 7-day reminder goes
        $this->assertSame(['Business licence expires in 30 days', 'Business licence expires in 5 days'], $titles());
        $this->assertSame('skipped', $licence->fresh()->reminders_sent['14'] ?? 'skipped');

        $run('2027-01-02'); // its last valid day
        $this->assertSame(PartnerLicence::VERIFIED, $licence->fresh()->status);
        $run('2027-01-03');
        $run('2027-01-04');
        $this->assertSame(PartnerLicence::EXPIRED, $licence->fresh()->status);
        $this->assertSame(PartnerLicence::LICENSE_EXPIRED, $licence->fresh()->reason_code);
        $this->assertSame(['Business licence expires in 30 days', 'Business licence expires in 5 days', 'Business licence expired'], $titles());

        // A renewed licence is a new version, and its reminders start again.
        $renewed = $this->upload($partner, self::digital(['issue' => '2027-01-03', 'expiry' => '2027-02-01']));
        $this->assertSame(2, $renewed->version_number);
        $this->assertSame([], $renewed->reminders_sent);
        $run('2027-01-05'); // 27 days
        $this->assertSame('Business licence expires in 27 days', last($titles()));
    }

    public function test_the_parser_reads_both_layouts_through_typical_ocr_noise(): void
    {
        $parser = new LicenceParser;
        // Labels and values split into two columns, O read for 0, odd spacing.
        $digital = $parser->parse("THE UNITED REPUBLIC OF TANZANIA\nBUSINESS LICENSE\nB.L. N0 : BL0123456 2026-26O1010001\nThe Business Licensing Act\n"
            ."Issuing Office:\nTax Identification No:\nLicense Issued To:\nDate of Issue:\nExpiring Date:\nPrincipal/Branch:\nBusiness Location\n"
            ."KINONDONI\n123-456-789\nJUMA GARAGE\n2026-06-19\n2027-06-18\nPRINCIPAL");
        $this->assertSame('digital', $digital->layout);
        $this->assertSame(self::NUMBER, $digital->licenceNumber);
        $this->assertSame('123456789', $digital->tin);
        $this->assertSame(['2026-06-19', '2027-06-18'], [$digital->issueDate->toDateString(), $digital->expiryDate->toDateString()]);

        $paper = $parser->parse(self::paper('126 - 458 - 398', '17|03|2016'));
        $this->assertSame(['paper', 'B1917189', '126458398', '2016-03-17'], [$paper->layout, $paper->licenceNumber, $paper->tin, $paper->expiryDate?->toDateString()]);

        $this->assertNull($parser->parse('RECEIPT No. 1234 Amount 200,000.00')->layout);
    }
}
