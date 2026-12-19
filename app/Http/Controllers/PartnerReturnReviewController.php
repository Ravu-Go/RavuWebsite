<?php

namespace App\Http\Controllers;

use App\Services\PartnerWorkspace\PartnerAccess;
use App\Services\PartnerWorkspace\ReturnService;
use App\Services\PartnerWorkspace\ReviewService;
use App\Services\PartnerWorkspace\TransactionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Returns & Refunds and Reviews in the partner portal, as JSON for the portal's own screens. The services
 * scope every query to the partner's business and branches and check each permission; this controller
 * validates input.
 */
class PartnerReturnReviewController extends Controller
{
    public function __construct(private ReturnService $returns, private ReviewService $reviews, private PartnerAccess $access) {}

    public function returns(Request $request): JsonResponse
    {
        $this->returnsReady($request, true);
        $filters = $request->validate([
            'status' => ['nullable', Rule::in(['open', ...array_keys(ReturnService::STATUSES)])],
            'kind' => ['nullable', Rule::in(array_keys(ReturnService::KINDS))],
            'refund_status' => ['nullable', Rule::in(['not_due', 'pending', 'paid'])],
            'q' => ['nullable', 'string', 'max:60'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        return response()->json($this->returns->list($request->user(), $filters));
    }

    public function showReturn(Request $request, int $return): JsonResponse
    {
        $this->returnsReady($request, true);

        return response()->json($this->returns->show($request->user(), $return));
    }

    public function returnOptions(Request $request, int $transaction): JsonResponse
    {
        $this->returnsReady($request);

        return response()->json($this->returns->options($request->user(), $transaction));
    }

    public function storeReturn(Request $request): JsonResponse
    {
        $this->returnsReady($request);
        $data = $request->validate([
            'transaction_id' => ['required', 'integer'],
            'kind' => ['required', Rule::in(array_keys(ReturnService::KINDS))],
            'reason' => ['required', 'string', 'min:3', 'max:2000'],
            'amount' => ['required', 'integer', 'min:0', 'max:1000000000'],
            'items' => ['nullable', 'array', 'max:50'],
            'items.*.order_item_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'integer', 'min:0', 'max:10000'],
        ], ['reason.required' => 'Say what the member asked for and why.', 'amount.required' => 'Enter the refund asked for, or 0 for none.']);
        $id = $this->returns->create($request->user(), $data);

        return response()->json($this->returns->show($request->user(), $id), 201);
    }

    public function returnStatus(Request $request, int $return): JsonResponse
    {
        $this->returnsReady($request);
        $data = $request->validate([
            'status' => ['required', Rule::in(array_keys(ReturnService::STATUSES))],
            'note' => ['nullable', 'string', 'max:2000'],
            'version' => ['required', 'integer', 'min:1'],
        ]);
        $this->returns->move($request->user(), $return, $data['status'], $data['note'] ?? null, (int) $data['version']);

        return response()->json($this->returns->show($request->user(), $return));
    }

    public function refund(Request $request, int $return): JsonResponse
    {
        $this->returnsReady($request);
        $data = $request->validate([
            'amount' => ['required', 'integer', 'min:1', 'max:1000000000'],
            'method' => ['required', Rule::in(array_keys(TransactionService::PAYMENT_METHODS))],
            'reference' => ['nullable', 'string', 'max:80'],
            'version' => ['required', 'integer', 'min:1'],
        ], ['amount.required' => 'Enter the amount refunded.', 'method.required' => 'Choose how it was refunded.']);
        $this->returns->recordRefund($request->user(), $return, $data, (int) $data['version']);

        return response()->json($this->returns->show($request->user(), $return));
    }

    public function reviews(Request $request): JsonResponse
    {
        $this->reviewsReady($request);
        $filters = $request->validate([
            'rating' => ['nullable', 'integer', 'between:1,5'],
            'response' => ['nullable', Rule::in(['answered', 'unanswered'])],
            'location_id' => ['nullable', 'integer'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        return response()->json($this->reviews->list($request->user(), $filters));
    }

    public function respond(Request $request, int $review): JsonResponse
    {
        $this->reviewsReady($request);
        $data = $request->validate(['response' => ['nullable', 'string', 'max:2000']]);
        $this->reviews->respond($request->user(), $review, $data['response'] ?? null);

        return response()->json(['ok' => true]);
    }

    public function report(Request $request, int $review): JsonResponse
    {
        $this->reviewsReady($request);
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:1000']], ['reason.required' => 'Say what is wrong with this review.', 'reason.min' => 'Say a little more about what is wrong.']);
        $this->reviews->report($request->user(), $review, $data['reason']);

        return response()->json(['ok' => true]);
    }

    private function returnsReady(Request $request, bool $reading = false): void
    {
        abort_unless(ReturnService::available(), 404);
        abort_unless($this->access->business($request->user()) !== null, 404);
        if ($reading) {
            abort_unless($this->access->can($request->user(), 'returns.manage'), 403, 'You do not have permission to see returns.');
        }
    }

    private function reviewsReady(Request $request): void
    {
        abort_unless(ReviewService::available(), 404);
        abort_unless($this->access->business($request->user()) !== null, 404);
    }
}
