<?php

namespace App\Http\Controllers;

use App\Services\PartnerWorkspace\DeliveryCodes;
use App\Services\PartnerWorkspace\DeliveryTrips;
use App\Services\PartnerWorkspace\TransactionService;
use App\Services\PartnerWorkspace\TransactionWorkflow;
use App\Services\RavuApp\AppDatabase;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Super Admin's read-only view of every partner order and booking, from the RAVU app or recorded by
 * the business. Partners work their own orders in the Partner Dashboard; this list is for oversight.
 */
class AdminOrderController extends Controller
{
    private const PER_PAGE = 25;

    public function index(Request $request): JsonResponse
    {
        if (! TransactionService::available()) {
            return response()->json(['available' => false]);
        }

        $filters = $request->validate([
            'source' => ['nullable', Rule::in(['partner', 'member_app'])],
            'type' => ['nullable', Rule::in(['product_order', 'service_booking'])],
            'status' => ['nullable', 'string', 'max:30'],
            'q' => ['nullable', 'string', 'max:80'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $query = DB::table('partner_transactions as t')
            ->leftJoin('shops as s', 's.id', '=', 't.shop_id')
            ->leftJoin('shop_locations as l', 'l.id', '=', 't.shop_location_id')
            ->whereIn('t.type', ['product_order', 'service_booking'])
            ->when($filters['source'] ?? null, fn (Builder $q, $source) => $q->where('t.source', $source))
            ->when($filters['type'] ?? null, fn (Builder $q, $type) => $q->where('t.type', $type))
            ->when($filters['status'] ?? null, fn (Builder $q, $status) => $q->where('t.status', $status))
            ->when(trim((string) ($filters['q'] ?? '')), function (Builder $q, string $search) {
                $memberId = AppDatabase::idFromRef($search);
                $like = '%'.mb_strtolower($search).'%';
                $q->where(fn (Builder $w) => $w->whereRaw('LOWER(t.reference) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(s.name) LIKE ?', [$like])
                    ->when($memberId, fn (Builder $m) => $m->orWhere('t.member_id', $memberId)));
            });

        $total = (clone $query)->count();
        $page = max(1, (int) ($filters['page'] ?? 1));
        $counts = DB::table('partner_transactions')->whereIn('type', ['product_order', 'service_booking'])
            ->selectRaw('source as key, COUNT(*) as total')->groupBy('source')->pluck('total', 'key');

        // Proof of delivery, from API 2026_12_31_000001.
        $proof = DeliveryCodes::available();
        $query->leftJoin('product_orders as po', 'po.partner_transaction_id', '=', 't.id');

        $rows = $query->orderByDesc('t.created_at')->orderByDesc('t.id')->forPage($page, self::PER_PAGE)
            ->get(['t.id', 't.reference', 't.type', 't.status', 't.source', 't.member_id', 't.payment_status', 't.gross_minor', 't.discount_minor',
                't.total_minor', 't.created_at', 's.name as business', 'l.label as branch', 'po.fulfilment',
                DB::raw($proof ? 'po.delivery_code_sent_at' : 'NULL as delivery_code_sent_at'), DB::raw($proof ? 'po.delivery_confirmed_at' : 'NULL as delivery_confirmed_at')]);

        // The latest RAVU driver delivery of each order, and money the driver still holds for the shop.
        $trips = DeliveryTrips::available() ? DB::table('delivery_trips as d')->leftJoin('users as u', 'u.id', '=', 'd.driver_id')
            ->leftJoin('driver_cash_debts as c', fn ($join) => $join->on('c.delivery_trip_id', '=', 'd.id')->where('c.kind', 'goods')->where('c.status', '!=', 'settled'))
            ->whereIn('d.partner_transaction_id', $rows->pluck('id'))->orderBy('d.id')
            ->get(['d.partner_transaction_id', 'd.status', 'u.name as driver', 'c.amount_minor', 'c.status as cash_status'])->keyBy('partner_transaction_id') : collect();

        return response()->json([
            'available' => true,
            'rows' => $rows->map(fn ($t) => [
                'id' => (int) $t->id,
                'reference' => $t->reference,
                'type' => $t->type,
                'status' => $t->status,
                'status_label' => TransactionWorkflow::statuses($t->type)[$t->status] ?? $t->status,
                'source' => $t->source,
                'business' => $t->business,
                'branch' => $t->branch,
                'member' => $t->member_id ? AppDatabase::ref($t->member_id) : null,
                'delivery' => $t->fulfilment === 'delivery' ? [
                    'code_sent_at' => TransactionService::iso($t->delivery_code_sent_at),
                    'confirmed_at' => TransactionService::iso($t->delivery_confirmed_at),
                    'driver' => ($trip = $trips->get($t->id)) ? [
                        'status_label' => DeliveryTrips::ADMIN_STATUSES[$trip->status] ?? $trip->status, 'name' => $trip->driver,
                        'owes_shop' => $trip->amount_minor ? intdiv((int) $trip->amount_minor, 100) : null, 'disputed' => $trip->cash_status === 'disputed',
                    ] : null,
                ] : null,
                'payment_status' => $t->payment_status,
                'gross' => intdiv((int) $t->gross_minor, 100),
                'discount' => intdiv((int) $t->discount_minor, 100),
                'total' => intdiv((int) $t->total_minor, 100),
                'created_at' => TransactionService::iso($t->created_at),
            ])->all(),
            'total' => $total,
            'page' => $page,
            'per_page' => self::PER_PAGE,
            'counts' => ['member_app' => (int) ($counts['member_app'] ?? 0), 'partner' => (int) ($counts['partner'] ?? 0)],
            'statuses' => TransactionWorkflow::statuses('product_order') + TransactionWorkflow::statuses('service_booking'),
        ]);
    }
}
