<?php

namespace App\Services\PartnerWorkspace;

use App\Models\PartnerBranchProfile;
use App\Models\PartnerBusinessProfile;
use App\Models\User;
use App\Models\UserNotification;
use App\Support\AppSchema;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * RAVU drivers carrying a delivery order. The partner asks for a driver here and may call it off until the
 * goods are collected; the RAVU API offers the delivery to drivers and makes every other move.
 *
 * Goods change hands only against a code. The partner shows the driver the pickup code when handing over
 * the order, and the return code when an undelivered order comes back; the client gives their own code at
 * the door. The client pays the driver in cash, so the driver then owes the shop the money for the goods
 * (driver_cash_debts) until the shop confirms here that it has it.
 *
 * Callers lock the order first (TransactionService::find), as the API does, so the two never wait for
 * each other.
 */
class DeliveryTrips
{
    public const STATUSES = [
        'searching' => 'Looking for a driver', 'accepted' => 'Driver on the way to you', 'at_shop' => 'Driver at your branch',
        'out' => 'On the way to the client', 'at_client' => 'Driver with the client', 'delivered' => 'Delivered',
        'returning' => 'Coming back to you', 'returned' => 'Returned to you', 'cancelled' => 'Driver request cancelled', 'expired' => 'No driver found',
    ];

    /** The same, for RAVU staff. */
    public const ADMIN_STATUSES = [
        'searching' => 'Looking for a driver', 'accepted' => 'Driver going to the shop', 'at_shop' => 'Driver at the shop',
        'out' => 'Driver on the way to the client', 'at_client' => 'Driver with the client', 'delivered' => 'Delivered by driver',
        'returning' => 'Driver returning the order', 'returned' => 'Returned to the shop', 'cancelled' => 'Driver request cancelled', 'expired' => 'No driver found',
    ];

    public const LIVE = ['searching', 'accepted', 'at_shop', 'out', 'at_client', 'returning'];

    /** Before the driver has the goods, so the partner may still call it off. */
    public const BEFORE_PICKUP = ['searching', 'accepted', 'at_shop'];

    /** Order moves the driver makes while a delivery is live. */
    public const DRIVER_MOVES = ['out_for_delivery', 'completed', 'failed'];

    private const ORDER_STATUSES = ['accepted', 'preparing'];

    private const VEHICLES = ['motorcycle' => 'Motorcycle', 'tuktuk' => 'Tuktuk'];

    private const RETURN_REASONS = [
        'client_absent' => 'The client was not there', 'client_refused' => 'The client refused the order', 'cannot_pay' => 'The client could not pay',
        'wrong_address' => 'The address was wrong', 'code_problem' => 'The client could not give their code',
        // Recorded by RAVU staff.
        'driver_problem' => 'The driver could not finish the delivery', 'goods_lost' => 'The goods were not delivered or returned',
    ];

    /** The most cash a driver may carry for shops, as in the API (ravu.deliveries.cash_limit_tzs). */
    private const CASH_LIMIT_MINOR = 200000 * 100;

    private const MAX_ATTEMPTS = 5;

    /** The API's tables (2026_12_31_000004) are in place. */
    public static function available(): bool
    {
        return AppSchema::hasTable('delivery_trips');
    }

    /** The latest delivery of an order, or null when no driver was ever asked for. */
    public function latest(int $orderId): ?object
    {
        return self::available() ? DB::table('delivery_trips')->where('partner_transaction_id', $orderId)->orderByDesc('id')->first() : null;
    }

    public function live(int $orderId): ?object
    {
        $trip = $this->latest($orderId);

        return $trip && in_array($trip->status, self::LIVE, true) ? $trip : null;
    }

    /** Whether the client's payment for the goods is the driver's to collect, or still with the driver. */
    public function holdsPayment(int $orderId): bool
    {
        $trip = $this->latest($orderId);

        return $trip && (in_array($trip->status, self::LIVE, true)
            || DB::table('driver_cash_debts')->where('delivery_trip_id', $trip->id)->where('kind', 'goods')->where('status', '!=', 'settled')->exists());
    }

    /** Why a driver cannot carry this order, in the partner's words; null when one can. */
    public function refusal(object $t, object $order, int $outstandingMinor): ?string
    {
        return match (true) {
            $t->member_id === null => 'RAVU drivers deliver only to RAVU members, because the client confirms the delivery in the app.',
            ! in_array($t->status, self::ORDER_STATUSES, true) => 'A driver can be asked for only while the order is accepted or being prepared.',
            $t->shop_location_id === null => 'This order has no branch, so a driver would not know where to collect it.',
            ($order->delivery_latitude ?? null) === null => 'The client did not put their address on the map, so a driver cannot be sent.',
            ! ($order->delivery_fee_minor ?? null) => 'The client did not agree a delivery fee for this order, so a driver cannot be sent.',
            $outstandingMinor > self::CASH_LIMIT_MINOR => 'The client still owes more than TZS '.number_format(intdiv(self::CASH_LIMIT_MINOR, 100)).', the most a driver may collect. Take payment for the goods first.',
            $this->branchPoint($t) === null => 'Put this branch on the map in Business Registration, so the driver knows where to collect.',
            default => null,
        };
    }

    /** Ask for a driver. Call inside a transaction that holds the order. */
    public function request(object $t, int $outstandingMinor, User $user): void
    {
        if ($this->live($t->id)) {
            throw ValidationException::withMessages(['driver' => 'A driver was already asked for.']);
        }
        $order = DB::table('product_orders')->where('partner_transaction_id', $t->id)->first();
        if ($refusal = $this->refusal($t, $order, $outstandingMinor)) {
            throw ValidationException::withMessages(['driver' => $refusal]);
        }
        $branch = DB::table('shop_locations as l')->join('shops as s', 's.id', '=', 'l.shop_id')->where('l.id', $t->shop_location_id)
            ->first(['l.address', 'l.area_code', 's.area_code as shop_area_code']);
        $point = $this->branchPoint($t);
        $id = DB::table('delivery_trips')->insertGetId([
            'partner_transaction_id' => $t->id, 'shop_id' => $t->shop_id, 'shop_location_id' => $t->shop_location_id, 'member_id' => $t->member_id,
            'status' => 'searching', 'area_code' => $branch->area_code ?: $branch->shop_area_code, 'vehicle_type' => $order->delivery_vehicle_type,
            'fee_minor' => $order->delivery_fee_minor, 'goods_minor' => $outstandingMinor,
            'pickup_address' => $branch->address, 'pickup_latitude' => $point['latitude'], 'pickup_longitude' => $point['longitude'],
            'dropoff_address' => (string) $order->delivery_address, 'dropoff_latitude' => $order->delivery_latitude, 'dropoff_longitude' => $order->delivery_longitude,
            'distance_meters' => $order->delivery_distance_meters, 'duration_seconds' => $order->delivery_duration_seconds,
            'requested_by' => $user->id, 'searching_since' => now(), 'version' => 1, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->event($id, 'requested', null, 'searching', $user);
    }

    /** Call off a delivery whose goods are still at the shop. Returns false when there was none to call off. */
    public function cancel(object $t, User $user): bool
    {
        $trip = $this->live($t->id);
        if (! $trip) {
            return false;
        }
        if (! in_array($trip->status, self::BEFORE_PICKUP, true)) {
            throw ValidationException::withMessages(['driver' => 'The driver already has the order, so it can no longer be called off.']);
        }
        $this->trip($trip)->update(['status' => 'cancelled', 'driver_id' => null, 'pickup_code' => null, 'closed_at' => now(), 'version' => (int) $trip->version + 1, 'updated_at' => now()]);
        DB::table('delivery_offers')->where('delivery_trip_id', $trip->id)->where('status', 'pending')->update(['status' => 'revoked', 'updated_at' => now()]);
        $this->event($trip->id, 'cancelled', $trip->status, 'cancelled', $user, $trip->driver_id ? ['driver_id' => (int) $trip->driver_id] : []);
        if ($trip->driver_id) {
            UserNotification::create([
                'user_id' => $trip->driver_id,
                'type' => 'delivery.cancelled',
                'title' => ['en' => "Delivery {$t->reference} was cancelled", 'sw' => "Usafirishaji wa {$t->reference} umesitishwa"],
                'body' => ['en' => 'The shop no longer needs you to collect this order.', 'sw' => 'Duka halihitaji tena uchukue oda hii.'],
                'data' => ['reference' => $t->reference],
                'deduplication_key' => "delivery-cancelled:{$trip->id}",
            ]);
        }

        return true;
    }

    /** Replace the code the shop shows now, for one that is locked or was shown too early. */
    public function renewCode(object $t, User $user): void
    {
        $trip = $this->live($t->id);
        $kind = $trip ? $this->codeKind($trip) : null;
        if ($kind === null) {
            throw ValidationException::withMessages(['driver' => 'There is no code to show the driver now.']);
        }
        $this->trip($trip)->update([$kind.'_code' => (string) random_int(1000, 9999), $kind.'_attempts' => 0, 'version' => (int) $trip->version + 1, 'updated_at' => now()]);
        $this->event($trip->id, $kind.'_code_renewed', null, null, $user);
    }

    /**
     * The driver's money for the goods arrived, or did not although the driver says so. Returns the amount
     * received, for the order's payments; null when the partner disputes it, which RAVU then settles.
     */
    public function settleGoods(object $t, bool $received, User $user): ?int
    {
        $debt = $this->debt($t, 'goods');
        if (! $debt || $debt->status === 'settled') {
            throw ValidationException::withMessages(['driver' => 'The driver owes you nothing for this order.']);
        }
        if (! $received && $debt->status !== 'reported') {
            throw ValidationException::withMessages(['driver' => 'The driver has not said they paid you yet.']);
        }
        $this->updateDebt($debt, $received ? ['status' => 'settled', 'settled_at' => now(), 'settled_by' => $user->id] : ['status' => 'disputed']);
        $this->event((int) $debt->delivery_trip_id, $received ? 'cash_received' : 'cash_disputed', null, null, $user, ['amount_tzs' => intdiv((int) $debt->amount_minor, 100)]);

        return $received ? (int) $debt->amount_minor : null;
    }

    /** The shop says it paid the driver's fee for a returned order; the driver confirms it in their app. */
    public function reportFeePaid(object $t, User $user): void
    {
        $debt = $this->debt($t, 'return_fee');
        if (! $debt || $debt->status !== 'open') {
            throw ValidationException::withMessages(['driver' => 'There is no driver fee to pay for this order.']);
        }
        $this->updateDebt($debt, ['status' => 'reported', 'reported_at' => now()]);
        $this->event((int) $debt->delivery_trip_id, 'return_fee_paid', null, null, $user, ['amount_tzs' => intdiv((int) $debt->amount_minor, 100)]);
    }

    /**
     * What the partner sees about the driver, or null for an order drivers never carry. The codes go only to
     * people who may hand over orders.
     */
    public function state(object $t, ?object $order, int $outstandingMinor, bool $mayHandOver, bool $mayTakeCash): ?array
    {
        if (! self::available() || $order?->fulfilment !== 'delivery') {
            return null;
        }
        $trip = $this->latest($t->id);
        $live = $trip && in_array($trip->status, self::LIVE, true);
        $open = in_array($t->status, self::ORDER_STATUSES, true);
        $refusal = $live || ! $open ? null : $this->refusal($t, $order, $outstandingMinor);

        return [
            'trip' => $trip ? $this->present($trip, $live, $mayHandOver, $mayTakeCash) : null,
            'can_request' => $mayHandOver && ! $live && $open && $refusal === null,
            'refusal' => $mayHandOver ? $refusal : null,
            'fee' => ($order->delivery_fee_minor ?? null) ? intdiv((int) $order->delivery_fee_minor, 100) : null,
        ];
    }

    private function present(object $trip, bool $live, bool $mayHandOver, bool $mayTakeCash): array
    {
        $debts = DB::table('driver_cash_debts')->where('delivery_trip_id', $trip->id)->get()->keyBy('kind');
        $kind = $live ? $this->codeKind($trip) : null;
        $locked = $kind !== null && (int) $trip->{$kind.'_attempts'} >= self::MAX_ATTEMPTS;
        // The partner needs the driver's number only while something is still to be done together.
        $reachable = $live || $debts->contains(fn ($debt) => $debt->status !== 'settled');
        $debt = fn (string $name) => ($d = $debts->get($name)) ? [
            'amount' => intdiv((int) $d->amount_minor, 100), 'status' => $d->status, 'due_at' => TransactionService::iso($d->due_at), 'settled_at' => TransactionService::iso($d->settled_at),
        ] : null;

        return [
            'id' => (int) $trip->id,
            'status' => $trip->status,
            'status_label' => self::STATUSES[$trip->status] ?? $trip->status,
            'live' => $live,
            'can_cancel' => $mayHandOver && in_array($trip->status, self::BEFORE_PICKUP, true),
            'can_take_cash' => $mayTakeCash,
            'driver' => $trip->driver_id ? $this->driver((int) $trip->driver_id, $reachable) : null,
            'vehicle' => self::VEHICLES[$trip->vehicle_type] ?? $trip->vehicle_type,
            'fee' => intdiv((int) $trip->fee_minor, 100),
            'goods' => intdiv((int) $trip->goods_minor, 100),
            'collects' => intdiv((int) $trip->fee_minor + (int) $trip->goods_minor, 100),
            'distance_km' => round((int) $trip->distance_meters / 1000, 1),
            'code' => $kind !== null && $mayHandOver ? ['kind' => $kind, 'value' => $locked ? null : $trip->{$kind.'_code'}, 'locked' => $locked] : null,
            'return_reason' => $trip->return_reason ? (self::RETURN_REASONS[$trip->return_reason] ?? $trip->return_reason) : null,
            'return_note' => $trip->return_note,
            'goods_debt' => $debt('goods'),
            'fee_debt' => $debt('return_fee'),
        ];
    }

    private function driver(int $id, bool $reachable): array
    {
        $driver = DB::table('users as u')->leftJoin('driver_profiles as d', 'd.user_id', '=', 'u.id')->where('u.id', $id)->first(['u.name', 'u.phone', 'd.vehicle_plate']);

        return ['name' => $driver?->name, 'phone' => $reachable ? $driver?->phone : null, 'plate' => $driver?->vehicle_plate];
    }

    /** Which code the shop shows at this point, if any. */
    private function codeKind(object $trip): ?string
    {
        return match ($trip->status) {
            'accepted', 'at_shop' => 'pickup',
            'returning' => 'return',
            default => null,
        };
    }

    /** The branch's point as the API reads it (BranchPoint). @return array{latitude: float, longitude: float}|null */
    private function branchPoint(object $t): ?array
    {
        $location = $t->shop_location_id ? DB::table('shop_locations')->where('id', $t->shop_location_id)->first() : null;
        if (! $location) {
            return null;
        }
        $points = [PartnerBranchProfile::forLocations([(int) $location->id])->get((int) $location->id),
            $location->is_primary ? PartnerBusinessProfile::forBusiness((int) $location->shop_id) : null, (array) $location];
        foreach ($points as $point) {
            if (is_numeric($point['latitude'] ?? null) && is_numeric($point['longitude'] ?? null)) {
                return ['latitude' => (float) $point['latitude'], 'longitude' => (float) $point['longitude']];
            }
        }

        return null;
    }

    private function debt(object $t, string $kind): ?object
    {
        $trip = $this->latest($t->id);

        return $trip ? DB::table('driver_cash_debts')->where('delivery_trip_id', $trip->id)->where('kind', $kind)->first() : null;
    }

    private function updateDebt(object $debt, array $changes): void
    {
        // The driver may report a payment at the same moment; the version keeps the two apart.
        $updated = DB::table('driver_cash_debts')->where('id', $debt->id)->where('version', $debt->version)
            ->update($changes + ['version' => (int) $debt->version + 1, 'updated_at' => now()]);
        if (! $updated) {
            throw ValidationException::withMessages(['driver' => 'The driver changed this payment just now. Reload the order and try again.']);
        }
    }

    private function trip(object $trip): Builder
    {
        return DB::table('delivery_trips')->where('id', $trip->id);
    }

    private function event(int $tripId, string $event, ?string $from, ?string $to, User $user, array $data = []): void
    {
        DB::table('delivery_trip_events')->insert(['delivery_trip_id' => $tripId, 'event' => $event, 'from_status' => $from, 'to_status' => $to,
            'actor_id' => $user->id, 'data' => $data ? json_encode($data) : null, 'created_at' => now()]);
    }
}
