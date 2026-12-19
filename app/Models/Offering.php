<?php

namespace App\Models;

use App\Support\AppSchema;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A product or service a partner business offers ("My Offerings" in the partner portal).
 *
 * The RAVU API owns this table (shop_offerings, migration 2026_12_16_000001). Each offering is its own
 * record with its own review status: RAVU staff approve or reject it, separately from the business's
 * registration and from any discount. Offerings are archived, never deleted. Prices are whole TZS and
 * optional; a service's pricing model says how to read the price.
 */
class Offering extends Model
{
    protected $table = 'shop_offerings';

    public const KINDS = ['product' => 'Product', 'service' => 'Service'];

    /** How a service is priced. Products always use "fixed" (with or without a price). */
    public const PRICING_MODELS = [
        'fixed' => 'Fixed price',
        'starting_from' => 'Starting from',
        'range' => 'Price range',
        'quote' => 'Request quotation',
        'free' => 'Free service',
    ];

    public const AVAILABILITY = ['available' => 'Available', 'limited' => 'Limited availability', 'unavailable' => 'Currently unavailable'];

    public const REVIEW_STATUSES = ['pending' => 'Pending review', 'approved' => 'Approved', 'rejected' => 'Not approved'];

    /** Changing any of these sends an approved offering back to RAVU for review. */
    public const REVIEWED_FIELDS = ['kind', 'name', 'category', 'description', 'pricing_model', 'price_tzs', 'price_max_tzs', 'image_sha256'];

    protected $guarded = ['id', 'shop_id', 'review_status', 'reviewed_by', 'reviewed_at', 'review_reason'];

    protected $attributes = ['status' => 'active', 'review_status' => 'pending', 'availability' => 'available', 'pricing_model' => 'fixed', 'version' => 1];

    protected function casts(): array
    {
        return [
            'price_tzs' => 'integer', 'price_max_tzs' => 'integer', 'image_size' => 'integer', 'version' => 'integer',
            'reviewed_at' => 'datetime',
        ];
    }

    /** Whether the RAVU app's database has the offerings table yet; until then the portal says so instead of failing. */
    public static function available(): bool
    {
        return AppSchema::hasTable('shop_offerings');
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(PartnerBusiness::class, 'shop_id');
    }

    public function scopeActive(Builder $query): void
    {
        $query->where('status', 'active');
    }

    /** A price members can rely on: a fixed product or service price. */
    public function knownPrice(): ?int
    {
        return $this->pricing_model === 'fixed' ? $this->price_tzs : null;
    }

    /** The price as a partner or member reads it, e.g. "From TZS 20,000" or "Request quotation". */
    public function priceLabel(): ?string
    {
        $tzs = fn (?int $amount) => 'TZS '.number_format((int) $amount);

        return match ($this->pricing_model) {
            'fixed' => $this->price_tzs ? $tzs($this->price_tzs) : null,
            'starting_from' => 'From '.$tzs($this->price_tzs),
            'range' => $tzs($this->price_tzs).' – '.$tzs($this->price_max_tzs),
            'quote' => 'Request quotation',
            'free' => 'Free',
            default => null,
        };
    }

    /** The portal's view of the offering. */
    public function summary(): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'name' => $this->name,
            'category' => $this->category,
            'description' => $this->description,
            'pricing_model' => $this->pricing_model,
            'price_tzs' => $this->price_tzs,
            'price_max_tzs' => $this->price_max_tzs,
            'price_label' => $this->priceLabel(),
            'availability' => $this->availability,
            'status' => $this->status,
            'review_status' => $this->review_status,
            'review_reason' => $this->review_reason,
            'image_url' => $this->image_path ? route('partner.offerings.image', ['offering' => $this->id, 'v' => substr((string) $this->image_sha256, 0, 12)]) : null,
            'version' => $this->version,
            'reviewed_at' => $this->reviewed_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
