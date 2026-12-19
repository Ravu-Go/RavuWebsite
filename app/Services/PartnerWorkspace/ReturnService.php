<?php

namespace App\Services\PartnerWorkspace;

use App\Models\ActivityLog;
use App\Models\User;
use App\Services\RavuApp\AppDatabase;
use App\Support\AppSchema;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Returns & Refunds for one partner business. A return request always belongs to one of the business's
 * transactions, so it inherits that transaction's branch: branch staff see and decide only their own.
 *
 * The RAVU API's constraints are the backstop (one open request per transaction, a refund never above
 * what was requested, append-only history); this service checks the same rules first so people get a
 * readable message. Money is minor units; the portal sends and shows whole shillings.
 */
class ReturnService
{
    public const STATUSES = [
        'submitted' => 'New',
        'under_review' => 'Under review',
        'info_requested' => 'Waiting on member',
        'approved' => 'Approved',
        'rejected' => 'Rejected',
        'closed' => 'Closed',
    ];

    public const KINDS = ['product_return' => 'Product return', 'refund' => 'Refund', 'service_cancellation' => 'Service cancellation'];

    public const OPEN = ['submitted', 'under_review', 'info_requested', 'approved'];

    private const MOVES = [
        'submitted' => ['under_review', 'info_requested', 'approved', 'rejected'],
        'under_review' => ['info_requested', 'approved', 'rejected'],
        'info_requested' => ['under_review', 'approved', 'rejected'],
        'approved' => ['closed'],
    ];

    private const NEEDS_NOTE = ['rejected', 'info_requested'];

    private const ACTIONS = [
        'under_review' => 'Start review',
        'info_requested' => 'Ask member for details',
        'approved' => 'Approve',
        'rejected' => 'Reject',
        'closed' => 'Close',
    ];

    public const PER_PAGE = 25;

    public function __construct(private PartnerAccess $access, private TransactionService $transactions) {}

    public static function available(): bool
    {
        return AppSchema::hasTable('return_requests') && TransactionService::available();
    }

    public function list(User $user, array $filters): array
    {
        $query = $this->scoped($user)
            ->leftJoin('users as m', 'm.id', '=', 'r.member_id')
            ->when($filters['status'] ?? null, fn (Builder $q, $status) => $status === 'open'
                ? $q->whereIn('r.status', self::OPEN)
                : $q->where('r.status', $status))
            ->when($filters['kind'] ?? null, fn (Builder $q, $kind) => $q->where('r.kind', $kind))
            ->when($filters['refund_status'] ?? null, fn (Builder $q, $status) => $q->where('r.refund_status', $status))
            ->when(trim((string) ($filters['q'] ?? '')), function (Builder $q, string $search) {
                $memberId = AppDatabase::idFromRef($search);
                $needle = '%'.mb_strtolower($search).'%';
                $q->where(fn (Builder $w) => $w->whereRaw('LOWER(r.reference) LIKE ?', [$needle])
                    ->orWhereRaw('LOWER(t.reference) LIKE ?', [$needle])
                    ->when($memberId, fn (Builder $w) => $w->orWhere('r.member_id', $memberId)));
            });

        $page = max(1, (int) ($filters['page'] ?? 1));
        $total = (clone $query)->count();
        $rows = $query->orderByDesc('r.created_at')->orderByDesc('r.id')
            ->forPage($page, self::PER_PAGE)
            ->get(['r.*', 't.reference as transaction_reference', 't.type as transaction_type', 't.shop_location_id', 'l.label as location_label', 'm.name as member_name']);

        return [
            'rows' => $rows->map(fn ($r) => $this->row($r))->all(),
            'total' => $total,
            'page' => $page,
            'per_page' => self::PER_PAGE,
        ];
    }

    public function show(User $user, int $id): array
    {
        $r = $this->find($user, $id);
        $location = $r->shop_location_id ? (int) $r->shop_location_id : null;
        $canManage = $this->access->can($user, 'returns.manage', $location);

        $items = DB::table('return_request_items as ri')->join('order_items as oi', 'oi.id', '=', 'ri.order_item_id')
            ->where('ri.return_request_id', $r->id)->orderBy('ri.id')
            ->get(['oi.name', 'oi.unit_price_minor', 'ri.quantity'])
            ->map(fn ($i) => ['name' => $i->name, 'quantity' => (int) $i->quantity, 'unit_price' => intdiv((int) $i->unit_price_minor, 100)])->all();

        $history = DB::table('return_request_events as e')->leftJoin('users as u', 'u.id', '=', 'e.actor_id')
            ->where('e.return_request_id', $r->id)->orderBy('e.id')
            ->get(['e.event', 'e.from_status', 'e.to_status', 'e.note', 'e.created_at', 'u.name as actor_name'])
            ->map(fn ($e) => [
                'event' => $e->event,
                'label' => $this->eventLabel($e),
                'note' => $e->note,
                'actor' => $e->actor_name ? TransactionService::shortName($e->actor_name) : null,
                'at' => TransactionService::iso($e->created_at),
            ])->all();

        $next = $canManage ? array_map(fn ($to) => [
            'status' => $to,
            'label' => self::ACTIONS[$to],
            'needs_note' => in_array($to, self::NEEDS_NOTE, true),
            'primary' => $to === 'approved' || ($to === 'closed'),
        ], $this->moves($r)) : [];

        return $this->row($r) + [
            'evidence' => $r->evidence ? json_decode($r->evidence, true) : [],
            'items' => $items,
            'history' => $history,
            'next' => $next,
            'can' => [
                'manage' => $canManage,
                'record_refund' => $canManage && $r->status === 'approved' && $r->refund_status === 'pending',
            ],
            'transaction' => [
                'id' => (int) $r->partner_transaction_id,
                'reference' => $r->transaction_reference,
                'type' => $r->transaction_type,
                'received' => intdiv($this->transactions->received((int) $r->partner_transaction_id), 100),
            ],
        ];
    }

    public function openCount(User $user): int
    {
        return $this->scoped($user)->whereIn('r.status', ['submitted', 'under_review'])->count();
    }

    /** What a new return for this transaction may include: its order lines and what is still returnable. */
    public function options(User $user, int $transactionId): array
    {
        $t = $this->transactions->transaction($user, $transactionId);
        $this->authorise($user, $t->shop_location_id);

        return [
            'transaction' => ['id' => (int) $t->id, 'reference' => $t->reference, 'type' => $t->type, 'received' => intdiv($this->transactions->received((int) $t->id), 100)],
            'kinds' => $t->type === 'service_booking' ? ['service_cancellation', 'refund'] : ['product_return', 'refund'],
            'items' => $this->returnable((int) $t->id),
            'open' => DB::table('return_requests')->where('open_transaction_id', $t->id)->value('reference'),
        ];
    }

    /** Log a return or refund request the member made (in person, by phone or message). */
    public function create(User $user, array $data): int
    {
        $t = $this->transactions->transaction($user, (int) $data['transaction_id']);
        $this->authorise($user, $t->shop_location_id);
        $kind = $data['kind'];
        $allowed = $t->type === 'service_booking' ? ['service_cancellation', 'refund'] : ['product_return', 'refund'];
        if (! in_array($kind, $allowed, true)) {
            throw ValidationException::withMessages(['kind' => 'Choose a request type that fits this '.($t->type === 'service_booking' ? 'booking.' : 'order.')]);
        }
        if ($open = DB::table('return_requests')->where('open_transaction_id', $t->id)->value('reference')) {
            throw ValidationException::withMessages(['transaction_id' => "{$open} is still open for this transaction. Finish it first."]);
        }

        $requested = (int) $data['amount'] * 100;
        $received = $this->transactions->received((int) $t->id);
        if ($requested > $received) {
            throw ValidationException::withMessages(['amount' => 'The refund cannot be more than was paid (TZS '.number_format(intdiv($received, 100)).').']);
        }
        if ($kind === 'refund' && $requested < 100) {
            throw ValidationException::withMessages(['amount' => 'Enter the amount the member is asking for.']);
        }

        $lines = [];
        if ($kind === 'product_return') {
            $returnable = collect($this->returnable((int) $t->id))->keyBy('id');
            foreach ($data['items'] ?? [] as $line) {
                $item = $returnable->get((int) $line['order_item_id']);
                $quantity = (int) $line['quantity'];
                if ($quantity < 1) {
                    continue;
                }
                if (! $item || $quantity > $item['returnable']) {
                    throw ValidationException::withMessages(['items' => 'Return no more of each item than was bought and not returned already.']);
                }
                $lines[] = ['order_item_id' => $item['id'], 'quantity' => $quantity];
            }
            if ($lines === []) {
                throw ValidationException::withMessages(['items' => 'Choose what the member is returning.']);
            }
        }

        try {
            return DB::transaction(function () use ($user, $t, $kind, $data, $requested, $lines) {
                $id = DB::table('return_requests')->insertGetId([
                    'reference' => $this->reference(), 'shop_id' => $t->shop_id, 'partner_transaction_id' => $t->id, 'member_id' => $t->member_id,
                    'kind' => $kind, 'reason' => mb_substr(trim($data['reason']), 0, 2000), 'evidence' => null, 'requested_minor' => $requested,
                    'status' => 'submitted', 'refund_status' => 'not_due', 'open_transaction_id' => $t->id, 'created_by' => $user->id,
                    'version' => 1, 'created_at' => now(), 'updated_at' => now(),
                ]);
                foreach ($lines as $line) {
                    DB::table('return_request_items')->insert($line + ['return_request_id' => $id, 'created_at' => now(), 'updated_at' => now()]);
                }
                $this->event($id, 'recorded', null, 'submitted', $user, null);
                ActivityLog::record('partner', 'return_recorded', ['transaction' => $t->reference, 'kind' => $kind]);

                return $id;
            });
        } catch (QueryException $e) {
            // Someone opened a request for this transaction a moment ago: the unique open_transaction_id caught it.
            if (DB::table('return_requests')->where('open_transaction_id', $t->id)->exists()) {
                throw ValidationException::withMessages(['transaction_id' => 'A request for this transaction was just opened. Reload to see it.']);
            }
            throw $e;
        }
    }

    public function move(User $user, int $id, string $to, ?string $note, int $version): void
    {
        DB::transaction(function () use ($user, $id, $to, $note, $version) {
            $r = $this->find($user, $id, true);
            $this->authorise($user, $r->shop_location_id);
            if (! in_array($to, $this->moves($r), true)) {
                throw ValidationException::withMessages(['status' => 'This request cannot move to '.mb_strtolower(self::STATUSES[$to] ?? $to).' now.']);
            }
            $note = trim((string) $note) ?: null;
            if (in_array($to, self::NEEDS_NOTE, true) && ! $note) {
                throw ValidationException::withMessages(['note' => $to === 'rejected' ? 'Say why you are rejecting this request.' : 'Say what you need from the member.']);
            }

            $changes = ['status' => $to];
            if (in_array($to, ['approved', 'rejected'], true)) {
                $changes += ['decided_by' => $user->id, 'decided_at' => now(), 'decision_note' => $note];
            }
            if ($to === 'approved') {
                $changes['refund_status'] = (int) $r->requested_minor > 0 ? 'pending' : 'not_due';
            }
            if (in_array($to, ['rejected', 'closed'], true)) {
                $changes['open_transaction_id'] = null;
            }
            $this->update($r, $version, $changes, $user);
            $this->event((int) $r->id, 'status_changed', $r->status, $to, $user, $note);
            ActivityLog::record('partner', 'return_status_changed', ['reference' => $r->reference, 'from' => $r->status, 'to' => $to]);
        });
    }

    public function recordRefund(User $user, int $id, array $data, int $version): void
    {
        DB::transaction(function () use ($user, $id, $data, $version) {
            $r = $this->find($user, $id, true);
            $this->authorise($user, $r->shop_location_id);
            if ($r->status !== 'approved' || $r->refund_status !== 'pending') {
                throw ValidationException::withMessages(['amount' => 'Only an approved request waiting for its refund can have one recorded.']);
            }
            $amount = (int) $data['amount'] * 100;
            if ($amount > (int) $r->requested_minor) {
                throw ValidationException::withMessages(['amount' => 'The refund cannot be more than was approved (TZS '.number_format(intdiv((int) $r->requested_minor, 100)).').']);
            }
            $this->update($r, $version, [
                'refund_status' => 'paid', 'refund_minor' => $amount, 'refund_method' => $data['method'],
                'refund_reference' => trim((string) ($data['reference'] ?? '')) ?: null, 'refunded_at' => now(),
                'refund_recorded_by' => $user->id, 'open_transaction_id' => null,
            ], $user);
            $this->event((int) $r->id, 'refund_recorded', null, null, $user, null, ['amount' => intdiv($amount, 100), 'method' => $data['method']]);

            // The order's payment status follows what has been refunded against what was received.
            $refunded = (int) DB::table('return_requests')->where('partner_transaction_id', $r->partner_transaction_id)->where('refund_status', 'paid')->sum('refund_minor');
            $received = $this->transactions->received((int) $r->partner_transaction_id);
            DB::table('partner_transactions')->where('id', $r->partner_transaction_id)
                ->update(['payment_status' => $refunded >= $received ? 'refunded' : 'partially_refunded', 'updated_at' => now()]);
            DB::table('partner_transaction_events')->insert([
                'partner_transaction_id' => $r->partner_transaction_id, 'event' => 'refund_recorded', 'from_status' => null, 'to_status' => null,
                'actor_id' => $user->id, 'note' => null, 'data' => json_encode(['return' => $r->reference, 'amount' => intdiv($amount, 100)]), 'created_at' => now(),
            ]);
            ActivityLog::record('partner', 'refund_recorded', ['reference' => $r->reference]);
        });
    }

    /* ------------------------------------------------------------------ Helpers ------------------------------------------------------------------ */

    private function scoped(User $user): Builder
    {
        $business = $this->transactions->business($user);
        $locations = $this->access->locations($user);

        return DB::table('return_requests as r')
            ->join('partner_transactions as t', 't.id', '=', 'r.partner_transaction_id')
            ->leftJoin('shop_locations as l', 'l.id', '=', 't.shop_location_id')
            ->where('r.shop_id', $business->id)
            ->when($locations !== null, fn (Builder $q) => $q->whereIn('t.shop_location_id', $locations));
    }

    private function find(User $user, int $id, bool $lock = false): object
    {
        if ($lock && DB::getDriverName() === 'pgsql') {
            DB::table('return_requests')->where('id', $id)->lockForUpdate()->first();
        }

        return $this->scoped($user)->leftJoin('users as m', 'm.id', '=', 'r.member_id')->where('r.id', $id)
            ->first(['r.*', 't.reference as transaction_reference', 't.type as transaction_type', 't.shop_location_id', 'l.label as location_label', 'm.name as member_name'])
            ?? throw new NotFoundHttpException;
    }

    private function authorise(User $user, mixed $locationId): void
    {
        if (! $this->access->can($user, 'returns.manage', $locationId ? (int) $locationId : null)) {
            abort(403, 'You do not have permission to do this.');
        }
    }

    private function moves(object $r): array
    {
        $moves = self::MOVES[$r->status] ?? [];

        // An approved request with a refund still owed stays open until the refund is recorded.
        return $r->status === 'approved' && $r->refund_status === 'pending' ? [] : $moves;
    }

    /** Order lines with how many can still be returned (bought minus already in a request that was not rejected). */
    private function returnable(int $transactionId): array
    {
        $taken = DB::table('return_request_items as ri')->join('return_requests as r', 'r.id', '=', 'ri.return_request_id')
            ->where('r.partner_transaction_id', $transactionId)->where('r.status', '<>', 'rejected')
            ->groupBy('ri.order_item_id')->selectRaw('ri.order_item_id as order_item_id, SUM(ri.quantity) as total')->pluck('total', 'order_item_id');

        return DB::table('order_items')->where('partner_transaction_id', $transactionId)->orderBy('id')->get()
            ->map(fn ($i) => [
                'id' => (int) $i->id,
                'name' => $i->name,
                'quantity' => (int) $i->quantity,
                'unit_price' => intdiv((int) $i->unit_price_minor, 100),
                'returnable' => max(0, (int) $i->quantity - (int) ($taken[$i->id] ?? 0)),
            ])->all();
    }

    private function update(object $r, int $version, array $changes, User $user): void
    {
        $updated = DB::table('return_requests')->where('id', $r->id)->where('version', $version)
            ->update($changes + ['version' => $version + 1, 'updated_at' => now()]);
        if (! $updated) {
            throw ValidationException::withMessages(['version' => 'Someone changed this request while you had it open. Reload it and try again.']);
        }
    }

    private function event(int $id, string $event, ?string $from, ?string $to, User $user, ?string $note, array $data = []): void
    {
        DB::table('return_request_events')->insert(['return_request_id' => $id, 'event' => $event, 'from_status' => $from, 'to_status' => $to,
            'actor_id' => $user->id, 'note' => $note ? mb_substr($note, 0, 2000) : null, 'data' => $data ? json_encode($data) : null, 'created_at' => now()]);
    }

    private function eventLabel(object $e): string
    {
        return match ($e->event) {
            'recorded' => 'Request recorded',
            'refund_recorded' => 'Refund recorded',
            'status_changed' => self::STATUSES[$e->to_status] ?? 'Updated',
            default => Str::headline($e->event),
        };
    }

    private function reference(): string
    {
        do {
            $reference = 'RET-'.Str::upper(Str::random(8));
        } while (DB::table('return_requests')->where('reference', $reference)->exists());

        return $reference;
    }

    private function row(object $r): array
    {
        return [
            'id' => (int) $r->id,
            'reference' => $r->reference,
            'kind' => $r->kind,
            'kind_label' => self::KINDS[$r->kind] ?? $r->kind,
            'status' => $r->status,
            'status_label' => self::STATUSES[$r->status] ?? $r->status,
            'reason' => $r->reason,
            'decision_note' => $r->decision_note,
            'requested' => intdiv((int) $r->requested_minor, 100),
            'refund_status' => $r->refund_status,
            'refund' => $r->refund_minor !== null ? intdiv((int) $r->refund_minor, 100) : null,
            'refund_method' => $r->refund_method,
            'refund_reference' => $r->refund_reference,
            'refunded_at' => TransactionService::iso($r->refunded_at),
            'transaction_reference' => $r->transaction_reference,
            'location' => $r->shop_location_id ? ['id' => (int) $r->shop_location_id, 'label' => $r->location_label] : null,
            'member' => $r->member_id ? ['ref' => AppDatabase::ref($r->member_id), 'name' => TransactionService::shortName($r->member_name)] : null,
            'version' => (int) $r->version,
            'created_at' => TransactionService::iso($r->created_at),
            'decided_at' => TransactionService::iso($r->decided_at),
        ];
    }
}
