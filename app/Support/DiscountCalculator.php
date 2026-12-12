<?php

namespace App\Support;

/**
 * Works out what a RAVU member pays for one offering under a discount, on the server, so the portal and the
 * member directory never show a price the business did not agree to.
 *
 * A discount is a whole percentage or a fixed TZS amount, optionally capped (max_discount_tzs) and only for
 * purchases of at least min_purchase_tzs. A price is only worked out for an offering with a fixed price:
 * "from", range, quotation and free services have no final price to show.
 */
final class DiscountCalculator
{
    /**
     * @param  array{discount_type?: string|null, discount_percent?: int|null, discount_amount_tzs?: int|null, min_purchase_tzs?: int|null, max_discount_tzs?: int|null}  $discount
     * @return array{original: int, saved: int, member_price: int}|null null when there is no price to work from or the price is below the minimum purchase
     */
    public static function apply(?int $price, array $discount): ?array
    {
        if ($price === null || $price < 1) {
            return null;
        }
        $minimum = $discount['min_purchase_tzs'] ?? null;
        if ($minimum !== null && $price < $minimum) {
            return null;
        }
        $saved = ($discount['discount_type'] ?? 'percent') === 'amount'
            ? (int) ($discount['discount_amount_tzs'] ?? 0)
            : intdiv($price * (int) ($discount['discount_percent'] ?? 0), 100);
        if (($cap = $discount['max_discount_tzs'] ?? null) !== null) {
            $saved = min($saved, (int) $cap);
        }
        $saved = max(0, min($saved, $price));

        return ['original' => $price, 'saved' => $saved, 'member_price' => $price - $saved];
    }

    /** "15% off", "TZS 5,000 off", with the cap when there is one. */
    public static function label(array $discount): string
    {
        $label = ($discount['discount_type'] ?? 'percent') === 'amount'
            ? 'TZS '.number_format((int) ($discount['discount_amount_tzs'] ?? 0)).' off'
            : (int) ($discount['discount_percent'] ?? 0).'% off';
        if (! empty($discount['max_discount_tzs'])) {
            $label .= ' (up to TZS '.number_format((int) $discount['max_discount_tzs']).')';
        }

        return $label;
    }
}
