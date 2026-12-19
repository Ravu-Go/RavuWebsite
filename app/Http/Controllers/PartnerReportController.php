<?php

namespace App\Http\Controllers;

use App\Services\PartnerWorkspace\PartnerAccess;
use App\Services\PartnerWorkspace\PaymentMethodService;
use App\Services\PartnerWorkspace\ReportService;
use App\Services\PartnerWorkspace\RevenueService;
use App\Services\PartnerWorkspace\TransactionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

/** Reports and Payment Methods in the partner portal, as JSON for the portal's own screens. */
class PartnerReportController extends Controller
{
    public function __construct(private ReportService $reports, private PaymentMethodService $methods, private PartnerAccess $access, private RevenueService $revenue) {}

    public function report(Request $request): JsonResponse
    {
        abort_unless(ReportService::available() && $this->access->business($request->user()) !== null, 404);
        abort_unless($this->access->can($request->user(), 'reports.view'), 403, 'You do not have permission to see reports.');
        $filters = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'location_id' => ['nullable', 'integer'],
        ]);

        return response()->json($this->reports->report($request->user(), $filters));
    }

    /** Revenue & Earnings and the Overview's Business Performance: one summary for the period. */
    public function revenue(Request $request): JsonResponse
    {
        return response()->json($this->revenue->summary($request->user(), $this->revenueFilters($request)));
    }

    /** The counted sales behind Revenue & Earnings, one page at a time. */
    public function revenueTransactions(Request $request): JsonResponse
    {
        return response()->json($this->revenue->list($request->user(), $this->revenueFilters($request) + $request->validate([
            'channel' => ['nullable', Rule::in(array_keys(RevenueService::CHANNELS))],
            'q' => ['nullable', 'string', 'max:60'],
            'page' => ['nullable', 'integer', 'min:1'],
        ])));
    }

    public function revenueStatement(Request $request): Response
    {
        [$name, $csv] = $this->revenue->statement($request->user(), $this->revenueFilters($request));

        return response($csv, 200, ['Content-Type' => 'text/csv; charset=UTF-8', 'Content-Disposition' => 'attachment; filename="'.$name.'"', 'Cache-Control' => 'no-store']);
    }

    private function revenueFilters(Request $request): array
    {
        abort_unless(RevenueService::available() && $this->access->business($request->user()) !== null, 404);
        abort_unless($this->access->can($request->user(), 'reports.view'), 403, 'You do not have permission to see revenue.');

        return $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'location_id' => ['nullable', 'integer'],
            'group' => ['nullable', Rule::in(['day', 'week', 'month'])],
        ]);
    }

    public function methods(Request $request): JsonResponse
    {
        abort_unless(PaymentMethodService::available(), 404);

        return response()->json($this->methods->list($request->user()));
    }

    public function storeMethod(Request $request): JsonResponse
    {
        abort_unless(PaymentMethodService::available(), 404);
        $this->methods->create($request->user(), $request->validate($this->rules(), $this->messages()));

        return response()->json($this->methods->list($request->user()), 201);
    }

    public function updateMethod(Request $request, int $method): JsonResponse
    {
        abort_unless(PaymentMethodService::available(), 404);
        $data = $request->validate($this->rules() + ['version' => ['required', 'integer', 'min:1']], $this->messages());
        $this->methods->update($request->user(), $method, $data);

        return response()->json($this->methods->list($request->user()));
    }

    public function methodStatus(Request $request, int $method): JsonResponse
    {
        abort_unless(PaymentMethodService::available(), 404);
        $data = $request->validate(['active' => ['required', 'boolean'], 'version' => ['required', 'integer', 'min:1']]);
        $this->methods->setActive($request->user(), $method, (bool) $data['active'], (int) $data['version']);

        return response()->json($this->methods->list($request->user()));
    }

    private function rules(): array
    {
        return [
            'method' => ['required', Rule::in(array_keys(TransactionService::PAYMENT_METHODS))],
            'label' => ['required', 'string', 'max:80'],
            'instructions' => ['nullable', 'string', 'max:500'],
            'account_reference' => ['nullable', 'string', 'max:80'],
            'location_id' => ['nullable', 'integer'],
        ];
    }

    private function messages(): array
    {
        return ['label.required' => 'Give this method a name members will recognise, such as "M-Pesa till".'];
    }
}
