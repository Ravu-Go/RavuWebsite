<?php

namespace App\Http\Controllers;

use App\Services\PartnerWorkspace\CustomerService;
use App\Services\PartnerWorkspace\PartnerAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Customers in the partner portal, as JSON for the portal's own screen. */
class PartnerCustomerController extends Controller
{
    public function __construct(private CustomerService $customers, private PartnerAccess $access) {}

    public function index(Request $request): JsonResponse
    {
        $this->ready($request);
        $filters = $request->validate([
            'segment' => ['nullable', Rule::in(CustomerService::SEGMENTS)],
            'sort' => ['nullable', Rule::in(['recent', 'spent', 'visits'])],
            'q' => ['nullable', 'string', 'max:60'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        return response()->json($this->customers->list($request->user(), $filters) + ['summary' => $this->customers->summary($request->user())]);
    }

    public function show(Request $request, string $customer): JsonResponse
    {
        $this->ready($request);

        return response()->json($this->customers->show($request->user(), $customer));
    }

    private function ready(Request $request): void
    {
        abort_unless(CustomerService::available(), 404);
        abort_unless($this->access->business($request->user()) !== null, 404);
        abort_unless($this->access->can($request->user(), 'customers.view'), 403, 'You do not have permission to see customers.');
    }
}
