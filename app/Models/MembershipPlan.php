<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * A RAVU membership plan, read from the RAVU app's membership_plans table.
 *
 * Read-only on the website: plans and prices are changed in the RAVU Admin console,
 * where each change goes through the app's approval (membership_plan_drafts). Every
 * app plan is a yearly plan; "active" plans are open for sign-up, others are retired.
 */
class MembershipPlan extends Model
{
    protected $table = 'membership_plans';

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['benefits' => 'array', 'active' => 'boolean', 'annual_amount' => 'integer', 'grace_days' => 'integer'];
    }

    public function scopeOrdered(Builder $query): Builder
    {
        return $query->orderBy('annual_amount')->orderBy('id');
    }

    public function getSlugAttribute(): string
    {
        return (string) $this->getAttributeFromArray('code');
    }

    public function getPriceAttribute(): int
    {
        return (int) $this->getAttributeFromArray('annual_amount');
    }

    public function getIntervalAttribute(): string
    {
        return 'year';
    }

    public function getStatusAttribute(): string
    {
        return $this->active ? 'active' : 'retired';
    }

    /** Benefits as plain lines, whether the app stored strings or {en, sw} pairs. */
    public function benefitLines(): array
    {
        return collect($this->benefits ?? [])
            ->map(fn ($benefit) => is_array($benefit) ? ($benefit['en'] ?? $benefit['title'] ?? reset($benefit)) : $benefit)
            ->filter(fn ($line) => is_string($line) && $line !== '')
            ->values()->all();
    }

    public function monthlyPrice(): float
    {
        return $this->price / 12;
    }

    public function save(array $options = []): bool
    {
        throw new \LogicException('Membership plans are changed in the RAVU Admin console, not on the website.');
    }
}
