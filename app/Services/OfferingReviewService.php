<?php

namespace App\Services;

use App\Models\Offering;
use Illuminate\Http\Request;

/**
 * The Super Admin's review queue for partner products and services ("My Offerings").
 *
 * Each offering is reviewed on its own, separately from the business's registration and from any
 * discount. Only approved offerings may be shown to members.
 */
class OfferingReviewService
{
    public const FILTERS = ['pending', 'approved', 'rejected', 'archived', 'all'];

    private const PER_PAGE = 20;

    public function queue(Request $request): array
    {
        if (! Offering::available()) {
            return ['available' => false];
        }

        $status = in_array($request->query('review'), self::FILTERS, true) ? $request->query('review') : 'pending';
        $search = trim((string) $request->query('q', ''));

        $query = Offering::query()->with('business:id,name,business_category,status')
            ->when($status === 'archived', fn ($q) => $q->where('status', 'archived'))
            ->when(! in_array($status, ['archived', 'all'], true), fn ($q) => $q->active()->where('review_status', $status))
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(fn ($q) => $q->whereRaw('lower(name) like ?', [$like])
                    ->orWhereRaw('lower(category) like ?', [$like])
                    ->orWhereHas('business', fn ($b) => $b->whereRaw('lower(name) like ?', [$like])));
            })
            // Oldest waiting first, so nothing sits at the bottom of the queue; decided ones newest first.
            ->when($status === 'pending', fn ($q) => $q->orderBy('updated_at')->orderBy('id'), fn ($q) => $q->latest('updated_at')->latest('id'));

        $page = $query->paginate(self::PER_PAGE)->withQueryString();
        $counts = Offering::query()->active()->selectRaw('review_status, count(*) as total')->groupBy('review_status')->pluck('total', 'review_status');

        return [
            'available' => true,
            'filter' => $status,
            'search' => $search,
            'counts' => [
                'pending' => (int) ($counts['pending'] ?? 0),
                'approved' => (int) ($counts['approved'] ?? 0),
                'rejected' => (int) ($counts['rejected'] ?? 0),
            ],
            'items' => collect($page->items())->map(fn (Offering $o) => $this->present($o))->all(),
            'page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'total' => $page->total(),
        ];
    }

    private function present(Offering $offering): array
    {
        return [
            ...$offering->summary(),
            'image_url' => $offering->image_path
                ? route('super-admin.offerings.image', ['offering' => $offering->id, 'v' => substr((string) $offering->image_sha256, 0, 12)])
                : null,
            'pricing_label' => Offering::PRICING_MODELS[$offering->pricing_model] ?? null,
            'reviewed_at' => $offering->reviewed_at?->toIso8601String(),
            'business' => $offering->business ? [
                'id' => $offering->business->id,
                'name' => $offering->business->name,
                'category' => $offering->business->business_category,
                'status' => $offering->business->status,
            ] : null,
        ];
    }
}
