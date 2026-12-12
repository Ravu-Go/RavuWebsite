<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Discount codes for partner offers: a short business prefix, "D" for discount, then the whole percentage.
 * "Juma Garage" at 10% is JUMAD10; RAVU at 10% would be RAVUD10. When a code is taken, a number goes
 * before the D (JUMA2D10, JUMA3D10, ...), so the percentage always stays at the end.
 *
 * The RAVU API uses the same rule (App\Modules\Marketplace\Services\DiscountCode). partner_offers and
 * offer_requests each keep codes unique, so a race between the two ends in a refused write, never a shared code.
 */
final class DiscountCode
{
    private const PREFIX_LENGTH = 6;

    /** The prefix from a business name: its first word, or its first words joined when that word is short. */
    public static function prefix(string $businessName): string
    {
        $words = array_values(array_filter(preg_split('/[^A-Z0-9]+/', strtoupper(Str::ascii($businessName))) ?: []));
        $prefix = '';
        foreach ($words as $word) {
            $prefix .= $word;
            if (strlen($prefix) >= 3) {
                break;
            }
        }

        return substr($prefix !== '' ? $prefix : 'RAVU', 0, self::PREFIX_LENGTH);
    }

    public static function base(string $businessName, int $percent): string
    {
        return self::prefix($businessName).'D'.$percent;
    }

    /** The first free code for this business and percentage. */
    public static function generate(string $businessName, int $percent): string
    {
        return self::firstFree(self::prefix($businessName), 'D'.$percent);
    }

    /**
     * The first free code for a discount of either kind: a percentage ends in D and the percentage (JUMAD10),
     * a fixed amount in T and the amount in TZS (JUMAT5000 for TZS 5,000 off).
     */
    public static function generateFor(string $businessName, string $type, int $value): string
    {
        return $type === 'amount' ? self::firstFree(self::prefix($businessName), 'T'.$value) : self::generate($businessName, $value);
    }

    private static function firstFree(string $prefix, string $suffix): string
    {
        for ($n = 1; $n < 1000; $n++) {
            $code = $prefix.($n === 1 ? '' : (string) $n).$suffix;
            if (! self::taken($code)) {
                return $code;
            }
        }

        return $prefix.strtoupper(Str::random(6)).$suffix;
    }

    /** Issued on an offer, or held by any offer request (requests keep their code even when withdrawn or declined). */
    public static function taken(string $code): bool
    {
        return DB::table('partner_offers')->where('discount_code', $code)->exists()
            || DB::table('offer_requests')->where('discount_code', $code)->exists();
    }
}
