<?php

namespace App\Http\Controllers;

use App\Services\PartnerWorkspace\PartnerAccess;
use App\Services\PartnerWorkspace\TransactionService;
use App\Services\PartnerWorkspace\TransactionWorkflow;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Orders & Transactions in the partner portal, as JSON for the portal's own screens. The service scopes
 * every query to the partner's business and branches and checks each permission; this controller only
 * validates input.
 */
class PartnerTransactionController extends Controller
{
    public function __construct(private TransactionService $transactions, private PartnerAccess $access) {}

    public function index(Request $request): JsonResponse
    {
        $this->ready($request, 'orders.view');
        $filters = $request->validate([
            'type' => ['nullable', Rule::in(['product_order', 'service_booking', 'benefit_redemption'])],
            'status' => ['nullable', 'string', 'max:30'],
            'location_id' => ['nullable', 'integer'],
            'payment_status' => ['nullable', Rule::in(['unpaid', 'partially_paid', 'paid', 'refunded', 'partially_refunded'])],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'source' => ['nullable', Rule::in(['partner', 'member_app'])],
            'q' => ['nullable', 'string', 'max:60'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        return response()->json(($filters['type'] ?? null) === 'benefit_redemption'
            ? $this->transactions->redemptions($request->user(), $filters)
            : $this->transactions->list($request->user(), $filters));
    }

    public function show(Request $request, int $transaction): JsonResponse
    {
        $this->ready($request, 'orders.view');

        return response()->json($this->transactions->show($request->user(), $transaction));
    }

    public function storeOrder(Request $request): JsonResponse
    {
        $this->ready($request);
        $data = $request->validate([
            'idempotency_key' => ['required', 'string', 'max:64'],
            'member_code' => ['nullable', 'string', 'max:60'],
            'location_id' => ['nullable', 'integer'],
            'fulfilment' => ['required', Rule::in(['collection', 'delivery'])],
            'delivery_address' => ['required_if:fulfilment,delivery', 'nullable', 'string', 'max:500'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.offering_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:10000'],
        ], ['items.required' => 'Add at least one product.', 'delivery_address.required_if' => 'Add the delivery address.']);
        $id = $this->transactions->createOrder($request->user(), $data);

        return response()->json($this->transactions->show($request->user(), $id), 201);
    }

    public function storeBooking(Request $request): JsonResponse
    {
        $this->ready($request);
        $data = $request->validate([
            'idempotency_key' => ['required', 'string', 'max:64'],
            'member_code' => ['nullable', 'string', 'max:60'],
            'location_id' => ['nullable', 'integer'],
            'offering_id' => ['required', 'integer'],
            'preferred_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ], ['offering_id.required' => 'Choose the service.']);
        $id = $this->transactions->createBooking($request->user(), $data);

        return response()->json($this->transactions->show($request->user(), $id), 201);
    }

    public function status(Request $request, int $transaction): JsonResponse
    {
        $this->ready($request);
        $all = array_keys(TransactionWorkflow::ORDER_STATUSES + TransactionWorkflow::BOOKING_STATUSES);
        $data = $request->validate([
            'status' => ['required', Rule::in($all)],
            'reason' => ['nullable', 'string', 'max:1000'],
            'version' => ['required', 'integer', 'min:1'],
            'delivery_code' => ['nullable', 'string', 'max:10'],
        ]);
        $this->transactions->move($request->user(), $transaction, $data['status'], $data['reason'] ?? null, (int) $data['version'], $data['delivery_code'] ?? null);

        return response()->json($this->transactions->show($request->user(), $transaction));
    }

    public function deliveryCode(Request $request, int $transaction): JsonResponse
    {
        $this->ready($request);
        $data = $request->validate(['version' => ['required', 'integer', 'min:1']]);
        $this->transactions->resendDeliveryCode($request->user(), $transaction, (int) $data['version']);

        return response()->json($this->transactions->show($request->user(), $transaction));
    }

    public function requestDriver(Request $request, int $transaction): JsonResponse
    {
        $this->ready($request);
        $data = $request->validate(['version' => ['required', 'integer', 'min:1']]);
        $this->transactions->requestDriver($request->user(), $transaction, (int) $data['version']);

        return response()->json($this->transactions->show($request->user(), $transaction));
    }

    public function cancelDriver(Request $request, int $transaction): JsonResponse
    {
        $this->ready($request);
        $data = $request->validate(['version' => ['required', 'integer', 'min:1']]);
        $this->transactions->cancelDriver($request->user(), $transaction, (int) $data['version']);

        return response()->json($this->transactions->show($request->user(), $transaction));
    }

    public function renewDriverCode(Request $request, int $transaction): JsonResponse
    {
        $this->ready($request);
        $this->transactions->renewDriverCode($request->user(), $transaction);

        return response()->json($this->transactions->show($request->user(), $transaction));
    }

    public function driverCash(Request $request, int $transaction): JsonResponse
    {
        $this->ready($request);
        $data = $request->validate(['answer' => ['required', Rule::in(['received', 'not_received', 'fee_paid'])]]);
        $this->transactions->driverCash($request->user(), $transaction, $data['answer']);

        return response()->json($this->transactions->show($request->user(), $transaction));
    }

    public function schedule(Request $request, int $transaction): JsonResponse
    {
        $this->ready($request);
        $data = $request->validate(['scheduled_at' => ['required', 'date'], 'version' => ['required', 'integer', 'min:1']], ['scheduled_at.required' => 'Choose the date and time.']);
        $this->transactions->schedule($request->user(), $transaction, $data['scheduled_at'], (int) $data['version']);

        return response()->json($this->transactions->show($request->user(), $transaction));
    }

    public function quotation(Request $request, int $transaction): JsonResponse
    {
        $this->ready($request);
        $data = $request->validate([
            'amount' => ['required', 'integer', 'min:1', 'max:1000000000'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'version' => ['required', 'integer', 'min:1'],
        ], ['amount.required' => 'Enter the quoted amount.']);
        $this->transactions->submitQuotation($request->user(), $transaction, (int) $data['amount'], $data['notes'] ?? null, (int) $data['version']);

        return response()->json($this->transactions->show($request->user(), $transaction));
    }

    public function quotationDecision(Request $request, int $transaction): JsonResponse
    {
        $this->ready($request);
        $data = $request->validate(['decision' => ['required', Rule::in(['approved', 'declined'])], 'version' => ['required', 'integer', 'min:1']]);
        $this->transactions->decideQuotation($request->user(), $transaction, $data['decision'], (int) $data['version']);

        return response()->json($this->transactions->show($request->user(), $transaction));
    }

    public function payment(Request $request, int $transaction): JsonResponse
    {
        $this->ready($request);
        $data = $request->validate([
            'method' => ['required', Rule::in(array_keys(TransactionService::PAYMENT_METHODS))],
            'amount' => ['required', 'integer', 'min:1', 'max:1000000000'],
            'reference' => ['nullable', 'string', 'max:80'],
            'received_at' => ['nullable', 'date', 'before_or_equal:now'],
        ], ['amount.required' => 'Enter the amount received.']);
        $this->transactions->recordPayment($request->user(), $transaction, $data);

        return response()->json($this->transactions->show($request->user(), $transaction));
    }

    public function voidPayment(Request $request, int $transaction, int $payment): JsonResponse
    {
        $this->ready($request);
        $data = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:500']], ['reason.required' => 'Say why this payment is void.']);
        $this->transactions->voidPayment($request->user(), $transaction, $payment, $data['reason']);

        return response()->json($this->transactions->show($request->user(), $transaction));
    }

    /** The tables exist and the user works in a business (and, for reads, may see transactions). */
    private function ready(Request $request, ?string $permission = null): void
    {
        abort_unless(TransactionService::available(), 404);
        abort_unless($this->access->business($request->user()) !== null, 404);
        if ($permission) {
            abort_unless($this->access->can($request->user(), $permission), 403, 'You do not have permission to see transactions.');
        }
    }
}
