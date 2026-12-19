<?php

namespace App\Http\Controllers;

use App\Services\PartnerWorkspace\PartnerAccess;
use App\Services\PartnerWorkspace\TeamService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Team Members & Permissions in the partner portal, as JSON for the portal's own screen. */
class PartnerTeamController extends Controller
{
    public function __construct(private TeamService $team, private PartnerAccess $access) {}

    public function index(Request $request): JsonResponse
    {
        $this->ready();

        return response()->json($this->team->list($request->user()));
    }

    public function store(Request $request): JsonResponse
    {
        $this->ready();
        $data = $request->validate($this->rules() + ['account' => ['required', 'string', 'max:190']], [
            'account.required' => 'Enter their email or Member ID.',
        ]);
        $this->team->add($request->user(), $data);

        return response()->json($this->team->list($request->user()), 201);
    }

    public function update(Request $request, int $member): JsonResponse
    {
        $this->ready();
        $data = $request->validate($this->rules() + ['version' => ['required', 'integer', 'min:1']]);
        $this->team->update($request->user(), $member, $data);

        return response()->json($this->team->list($request->user()));
    }

    public function status(Request $request, int $member): JsonResponse
    {
        $this->ready();
        $data = $request->validate(['status' => ['required', Rule::in(array_keys(TeamService::STATUSES))], 'version' => ['required', 'integer', 'min:1']]);
        $this->team->setStatus($request->user(), $member, $data['status'], (int) $data['version']);

        return response()->json($this->team->list($request->user()));
    }

    private function rules(): array
    {
        return [
            'role' => ['required', Rule::in(array_keys(TeamService::ROLES))],
            'permissions' => ['required', 'array', 'max:40'],
            'permissions.*' => ['string', Rule::in(array_keys(PartnerAccess::PERMISSIONS))],
            'location_ids' => ['nullable', 'array', 'max:200'],
            'location_ids.*' => ['integer'],
        ];
    }

    private function ready(): void
    {
        abort_unless(TeamService::available(), 404);
    }
}
