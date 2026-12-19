<?php

namespace App\Services\PartnerWorkspace;

use App\Support\AppSchema;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Stock held for product orders, shared with the RAVU API (stock_reservations, API 2026_12_27_000001).
 *
 * An order takes its quantities off the stock they were checked against: the branch's own stock where
 * the branch tracks it, else the product's. A rejected, cancelled or failed order gives exactly those
 * units back, once. Untracked stock (NULL) is never limited. Until the API update has run, nothing is
 * held, as before.
 */
class StockReservations
{
    /** Order statuses that give held stock back. */
    public const RELEASING = ['rejected', 'cancelled', 'failed'];

    public static function available(): bool
    {
        return AppSchema::hasTable('stock_reservations');
    }

    /**
     * Hold stock for an order's lines; call inside the order's transaction.
     *
     * @param  list<array{shop_offering_id:int, name:string, quantity:int}>  $lines
     * @param  string  $field  the validation key prefix for an error, e.g. "items"
     */
    public function reserve(int $transactionId, ?int $locationId, array $lines, string $field = 'items'): void
    {
        if (! self::available()) {
            return;
        }
        foreach ($lines as $index => $line) {
            $quantity = (int) $line['quantity'];
            $branch = $locationId ? DB::table('shop_offering_locations')->where('shop_offering_id', $line['shop_offering_id'])
                ->where('shop_location_id', $locationId)->whereNotNull('stock_quantity')->first(['id', 'stock_quantity']) : null;
            if ($branch) {
                $left = (int) $branch->stock_quantity;
                $taken = DB::table('shop_offering_locations')->where('id', $branch->id)->where('stock_quantity', '>=', $quantity)
                    ->update(['stock_quantity' => DB::raw('stock_quantity - '.$quantity), 'updated_at' => now()]);
            } else {
                $left = DB::table('shop_offerings')->where('id', $line['shop_offering_id'])->value('stock_quantity');
                if ($left === null) {
                    continue;
                }
                $taken = DB::table('shop_offerings')->where('id', $line['shop_offering_id'])->where('stock_quantity', '>=', $quantity)
                    ->update(['stock_quantity' => DB::raw('stock_quantity - '.$quantity)]);
            }
            if ($taken !== 1) {
                throw ValidationException::withMessages(["$field.$index.quantity" => ((int) $left === 0 ? "{$line['name']} is out of stock" : "Only {$left} of {$line['name']} left").($branch ? ' at this branch.' : '.')]);
            }
            DB::table('stock_reservations')->insert(['partner_transaction_id' => $transactionId, 'shop_offering_id' => $line['shop_offering_id'],
                'shop_offering_location_id' => $branch?->id, 'quantity' => $quantity, 'created_at' => now(), 'updated_at' => now()]);
        }
    }

    /** Give an order's held stock back, once; call inside the transaction that rejects or cancels it. */
    public function release(int $transactionId): void
    {
        if (! self::available()) {
            return;
        }
        $held = DB::table('stock_reservations')->where('partner_transaction_id', $transactionId)->whereNull('released_at')->lockForUpdate()->get();
        foreach ($held as $row) {
            if ($row->shop_offering_location_id) {
                DB::table('shop_offering_locations')->where('id', $row->shop_offering_location_id)->whereNotNull('stock_quantity')
                    ->update(['stock_quantity' => DB::raw('stock_quantity + '.(int) $row->quantity), 'updated_at' => now()]);
            } else {
                DB::table('shop_offerings')->where('id', $row->shop_offering_id)->whereNotNull('stock_quantity')
                    ->update(['stock_quantity' => DB::raw('stock_quantity + '.(int) $row->quantity)]);
            }
            DB::table('stock_reservations')->where('id', $row->id)->update(['released_at' => now(), 'updated_at' => now()]);
        }
    }
}
