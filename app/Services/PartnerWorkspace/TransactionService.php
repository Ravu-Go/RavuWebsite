<?php

namespace App\Services\PartnerWorkspace;

use App\Models\ActivityLog;
use App\Models\Offering;
use App\Models\PartnerBusiness;
use App\Models\User;
use App\Services\RavuApp\AppDatabase;
use App\Support\AppSchema;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Orders & Transactions for one partner business: product orders, service bookings and (read-only, from
 * the app's own table) benefit redemptions.
 *
 * Every query is scoped to the user's business and, for branch staff, to their branches. Every change
 * checks the transaction's version (so two people cannot overwrite each other), follows
 * TransactionWorkflow, and is written to the append-only partner_transaction_events and the website's
 * activity log. Money is TZS minor units (scale 100); the portal sends and shows whole shillings.
 */
class TransactionService
{
    public const PAYMENT_METHODS = ['cash' => 'Cash', 'mobile_money' => 'Mobile money', 'bank_transfer' => 'Bank transfer', 'card' => 'Card', 'other' => 'Other'];

    public const PER_PAGE = 25;

    // A booking without a duration holds its slot for an hour.
    private const DEFAULT_SLOT_MINUTES = 60;

    public function __construct(private PartnerAccess $access, private StockReservations $stock, private DeliveryCodes $codes, private DeliveryTrips $trips) {}

    public static function available(): bool
    {
        return AppSchema::hasTable('partner_transactions');
    }

    /* ------------------------------------------------------------------ Reading ------------------------------------------------------------------ */

    /** One page of transactions with the filters applied. */
    public function list(User $user, array $filters): array
    {
        $query = $this->scoped($user)
            ->leftJoin('shop_locations as l', 'l.id', '=', 't.shop_location_id')
            ->leftJoin('users as m', 'm.id', '=', 't.member_id')
            ->when($filters['type'] ?? null, fn (Builder $q, $type) => $q->where('t.type', $type))
            ->when($filters['status'] ?? null, fn (Builder $q, $status) => $q->where('t.status', $status))
            ->when($filters['location_id'] ?? null, fn (Builder $q, $id) => $q->where('t.shop_location_id', (int) $id))
            ->when($filters['payment_status'] ?? null, fn (Builder $q, $status) => $q->where('t.payment_status', $status))
            ->when($filters['source'] ?? null, fn (Builder $q, $source) => $q->where('t.source', $source))
            ->when($filters['from'] ?? null, fn (Builder $q, $from) => $q->where('t.created_at', '>=', CarbonImmutable::parse($from, config('app.timezone'))->startOfDay()->utc()))
            ->when($filters['to'] ?? null, fn (Builder $q, $to) => $q->where('t.created_at', '<', CarbonImmutable::parse($to, config('app.timezone'))->addDay()->startOfDay()->utc()))
            ->when(trim((string) ($filters['q'] ?? '')), function (Builder $q, string $search) {
                $memberId = AppDatabase::idFromRef($search);
                $q->where(fn (Builder $w) => $w->whereRaw('LOWER(t.reference) LIKE ?', ['%'.mb_strtolower($search).'%'])
                    ->when($memberId, fn (Builder $w) => $w->orWhere('t.member_id', $memberId)));
            });

        $total = (clone $query)->count();
        $page = max(1, (int) ($filters['page'] ?? 1));
        $rows = $query->orderByDesc('t.created_at')->orderByDesc('t.id')->forPage($page, self::PER_PAGE)
            ->get(['t.*', 'l.label as location_label', 'm.name as member_name']);

        $ids = $rows->pluck('id')->all();
        $summaries = $this->itemSummaries($ids);
        $paid = $ids ? DB::table('payment_records')->whereIn('partner_transaction_id', $ids)->where('status', 'recorded')
            ->groupBy('partner_transaction_id')->pluck(DB::raw('SUM(amount_minor)'), 'partner_transaction_id')->all() : [];

        return [
            'rows' => $rows->map(fn ($t) => $this->row($t, (int) ($paid[$t->id] ?? 0)) + ['summary' => $summaries[$t->id] ?? null])->values()->all(),
            'total' => $total,
            'page' => $page,
            'per_page' => self::PER_PAGE,
        ];
    }

    /** Everything about one transaction the partner may see. */
    public function show(User $user, int $id): array
    {
        $t = $this->find($user, $id);
        $branch = $t->shop_location_id ? (int) $t->shop_location_id : null;
        $byDriver = $t->type === 'product_order' && $this->trips->live($t->id) !== null;
        $detail = $this->row($t) + [
            'next' => collect(TransactionWorkflow::next($t->type, $t->status, $t->fulfilment ?? null))
                ->reject(fn ($to) => $byDriver && in_array($to, DeliveryTrips::DRIVER_MOVES, true))
                ->filter(fn ($to) => $this->access->can($user, TransactionWorkflow::permission($t->type, $to), $t->shop_location_id ? (int) $t->shop_location_id : null))
                ->map(fn ($to) => ['status' => $to, 'label' => TransactionWorkflow::actionLabel($to), 'needs_reason' => TransactionWorkflow::needsReason($to)])
                ->values()->all(),
            'payments' => DB::table('payment_records')->where('partner_transaction_id', $t->id)->orderBy('id')->get()->map(fn ($p) => [
                'id' => (int) $p->id, 'method' => $p->method, 'method_label' => self::PAYMENT_METHODS[$p->method] ?? $p->method,
                'amount' => intdiv((int) $p->amount_minor, 100), 'status' => $p->status, 'reference' => $p->reference,
                'received_at' => self::iso($p->received_at), 'void_reason' => $p->void_reason,
            ])->all(),
            'history' => DB::table('partner_transaction_events as e')->leftJoin('users as a', 'a.id', '=', 'e.actor_id')
                ->where('e.partner_transaction_id', $t->id)->orderBy('e.id')->get(['e.*', 'a.name as actor_name'])->map(fn ($e) => [
                    'id' => (int) $e->id, 'event' => $e->event, 'from' => $e->from_status, 'to' => $e->to_status, 'note' => $e->note,
                    'actor' => $e->actor_name ? self::shortName($e->actor_name) : null, 'at' => self::iso($e->created_at),
                ])->all(),
            'can' => [
                'record_payment' => $this->access->can($user, 'payments.record', $branch) && ! $this->trips->holdsPayment($t->id),
                'schedule' => $t->type === 'service_booking' && $this->access->can($user, 'bookings.confirm', $t->shop_location_id ? (int) $t->shop_location_id : null),
                'quote' => $t->type === 'service_booking' && $this->access->can($user, 'bookings.quotation', $t->shop_location_id ? (int) $t->shop_location_id : null),
            ],
        ];

        if ($t->type === 'product_order') {
            $order = DB::table('product_orders')->where('partner_transaction_id', $t->id)->first();
            $detail['order'] = ['fulfilment' => $order?->fulfilment, 'delivery_address' => $order?->delivery_address, 'notes' => $order?->notes,
                'delivery_code' => $order ? $this->codes->state($t, $order) : null];
            $detail['driver'] = $this->trips->state($t, $order, (int) $t->total_minor - $this->paid($t->id),
                $this->access->can($user, 'orders.complete', $branch), $this->access->can($user, 'payments.record', $branch));
            $detail['items'] = DB::table('order_items')->where('partner_transaction_id', $t->id)->orderBy('id')->get()->map(fn ($i) => [
                'id' => (int) $i->id, 'name' => $i->name, 'sku' => $i->sku, 'quantity' => (int) $i->quantity,
                'unit_price' => intdiv((int) $i->unit_price_minor, 100), 'discount' => intdiv((int) $i->discount_minor, 100), 'line_total' => intdiv((int) $i->line_total_minor, 100),
            ])->all();
        } else {
            $booking = DB::table('service_bookings')->where('partner_transaction_id', $t->id)->first();
            $detail['booking'] = [
                'offering_id' => $booking?->shop_offering_id ? (int) $booking->shop_offering_id : null, 'service' => $booking?->offering_name,
                'pricing_model' => $booking?->pricing_model, 'preferred_at' => self::iso($booking?->preferred_at), 'scheduled_at' => self::iso($booking?->scheduled_at),
                'duration_minutes' => $booking?->duration_minutes ? (int) $booking->duration_minutes : null, 'member_notes' => $booking?->member_notes,
            ];
            $detail['quotations'] = DB::table('booking_quotations')->where('partner_transaction_id', $t->id)->orderBy('id')->get()->map(fn ($q) => [
                'id' => (int) $q->id, 'amount' => intdiv((int) $q->amount_minor, 100), 'notes' => $q->notes, 'status' => $q->status,
                'submitted_at' => self::iso($q->created_at), 'decided_at' => self::iso($q->decided_at),
            ])->all();
        }

        return $detail;
    }

    /** Orders and bookings waiting on the partner, for the sidebar. */
    public function needsAction(User $user): int
    {
        return $this->scoped($user)->whereIn('t.status', TransactionWorkflow::NEEDS_ACTION)->count();
    }

    /** Counts and money by type for the Overview, from real records only. */
    public function overview(User $user): array
    {
        $rows = $this->scoped($user)->groupBy('t.type', 't.status')->get(['t.type', 't.status', DB::raw('COUNT(*) as n')]);
        $by = fn (string $type) => $rows->where('type', $type)->mapWithKeys(fn ($r) => [$r->status => (int) $r->n])->all();

        return [
            'orders' => $by('product_order'),
            'bookings' => $by('service_booking'),
            'recent' => $this->scoped($user)->leftJoin('users as m', 'm.id', '=', 't.member_id')->orderByDesc('t.created_at')->orderByDesc('t.id')->limit(5)
                ->get(['t.*', 'm.name as member_name'])->map(fn ($t) => $this->row($t))->all(),
        ];
    }

    /** The business's benefit redemptions, read from the app's own records (never copied). */
    public function redemptions(User $user, array $filters): array
    {
        $business = $this->business($user);
        if (! AppSchema::hasTable('redemptions')) {
            return ['rows' => [], 'total' => 0, 'page' => 1, 'per_page' => self::PER_PAGE];
        }
        $minor = fn (string $column) => "COALESCE(r.{$column}_minor, r.{$column} * 100, 0)";
        // Redemptions record their branch from API 2026_12_27_000001; older ones have none.
        $branches = AppSchema::hasColumn('redemptions', 'shop_location_id');
        $query = DB::table('redemptions as r')
            ->join('member_passes as mp', 'mp.id', '=', 'r.member_pass_id')
            ->join('partner_offers as o', 'o.id', '=', 'mp.partner_offer_id')
            ->join(AppSchema::publicTable('partners').' as p', 'p.id', '=', 'o.partner_id')
            ->leftJoin('users as m', 'm.id', '=', 'r.user_id')
            ->where('p.shop_id', $business->id)
            ->when($branches, fn (Builder $q) => $q->leftJoin('shop_locations as l', 'l.id', '=', 'r.shop_location_id'))
            ->when($branches && ($filters['location_id'] ?? null), fn (Builder $q) => $q->where('r.shop_location_id', (int) $filters['location_id']))
            ->when($filters['status'] ?? null, fn (Builder $q, $status) => $q->where('r.status', $status))
            ->when($filters['from'] ?? null, fn (Builder $q, $from) => $q->where('r.created_at', '>=', CarbonImmutable::parse($from, config('app.timezone'))->startOfDay()->utc()))
            ->when($filters['to'] ?? null, fn (Builder $q, $to) => $q->where('r.created_at', '<', CarbonImmutable::parse($to, config('app.timezone'))->addDay()->startOfDay()->utc()))
            ->when(trim((string) ($filters['q'] ?? '')), function (Builder $q, string $search) {
                $memberId = AppDatabase::idFromRef($search);
                $q->where(fn (Builder $w) => $w->whereRaw('LOWER(o.discount_code) LIKE ?', ['%'.mb_strtolower($search).'%'])
                    ->when($memberId, fn (Builder $w) => $w->orWhere('r.user_id', $memberId)));
            });
        $total = (clone $query)->count();
        $page = max(1, (int) ($filters['page'] ?? 1));
        $rows = $query->orderByDesc('r.created_at')->orderByDesc('r.id')->forPage($page, self::PER_PAGE)
            ->get(['r.id', 'r.status', 'r.created_at', 'r.user_id', 'm.name as member_name', 'o.discount_code', 'o.title',
                DB::raw($minor('quoted_amount').' as quoted_minor'), DB::raw($minor('paid_amount').' as paid_minor'), DB::raw($minor('saving_amount').' as saving_minor'),
                DB::raw($branches ? 'r.shop_location_id as location_id' : 'NULL as location_id'), DB::raw($branches ? 'l.label as location_label' : 'NULL as location_label')]);

        return [
            'rows' => $rows->map(fn ($r) => [
                'id' => (int) $r->id,
                'reference' => 'RDM-'.str_pad((string) $r->id, 6, '0', STR_PAD_LEFT),
                'type' => 'benefit_redemption',
                'status' => $r->status,
                'member' => $r->user_id ? ['ref' => AppDatabase::ref($r->user_id), 'name' => self::shortName($r->member_name)] : null,
                'benefit' => ['code' => $r->discount_code, 'title' => json_decode((string) $r->title, true)['en'] ?? null],
                'location' => $r->location_id ? ['id' => (int) $r->location_id, 'label' => $r->location_label] : null,
                'amount' => intdiv((int) $r->quoted_minor, 100),
                'paid' => intdiv((int) $r->paid_minor, 100),
                'saving' => intdiv((int) $r->saving_minor, 100),
                'created_at' => self::iso($r->created_at),
            ])->all(),
            'total' => $total,
            'page' => $page,
            'per_page' => self::PER_PAGE,
        ];
    }

    /* ------------------------------------------------------------------ Creating ------------------------------------------------------------------ */

    /** Record a product order the partner took (in store, by phone). A repeated submission returns the first. */
    public function createOrder(User $user, array $data): int
    {
        $business = $this->business($user);
        $location = $this->location($user, $data['location_id'] ?? null, 'orders.accept');
        if ($existing = $this->byKey($business->id, $data['idempotency_key'])) {
            return $existing;
        }
        $offerings = Offering::where('shop_id', $business->id)->whereIn('id', collect($data['items'])->pluck('offering_id'))->get()->keyBy('id');
        $items = [];
        foreach ($data['items'] as $index => $item) {
            $offering = $offerings->get((int) $item['offering_id']);
            if (! $offering || $offering->status !== 'active' || $offering->kind !== 'product') {
                throw ValidationException::withMessages(["items.$index.offering_id" => 'Choose one of your active products.']);
            }
            if (! $offering->knownPrice()) {
                throw ValidationException::withMessages(["items.$index.offering_id" => "Add a fixed price to {$offering->name} before ordering it."]);
            }
            $unit = $offering->knownPrice() * 100;
            $quantity = (int) $item['quantity'];
            if ($location !== null && DB::table('shop_offering_locations')->where('shop_offering_id', $offering->id)->exists()
                && ! DB::table('shop_offering_locations')->where('shop_offering_id', $offering->id)->where('shop_location_id', $location)->where('available', true)->exists()) {
                throw ValidationException::withMessages(["items.$index.offering_id" => "{$offering->name} is not offered at this branch."]);
            }
            $items[] = ['shop_offering_id' => $offering->id, 'name' => $offering->name, 'sku' => $offering->getAttribute('sku'),
                'unit_price_minor' => $unit, 'quantity' => $quantity, 'discount_minor' => 0, 'line_total_minor' => $unit * $quantity];
        }
        $gross = array_sum(array_column($items, 'line_total_minor'));

        return $this->insert($user, $business, $location, $data, 'product_order', 'pending', $gross, function (int $id) use ($items, $data, $location) {
            DB::table('product_orders')->insert(['partner_transaction_id' => $id, 'fulfilment' => $data['fulfilment'],
                'delivery_address' => $data['fulfilment'] === 'delivery' ? $data['delivery_address'] : null, 'notes' => $data['notes'] ?? null,
                'created_at' => now(), 'updated_at' => now()]);
            foreach ($items as $item) {
                DB::table('order_items')->insert($item + ['partner_transaction_id' => $id, 'created_at' => now(), 'updated_at' => now()]);
            }
            $this->stock->reserve($id, $location, $items);
        });
    }

    /** Record a booking request the partner took. Pricing is a snapshot; a quotation service starts at zero. */
    public function createBooking(User $user, array $data): int
    {
        $business = $this->business($user);
        $location = $this->location($user, $data['location_id'] ?? null, 'bookings.confirm');
        if ($existing = $this->byKey($business->id, $data['idempotency_key'])) {
            return $existing;
        }
        $offering = Offering::where('shop_id', $business->id)->whereKey((int) $data['offering_id'])->first();
        if (! $offering || $offering->status !== 'active' || $offering->kind !== 'service') {
            throw ValidationException::withMessages(['offering_id' => 'Choose one of your active services.']);
        }
        $gross = ($offering->knownPrice() ?? 0) * 100;

        return $this->insert($user, $business, $location, $data, 'service_booking', 'requested', $gross, function (int $id) use ($offering, $data) {
            DB::table('service_bookings')->insert(['partner_transaction_id' => $id, 'shop_offering_id' => $offering->id, 'offering_name' => $offering->name,
                'pricing_model' => $offering->pricing_model, 'preferred_at' => isset($data['preferred_at']) ? CarbonImmutable::parse($data['preferred_at'], config('app.timezone'))->utc() : null,
                'duration_minutes' => $offering->getAttribute('duration_minutes'), 'member_notes' => $data['notes'] ?? null, 'created_at' => now(), 'updated_at' => now()]);
        });
    }

    /* ------------------------------------------------------------------ Changing ------------------------------------------------------------------ */

    public function move(User $user, int $id, string $to, ?string $reason, int $version, ?string $code = null): void
    {
        // A refused code is returned, not thrown, so the wrong attempt is kept instead of rolled back.
        $refused = DB::transaction(function () use ($user, $id, $to, $reason, $version, $code): ?string {
            $t = $this->find($user, $id, lock: true);
            $this->authorise($user, TransactionWorkflow::permission($t->type, $to), $t);
            if (! TransactionWorkflow::allowed($t->type, $t->status, $to, $t->fulfilment ?? null)) {
                throw ValidationException::withMessages(['status' => 'This '.$this->noun($t).' cannot move from '.$this->label($t->type, $t->status).' to '.$this->label($t->type, $to).'.']);
            }
            if (TransactionWorkflow::needsReason($to) && trim((string) $reason) === '') {
                throw ValidationException::withMessages(['reason' => 'Say why, so the member and your team know.']);
            }
            if ($t->type === 'service_booking' && $to === 'completed' && $t->pricing_model === 'quote'
                && ! DB::table('booking_quotations')->where('partner_transaction_id', $t->id)->where('status', 'approved')->exists()) {
                throw ValidationException::withMessages(['status' => 'The member has not approved a quotation for this service yet.']);
            }
            if ($t->type === 'product_order') {
                if (in_array($to, DeliveryTrips::DRIVER_MOVES, true) && $this->trips->live($t->id)) {
                    throw ValidationException::withMessages(['status' => 'A RAVU driver is delivering this order and updates it. Cancel the driver first if you will deliver it yourself.']);
                }
                if ($to === 'cancelled' && $this->trips->cancel($t, $user)) {
                    $this->event($t->id, 'driver_cancelled', null, null, $user, null);
                }
            }
            $coded = DeliveryCodes::required($t);
            if ($coded && $to === 'completed') {
                $this->assertVersion($t, $version);
                if ($message = $this->codes->confirm($t, $code, $user)) {
                    $this->event($t->id, 'delivery_code_refused', null, null, $user, null);

                    return $message;
                }
                $this->event($t->id, 'delivery_confirmed', null, null, $user, null);
            }
            $this->update($t, $version, ['status' => $to], $user);
            if ($t->type === 'product_order' && in_array($to, StockReservations::RELEASING, true)) {
                $this->stock->release($t->id);
            }
            $this->event($t->id, 'status_changed', $t->status, $to, $user, $reason);
            if ($coded && $to === 'out_for_delivery') {
                $this->sendCode($t, $user);
            } elseif ($coded && $to === 'failed') {
                $this->codes->forget($t);
            }
            ActivityLog::record('partner', 'transaction_status_changed', ['reference' => $t->reference, 'from' => $t->status, 'to' => $to]);

            return null;
        });
        if ($refused !== null) {
            throw ValidationException::withMessages(['delivery_code' => $refused]);
        }
    }

    /** Send the client a new delivery code while the order is out, replacing the earlier one. */
    public function resendDeliveryCode(User $user, int $id, int $version): void
    {
        DB::transaction(function () use ($user, $id, $version) {
            $t = $this->find($user, $id, lock: true);
            $this->authorise($user, TransactionWorkflow::permission($t->type, 'completed'), $t);
            if (! DeliveryCodes::required($t) || $t->status !== 'out_for_delivery') {
                throw ValidationException::withMessages(['delivery_code' => 'Only an order that is out for delivery to a RAVU member has a delivery code.']);
            }
            if ($this->trips->live($t->id)) {
                throw ValidationException::withMessages(['delivery_code' => 'The driver sends the client a new code from their app.']);
            }
            $this->update($t, $version, [], $user);
            $this->sendCode($t, $user);
        });
    }

    /** Ask RAVU for a driver to collect a delivery order and take it to the client. */
    public function requestDriver(User $user, int $id, int $version): void
    {
        $this->withDriver($user, $id, 'orders.complete', function (object $t) use ($user, $version) {
            $this->update($t, $version, [], $user);
            $this->trips->request($t, max(0, (int) $t->total_minor - $this->paid($t->id)), $user);

            return 'driver_requested';
        });
    }

    /** Call off a driver who has not collected the order yet. */
    public function cancelDriver(User $user, int $id, int $version): void
    {
        $this->withDriver($user, $id, 'orders.complete', function (object $t) use ($user, $version) {
            $this->update($t, $version, [], $user);
            if (! $this->trips->cancel($t, $user)) {
                throw ValidationException::withMessages(['driver' => 'No driver is coming for this order.']);
            }

            return 'driver_cancelled';
        });
    }

    /** Make a new pickup or return code to show the driver. */
    public function renewDriverCode(User $user, int $id): void
    {
        $this->withDriver($user, $id, 'orders.complete', function (object $t) use ($user) {
            $this->trips->renewCode($t, $user);

            return 'driver_code_renewed';
        });
    }

    /** The driver's cash: "received" or "not_received" for the goods, "fee_paid" for a returned order's fee. */
    public function driverCash(User $user, int $id, string $answer): void
    {
        $this->withDriver($user, $id, 'payments.record', function (object $t) use ($user, $answer) {
            if ($answer === 'fee_paid') {
                $this->trips->reportFeePaid($t, $user);

                return 'driver_fee_paid';
            }
            $received = $this->trips->settleGoods($t, $answer === 'received', $user);
            if ($received === null) {
                return 'driver_cash_disputed';
            }
            $amount = min($received, (int) $t->total_minor - $this->paid($t->id));
            if ($amount > 0) {
                DB::table('payment_records')->insert(['partner_transaction_id' => $t->id, 'method' => 'cash', 'amount_minor' => $amount,
                    'status' => 'recorded', 'reference' => null, 'collected_by' => 'partner', 'received_at' => now(), 'recorded_by' => $user->id,
                    'created_at' => now(), 'updated_at' => now()]);
                $this->refreshPaymentStatus($t->id);
            }

            return 'driver_cash_received';
        });
    }

    /** Confirm a requested booking for a time, or move a confirmed one; refuses a slot the branch has no room for. */
    public function schedule(User $user, int $id, string $at, int $version): void
    {
        DB::transaction(function () use ($user, $id, $at, $version) {
            $t = $this->find($user, $id, lock: true);
            $this->authorise($user, 'bookings.confirm', $t);
            if ($t->type !== 'service_booking' || ! in_array($t->status, ['requested', 'confirmed', 'rescheduled'], true)) {
                throw ValidationException::withMessages(['scheduled_at' => 'Only a requested or confirmed booking can be given a time.']);
            }
            $start = CarbonImmutable::parse($at, config('app.timezone'))->utc();
            if ($start->isPast()) {
                throw ValidationException::withMessages(['scheduled_at' => 'Choose a time in the future.']);
            }
            $this->assertCapacity($t, $start);
            $to = $t->status === 'requested' ? 'confirmed' : 'rescheduled';
            DB::table('service_bookings')->where('partner_transaction_id', $t->id)->update(['scheduled_at' => $start, 'updated_at' => now()]);
            $this->update($t, $version, ['status' => $to], $user);
            $this->event($t->id, $to === 'confirmed' ? 'booking_confirmed' : 'booking_rescheduled', $t->status, $to, $user, null, ['scheduled_at' => $start->toIso8601String()]);
            ActivityLog::record('partner', 'booking_scheduled', ['reference' => $t->reference, 'scheduled_at' => $start->toIso8601String()]);
        });
    }

    /** Send the member a quotation; the booking waits for their answer, and an earlier open quotation is replaced. */
    public function submitQuotation(User $user, int $id, int $amountTzs, ?string $notes, int $version): void
    {
        DB::transaction(function () use ($user, $id, $amountTzs, $notes, $version) {
            $t = $this->find($user, $id, lock: true);
            $this->authorise($user, 'bookings.quotation', $t);
            if ($t->type !== 'service_booking' || ! in_array($t->status, ['requested', 'confirmed', 'rescheduled', 'checked_in', 'in_progress'], true)) {
                throw ValidationException::withMessages(['amount' => 'A quotation can be sent only before the work is finished.']);
            }
            DB::table('booking_quotations')->where('partner_transaction_id', $t->id)->where('status', 'submitted')
                ->update(['status' => 'superseded', 'decided_at' => now(), 'updated_at' => now()]);
            DB::table('booking_quotations')->insert(['partner_transaction_id' => $t->id, 'amount_minor' => $amountTzs * 100, 'notes' => $notes,
                'status' => 'submitted', 'submitted_by' => $user->id, 'created_at' => now(), 'updated_at' => now()]);
            $this->update($t, $version, ['status' => 'awaiting_member_approval'], $user);
            $this->event($t->id, 'quotation_submitted', $t->status, 'awaiting_member_approval', $user, $notes, ['amount' => $amountTzs, 'resume' => $t->status]);
            ActivityLog::record('partner', 'quotation_submitted', ['reference' => $t->reference, 'amount' => $amountTzs]);
        });
    }

    /**
     * Record the member's answer to the open quotation (given in person or by phone). Approval sets the
     * booking's price to the quotation and returns it to where it was; a declined quotation cancels it.
     */
    public function decideQuotation(User $user, int $id, string $decision, int $version): void
    {
        DB::transaction(function () use ($user, $id, $decision, $version) {
            $t = $this->find($user, $id, lock: true);
            $this->authorise($user, 'bookings.quotation', $t);
            $quote = DB::table('booking_quotations')->where('partner_transaction_id', $t->id)->where('status', 'submitted')->lockForUpdate()->first();
            if (! $quote || $t->status !== 'awaiting_member_approval') {
                throw ValidationException::withMessages(['decision' => 'There is no quotation waiting for the member.']);
            }
            $submitted = DB::table('partner_transaction_events')->where('partner_transaction_id', $t->id)->where('event', 'quotation_submitted')->orderByDesc('id')->value('data');
            $resume = json_decode((string) $submitted, true)['resume'] ?? 'confirmed';
            $to = $decision === 'approved' ? ($resume === 'requested' ? 'requested' : $resume) : 'cancelled';
            DB::table('booking_quotations')->where('id', $quote->id)->update(['status' => $decision, 'decided_at' => now(), 'updated_at' => now()]);
            $changes = ['status' => $to];
            if ($decision === 'approved') {
                $changes += ['gross_minor' => (int) $quote->amount_minor, 'discount_minor' => 0, 'total_minor' => (int) $quote->amount_minor];
            }
            $this->update($t, $version, $changes, $user);
            $this->event($t->id, 'quotation_'.$decision, $t->status, $to, $user, null, ['amount' => intdiv((int) $quote->amount_minor, 100)]);
            $this->refreshPaymentStatus($t->id);
            ActivityLog::record('partner', 'quotation_'.$decision, ['reference' => $t->reference]);
        });
    }

    /** Record money the partner received. It can never take the total past what is owed. */
    public function recordPayment(User $user, int $id, array $data): void
    {
        DB::transaction(function () use ($user, $id, $data) {
            $t = $this->find($user, $id, lock: true);
            $this->authorise($user, 'payments.record', $t);
            if (in_array($t->status, ['rejected', 'cancelled', 'declined', 'no_show'], true)) {
                throw ValidationException::withMessages(['amount' => 'This '.$this->noun($t).' was '.$this->label($t->type, $t->status).'; it takes no payments.']);
            }
            $this->assertPaymentsOpen($t);
            $amount = (int) $data['amount'] * 100;
            $outstanding = (int) $t->total_minor - $this->paid($t->id);
            if ($amount > $outstanding) {
                throw ValidationException::withMessages(['amount' => $outstanding > 0
                    ? 'That is more than the TZS '.number_format(intdiv($outstanding, 100)).' still owed.'
                    : 'Nothing is owed on this '.$this->noun($t).'.']);
            }
            DB::table('payment_records')->insert(['partner_transaction_id' => $t->id, 'method' => $data['method'], 'amount_minor' => $amount,
                'status' => 'recorded', 'reference' => $data['reference'] ?? null, 'collected_by' => 'partner',
                'received_at' => CarbonImmutable::parse($data['received_at'] ?? 'now', config('app.timezone'))->utc(), 'recorded_by' => $user->id,
                'created_at' => now(), 'updated_at' => now()]);
            $this->event($t->id, 'payment_recorded', null, null, $user, $data['reference'] ?? null, ['amount' => (int) $data['amount'], 'method' => $data['method']]);
            $this->refreshPaymentStatus($t->id);
            ActivityLog::record('partner', 'payment_recorded', ['reference' => $t->reference, 'amount' => (int) $data['amount'], 'method' => $data['method']]);
        });
    }

    /** Cancel a payment recorded by mistake. The record stays, marked void with the reason. */
    public function voidPayment(User $user, int $id, int $paymentId, string $reason): void
    {
        DB::transaction(function () use ($user, $id, $paymentId, $reason) {
            $t = $this->find($user, $id, lock: true);
            $this->authorise($user, 'payments.record', $t);
            $this->assertPaymentsOpen($t);
            $updated = DB::table('payment_records')->where('id', $paymentId)->where('partner_transaction_id', $t->id)->where('status', 'recorded')
                ->update(['status' => 'voided', 'void_reason' => $reason, 'voided_at' => now(), 'updated_at' => now()]);
            if (! $updated) {
                throw ValidationException::withMessages(['payment' => 'This payment was already voided.']);
            }
            $this->event($t->id, 'payment_voided', null, null, $user, $reason, ['payment_id' => $paymentId]);
            $this->refreshPaymentStatus($t->id);
            ActivityLog::record('partner', 'payment_voided', ['reference' => $t->reference]);
        });
    }

    /* ------------------------------------------------------------------ Internals ------------------------------------------------------------------ */

    public function business(User $user): PartnerBusiness
    {
        return $this->access->business($user) ?? throw new NotFoundHttpException;
    }

    /** One transaction this user may see, for the other workspace services (returns). */
    public function transaction(User $user, int $id, bool $lock = false): object
    {
        return $this->find($user, $id, $lock);
    }

    /** The amount recorded as received on a transaction, in minor units. */
    public function received(int $id): int
    {
        return $this->paid($id);
    }

    /** The business's transactions this user may see. */
    private function scoped(User $user): Builder
    {
        $business = $this->business($user);
        $locations = $this->access->locations($user);

        return DB::table('partner_transactions as t')->where('t.shop_id', $business->id)
            ->when($locations !== null, fn (Builder $q) => $q->whereIn('t.shop_location_id', $locations));
    }

    private function find(User $user, int $id, bool $lock = false): object
    {
        $query = $this->scoped($user)->where('t.id', $id)
            ->leftJoin('product_orders as po', 'po.partner_transaction_id', '=', 't.id')
            ->leftJoin('service_bookings as sb', 'sb.partner_transaction_id', '=', 't.id')
            ->leftJoin('shop_locations as l', 'l.id', '=', 't.shop_location_id')
            ->leftJoin('users as m', 'm.id', '=', 't.member_id')
            ->select(['t.*', 'po.fulfilment', 'sb.pricing_model', 'sb.scheduled_at', 'sb.duration_minutes', 'sb.shop_offering_id', 'l.label as location_label', 'm.name as member_name']);
        if ($lock && DB::getDriverName() === 'pgsql') {
            DB::table('partner_transactions')->where('id', $id)->lockForUpdate()->first();
        }

        return $query->first() ?? throw new NotFoundHttpException;
    }

    private function authorise(User $user, string $permission, object $t): void
    {
        if (! $this->access->can($user, $permission, $t->shop_location_id ? (int) $t->shop_location_id : null)) {
            abort(403, 'You do not have permission to do this.');
        }
    }

    /** One step with an order's driver: lock the order, check the permission, do it and keep its history. */
    private function withDriver(User $user, int $id, string $permission, \Closure $step): void
    {
        abort_unless(DeliveryTrips::available(), 404);
        DB::transaction(function () use ($user, $id, $permission, $step) {
            $t = $this->find($user, $id, lock: true);
            $this->authorise($user, $permission, $t);
            abort_unless($t->type === 'product_order' && $t->fulfilment === 'delivery', 404);
            $event = $step($t);
            $this->event($t->id, $event, null, null, $user, null);
            ActivityLog::record('partner', $event, ['reference' => $t->reference]);
        });
    }

    private function assertPaymentsOpen(object $t): void
    {
        if ($this->trips->holdsPayment($t->id)) {
            throw ValidationException::withMessages(['amount' => 'A RAVU driver collects the payment for this order. Confirm it once the driver has paid you.']);
        }
    }

    private function location(User $user, mixed $locationId, string $permission): ?int
    {
        $business = $this->business($user);
        $id = $locationId ? (int) $locationId : null;
        if ($id !== null && ! DB::table('shop_locations')->where('id', $id)->where('shop_id', $business->id)->exists()) {
            throw ValidationException::withMessages(['location_id' => 'Choose one of your branches.']);
        }
        if ($id === null && $this->access->locations($user) !== null) {
            throw ValidationException::withMessages(['location_id' => 'Choose the branch.']);
        }
        if (! $this->access->can($user, $permission, $id)) {
            abort(403, 'You do not have permission to do this.');
        }

        return $id;
    }

    private function byKey(int $shopId, string $key): ?int
    {
        $id = DB::table('partner_transactions')->where('shop_id', $shopId)->where('idempotency_key', $key)->value('id');

        return $id ? (int) $id : null;
    }

    private function insert(User $user, PartnerBusiness $business, ?int $location, array $data, string $type, string $status, int $gross, \Closure $details): int
    {
        $member = $this->member($data['member_code'] ?? null);

        return DB::transaction(function () use ($user, $business, $location, $data, $type, $status, $gross, $details, $member) {
            $id = DB::table('partner_transactions')->insertGetId([
                'reference' => $this->reference($type), 'shop_id' => $business->id, 'shop_location_id' => $location, 'member_id' => $member,
                'type' => $type, 'status' => $status, 'source' => 'partner', 'currency' => 'TZS', 'gross_minor' => $gross, 'discount_minor' => 0,
                'total_minor' => $gross, 'payment_status' => 'unpaid', 'idempotency_key' => $data['idempotency_key'], 'created_by' => $user->id,
                'updated_by' => $user->id, 'version' => 1, 'created_at' => now(), 'updated_at' => now(),
            ]);
            $details($id);
            $this->event($id, 'created', null, $status, $user, null);
            ActivityLog::record('partner', $type === 'product_order' ? 'order_recorded' : 'booking_recorded', ['transaction_id' => $id]);

            return $id;
        });
    }

    /** The member a Member ID names, or null for none; an unknown ID is refused. */
    private function member(?string $code): ?int
    {
        if (trim((string) $code) === '') {
            return null;
        }
        $id = AppDatabase::idFromRef($code);
        if (! $id || ! DB::table('users')->where('id', $id)->where('status', 'active')->whereNull('closed_at')->exists()) {
            throw ValidationException::withMessages(['member_code' => 'No active RAVU member has this ID. Check the Member ID with the member.']);
        }

        return $id;
    }

    private function reference(string $type): string
    {
        do {
            $reference = ($type === 'product_order' ? 'ORD-' : 'BKG-').Str::upper(Str::random(8));
        } while (DB::table('partner_transactions')->where('reference', $reference)->exists());

        return $reference;
    }

    private function assertCapacity(object $t, CarbonImmutable $start): void
    {
        $minutes = (int) ($t->duration_minutes ?: self::DEFAULT_SLOT_MINUTES);
        $end = $start->addMinutes($minutes);
        $capacity = 1;
        if ($t->shop_offering_id && $t->shop_location_id && AppSchema::hasTable('shop_offering_locations')) {
            $capacity = (int) (DB::table('shop_offering_locations')->where('shop_offering_id', $t->shop_offering_id)
                ->where('shop_location_id', $t->shop_location_id)->value('capacity') ?: 1);
        }
        // Bookings of the same service at the same branch that overlap the new slot.
        $overlapping = DB::table('service_bookings as sb')->join('partner_transactions as t', 't.id', '=', 'sb.partner_transaction_id')
            ->where('t.shop_id', $t->shop_id)->where('t.id', '!=', $t->id)
            ->where('sb.shop_offering_id', $t->shop_offering_id)
            ->where(fn (Builder $q) => $t->shop_location_id ? $q->where('t.shop_location_id', $t->shop_location_id) : $q->whereNull('t.shop_location_id'))
            ->whereIn('t.status', TransactionWorkflow::HOLDS_SLOT)
            ->whereNotNull('sb.scheduled_at')->where('sb.scheduled_at', '<', $end)->where('sb.scheduled_at', '>', $start->subMinutes(24 * 60))
            ->lockForUpdate()->get(['sb.scheduled_at', 'sb.duration_minutes'])
            ->filter(fn ($b) => CarbonImmutable::parse($b->scheduled_at, 'UTC')->addMinutes((int) ($b->duration_minutes ?: self::DEFAULT_SLOT_MINUTES))->greaterThan($start))
            ->count();
        if ($overlapping >= $capacity) {
            throw ValidationException::withMessages(['scheduled_at' => 'That time is fully booked at this branch. Choose another time.']);
        }
    }

    private function sendCode(object $t, User $user): void
    {
        $issue = $this->codes->issue($t);
        if ($issue === null) {
            throw ValidationException::withMessages(['delivery_code' => 'No more codes can be sent for this order. If the client cannot confirm it, mark it failed and say why.']);
        }
        $this->event($t->id, 'delivery_code_sent', null, null, $user, null, ['issue' => $issue]);
    }

    private function assertVersion(object $t, int $version): void
    {
        if ((int) $t->version !== $version) {
            throw ValidationException::withMessages(['version' => 'Someone changed this '.$this->noun($t).' while you had it open. Reload it and try again.']);
        }
    }

    private function update(object $t, int $version, array $changes, User $user): void
    {
        $updated = DB::table('partner_transactions')->where('id', $t->id)->where('version', $version)
            ->update($changes + ['version' => $version + 1, 'updated_by' => $user->id, 'updated_at' => now()]);
        if (! $updated) {
            throw ValidationException::withMessages(['version' => 'Someone changed this '.$this->noun($t).' while you had it open. Reload it and try again.']);
        }
    }

    private function event(int $id, string $event, ?string $from, ?string $to, User $user, ?string $note, array $data = []): void
    {
        DB::table('partner_transaction_events')->insert(['partner_transaction_id' => $id, 'event' => $event, 'from_status' => $from, 'to_status' => $to,
            'actor_id' => $user->id, 'note' => $note ? mb_substr($note, 0, 2000) : null, 'data' => $data ? json_encode($data) : null, 'created_at' => now()]);
    }

    private function paid(int $id): int
    {
        return (int) DB::table('payment_records')->where('partner_transaction_id', $id)->where('status', 'recorded')->sum('amount_minor');
    }

    private function refreshPaymentStatus(int $id): void
    {
        $t = DB::table('partner_transactions')->where('id', $id)->first(['total_minor', 'payment_status']);
        if (in_array($t->payment_status, ['refunded', 'partially_refunded'], true)) {
            return;
        }
        $paid = $this->paid($id);
        $status = match (true) {
            $paid === 0 => 'unpaid',
            $paid >= (int) $t->total_minor => 'paid',
            default => 'partially_paid',
        };
        DB::table('partner_transactions')->where('id', $id)->update(['payment_status' => $status]);
    }

    /** "2 × Engine oil, 1 × Brake pads" or the booked service, per transaction id. */
    private function itemSummaries(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        $summaries = [];
        foreach (DB::table('order_items')->whereIn('partner_transaction_id', $ids)->orderBy('id')->get(['partner_transaction_id', 'name', 'quantity']) as $item) {
            $summaries[$item->partner_transaction_id][] = $item->quantity.' × '.$item->name;
        }
        $summaries = array_map(fn ($lines) => implode(', ', $lines), $summaries);
        foreach (DB::table('service_bookings')->whereIn('partner_transaction_id', $ids)->get(['partner_transaction_id', 'offering_name', 'scheduled_at']) as $booking) {
            $summaries[$booking->partner_transaction_id] = $booking->offering_name;
        }

        return $summaries;
    }

    private function row(object $t, ?int $paid = null): array
    {
        $paid ??= $this->paid((int) $t->id);

        return [
            'id' => (int) $t->id,
            'reference' => $t->reference,
            'type' => $t->type,
            'status' => $t->status,
            'status_label' => $this->label($t->type, $t->status),
            'location' => $t->shop_location_id ? ['id' => (int) $t->shop_location_id, 'label' => $t->location_label ?? null] : null,
            'member' => $t->member_id ? ['ref' => AppDatabase::ref($t->member_id), 'name' => self::shortName($t->member_name ?? null)] : null,
            'source' => $t->source,
            'gross' => intdiv((int) $t->gross_minor, 100),
            'discount' => intdiv((int) $t->discount_minor, 100),
            'total' => intdiv((int) $t->total_minor, 100),
            'paid' => intdiv($paid, 100),
            'outstanding' => intdiv(max(0, (int) $t->total_minor - $paid), 100),
            'payment_status' => $t->payment_status,
            'version' => (int) $t->version,
            'created_at' => self::iso($t->created_at),
            'updated_at' => self::iso($t->updated_at),
        ];
    }

    private function label(string $type, string $status): string
    {
        return TransactionWorkflow::statuses($type)[$status] ?? $status;
    }

    private function noun(object $t): string
    {
        return $t->type === 'service_booking' ? 'booking' : 'order';
    }

    public static function iso(mixed $value): ?string
    {
        return $value ? CarbonImmutable::parse($value, 'UTC')->toIso8601String() : null;
    }

    /** "Juma Ally Mwakasege" → "Juma M.": enough to greet the member, no more. */
    public static function shortName(?string $name): string
    {
        $parts = preg_split('/\s+/', trim((string) $name), -1, PREG_SPLIT_NO_EMPTY);
        if (! $parts) {
            return 'RAVU member';
        }

        return count($parts) > 1 ? $parts[0].' '.mb_strtoupper(mb_substr(end($parts), 0, 1)).'.' : $parts[0];
    }
}
