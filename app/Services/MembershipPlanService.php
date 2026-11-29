<?php

namespace App\Services;

use App\Models\MembershipPlan;

/**
 * The membership plan catalogue, read from the RAVU app's membership_plans: the Super Admin
 * view and the public feed (/api/mobile/plans). Plans and prices are edited in the RAVU
 * Admin console, where changes go through the app's approval.
 */
class MembershipPlanService
{
    public function admin(): array
    {
        $plans = MembershipPlan::query()->ordered()->get();

        return [
            'plans' => $plans->map(fn (MembershipPlan $plan) => [
                'id' => $plan->id,
                'slug' => $plan->slug,
                'name' => $plan->name,
                'tagline' => null,
                'description' => null,
                'interval' => $plan->interval,
                'price' => $plan->price,
                'currency' => $plan->currency,
                'trial_days' => 0,
                'member_limit' => null,
                'status' => $plan->status,
                'is_featured' => false,
                'is_sample' => false,
                'sort_order' => $plan->id,
                'grace_days' => $plan->grace_days,
                'benefits' => $plan->benefitLines(),
                'monthly_price' => (int) round($plan->monthlyPrice()),
                'updated_at' => $plan->updated_at?->toIso8601String(),
                'pending_change' => null,
                'price_history' => [],
            ])->all(),
            'has_samples' => false,
            'read_only' => true,
            'endpoint' => url('/api/mobile/plans'),
        ];
    }

    /**
     * What the app (and the app's backend) reads. Active plans are open for sign-up;
     * retired plans are listed so existing members can still see what they're on.
     */
    public function publicPayload(): array
    {
        return [
            'currency' => 'TZS',
            'generated_at' => now()->toIso8601String(),
            'plans' => MembershipPlan::query()->ordered()->get()->map(fn (MembershipPlan $plan) => [
                'id' => $plan->slug,
                'name' => $plan->name,
                'tagline' => null,
                'description' => null,
                'benefits' => $plan->benefitLines(),
                'price' => $plan->price,
                'currency' => $plan->currency,
                'interval' => $plan->interval,
                'trial_days' => 0,
                'member_limit' => null,
                'featured' => false,
                'status' => $plan->status,
                'available_for_signup' => $plan->status === 'active',
                'sort_order' => $plan->id,
                'existing_members_change' => null,
            ])->values()->all(),
        ];
    }

    public function revenuePlans(): array
    {
        return MembershipPlan::query()->ordered()->get()
            ->map(fn (MembershipPlan $plan) => ['id' => $plan->slug, 'name' => $plan->name, 'price' => $plan->price, 'interval' => $plan->interval])
            ->all();
    }
}
