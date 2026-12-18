<?php

namespace App\Services\PartnerWorkspace;

use App\Models\ActivityLog;
use App\Models\PartnerBusiness;
use App\Models\User;
use App\Support\AppSchema;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Payment Methods: how a business takes money from members (cash, mobile money, bank transfer, card),
 * with the instructions and account reference to give them, for every branch or one branch. Partners
 * collect payment themselves; this is configuration only and never marks anything as paid. Payment
 * records on orders and bookings stay separate (TransactionService).
 */
class PaymentMethodService
{
    public function __construct(private PartnerAccess $access) {}

    public static function available(): bool
    {
        return AppSchema::hasTable('partner_payment_methods');
    }

    /** The business's methods; branch-scoped staff see the business-wide ones and their own branches'. */
    public function list(User $user): array
    {
        $business = $this->business($user);
        $locations = $this->access->locations($user);

        $rows = DB::table('partner_payment_methods as pm')->leftJoin('shop_locations as l', 'l.id', '=', 'pm.shop_location_id')
            ->where('pm.shop_id', $business->id)
            ->when($locations !== null, fn ($q) => $q->where(fn ($w) => $w->whereNull('pm.shop_location_id')->orWhereIn('pm.shop_location_id', $locations)))
            ->orderByDesc('pm.active')->orderBy('pm.method')->orderBy('pm.label')
            ->get(['pm.*', 'l.label as branch']);

        return [
            'methods' => $rows->map(fn ($m) => [
                'id' => (int) $m->id,
                'method' => $m->method,
                'method_label' => TransactionService::PAYMENT_METHODS[$m->method] ?? $m->method,
                'label' => $m->label,
                'instructions' => $m->instructions,
                'account_reference' => $m->account_reference,
                'location_id' => $m->shop_location_id ? (int) $m->shop_location_id : null,
                'branch' => $m->branch,
                'active' => (bool) $m->active,
                'version' => (int) $m->version,
                'can_edit' => $locations === null || ($m->shop_location_id && in_array((int) $m->shop_location_id, $locations, true)),
            ])->values()->all(),
            'own_branches' => $locations,
        ];
    }

    public function create(User $user, array $data): void
    {
        $business = $this->business($user, write: true);
        $location = $this->location($user, $business, $data['location_id'] ?? null);

        $id = DB::table('partner_payment_methods')->insertGetId([
            'shop_id' => $business->id, 'shop_location_id' => $location, 'method' => $data['method'], 'label' => trim($data['label']),
            'instructions' => $this->clean($data['instructions'] ?? null), 'account_reference' => $this->clean($data['account_reference'] ?? null),
            'active' => true, 'updated_by' => $user->id, 'version' => 1, 'created_at' => now(), 'updated_at' => now(),
        ]);
        ActivityLog::record('partner', 'payment_method_added', ['id' => $id, 'method' => $data['method']]);
    }

    public function update(User $user, int $id, array $data): void
    {
        $business = $this->business($user, write: true);
        $method = $this->find($user, $business, $id);
        $location = $this->location($user, $business, $data['location_id'] ?? null);

        $this->write($method, (int) $data['version'], [
            'shop_location_id' => $location, 'method' => $data['method'], 'label' => trim($data['label']),
            'instructions' => $this->clean($data['instructions'] ?? null), 'account_reference' => $this->clean($data['account_reference'] ?? null),
        ], $user);
        ActivityLog::record('partner', 'payment_method_updated', ['id' => $id]);
    }

    public function setActive(User $user, int $id, bool $active, int $version): void
    {
        $business = $this->business($user, write: true);
        $this->write($this->find($user, $business, $id), $version, ['active' => $active], $user);
        ActivityLog::record('partner', $active ? 'payment_method_resumed' : 'payment_method_paused', ['id' => $id]);
    }

    private function business(User $user, bool $write = false): PartnerBusiness
    {
        $business = $this->access->business($user) ?? throw new NotFoundHttpException;
        if (! $this->access->can($user, 'payment_methods.manage')) {
            abort(403, 'You do not have permission to manage payment methods.');
        }
        if ($write && $business->isLocked()) {
            throw ValidationException::withMessages(['label' => 'Your business is '.$business->status.', so its payment methods cannot change. Contact RAVU support.']);
        }

        return $business;
    }

    private function find(User $user, PartnerBusiness $business, int $id): object
    {
        $method = DB::table('partner_payment_methods')->where('id', $id)->where('shop_id', $business->id)->first() ?? throw new NotFoundHttpException;
        $own = $this->access->locations($user);
        if ($own !== null && (! $method->shop_location_id || ! in_array((int) $method->shop_location_id, $own, true))) {
            abort(403, 'Only someone who works at every branch can change this payment method.');
        }

        return $method;
    }

    /** Empty means every branch; staff limited to some branches can only set up their own branches' methods. */
    private function location(User $user, PartnerBusiness $business, mixed $value): ?int
    {
        $own = $this->access->locations($user);
        if ($value === null || $value === '') {
            if ($own !== null) {
                throw ValidationException::withMessages(['location_id' => 'Choose one of the branches you work at.']);
            }

            return null;
        }
        $id = (int) $value;
        if (! DB::table('shop_locations')->where('id', $id)->where('shop_id', $business->id)->exists() || ($own !== null && ! in_array($id, $own, true))) {
            throw ValidationException::withMessages(['location_id' => 'Choose one of your branches.']);
        }

        return $id;
    }

    private function write(object $method, int $version, array $changes, User $user): void
    {
        $updated = DB::table('partner_payment_methods')->where('id', $method->id)->where('version', $version)
            ->update($changes + ['version' => $version + 1, 'updated_by' => $user->id, 'updated_at' => now()]);
        if (! $updated) {
            throw ValidationException::withMessages(['version' => 'Someone changed this payment method while you had it open. Reload and try again.']);
        }
    }

    private function clean(?string $value): ?string
    {
        $value = trim((string) $value);

        return $value === '' ? null : $value;
    }
}
