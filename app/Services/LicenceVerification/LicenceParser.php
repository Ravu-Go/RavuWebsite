<?php

namespace App\Services\LicenceVerification;

use Carbon\CarbonImmutable;

/**
 * Checks OCR text against the two Tanzanian business licence layouts and reads its fields.
 *
 * The layouts ("reference samples") are the printed labels each form always carries:
 *  - digital: the current computer-printed BUSINESS LICENSE (B.L. NO, Tax Identification No,
 *    Date of Issue, Expiring Date, ...);
 *  - paper: the older printed "LESENI YA BIASHARA" form (TFN 226), filled in by hand.
 * A page is compliant with a layout when it carries enough of that layout's labels, including
 * every label a field is read from. OCR misreads a word now and then, so not every label is
 * needed, but a different document (a TIN certificate, a receipt) never gets there.
 */
class LicenceParser
{
    /** label => required. Labels are matched on letters and digits only, so punctuation misreads don't matter. */
    public const LAYOUTS = [
        'digital' => [
            'UNITED REPUBLIC OF TANZANIA' => false,
            'BUSINESS LICENSE' => true,
            'BL NO' => true,
            'BUSINESS LICENSING ACT' => false,
            'ISSUING OFFICE' => false,
            'TAX IDENTIFICATION NO' => true,
            'LICENSE ISSUED TO' => false,
            'DATE OF ISSUE' => false,
            'EXPIRING DATE' => true,
            'PRINCIPAL BRANCH' => false,
            'BUSINESS LOCATION' => false,
        ],
        // Printed words that survive the pink pattern and the handwriting over it. Labels match
        // at the start of words, so "NAMBARI YA USHUR" also takes OCR's "USHURA".
        'paper' => [
            'TFN 226' => false,
            'JAMHURI YA MUUNGANO' => false,
            'LESENI YA BIASHARA' => true,
            'LESENI ZA BIASHARA' => false,
            'MAREKEBISHO YA MWAKA' => false,
            'FUTA ISI' => false,
            'OFISI ILIYOTOLEWA' => false,
            'NAMBARI YA USHUR' => false,
            'LESENI IMETOLEWA' => false,
            'KUENDESHA BIASHARA' => false,
            'KATIKA WILAYA' => false,
            'NI YA SHINA' => false,
            'NAMBARI YA STAKABADHI' => false,
            'MUDA WA LESENI' => true,
            'YA TAREHE' => false,
        ],
    ];

    /** Share of a layout's labels a page must carry. */
    private const MIN_SHARE = 0.7;

    public function parse(string $text): ParsedLicence
    {
        $plain = self::plain($text);
        [$layout, $score, $missing] = $this->layout($plain);
        $upper = mb_strtoupper($text);

        return match ($layout) {
            'digital' => $this->digital($upper, $score, $missing),
            'paper' => $this->paper($upper, $score, $missing),
            default => new ParsedLicence(null, $score, $missing, null, null, null, null),
        };
    }

    /** How well the text matches its best layout: [layout or null, labels found, labels missing]. */
    private function layout(string $plain): array
    {
        $best = [null, 0, []];
        $bestShare = -1;
        foreach (self::LAYOUTS as $name => $labels) {
            $found = 0;
            $missing = [];
            $requiredMissing = false;
            foreach ($labels as $label => $required) {
                if (str_contains($plain, ' '.$label)) {
                    $found++;
                } else {
                    $missing[] = $label;
                    $requiredMissing = $requiredMissing || $required;
                }
            }
            $share = $found / count($labels);
            if ($share > $bestShare) {
                $bestShare = $share;
                $best = [$share >= self::MIN_SHARE && ! $requiredMissing ? $name : null, $found, $missing];
            }
        }

        return $best;
    }

    private function digital(string $upper, int $score, array $missing): ParsedLicence
    {
        $number = null;
        if (preg_match('/B\s*\.?\s*L\s*\.?\s*N\s*[O0]\s*[.:;,]?\s*(B\s*[L1I]\s*[0-9OIL\s]{4,20}(?:\s*-\s*[0-9OIL\s]{4,16})?)/u', $upper, $m)) {
            $number = 'BL'.self::digits(substr(preg_replace('/\s+/', '', $m[1]), 2), keepDash: true);
        }

        $tin = $this->tinAfter($upper, 'TAX\s+IDENTIFICATION\s+N[O0]\.?') ?? $this->onlyTin($upper);

        $issue = $this->dateAfter($upper, 'DATE\s+OF\s+ISSUE');
        $expiry = $this->dateAfter($upper, 'EXPIRING\s+DATE');
        if (! $issue || ! $expiry) {
            // Two columns can come out of OCR apart from their labels: the page carries exactly
            // two dates, issue first.
            $dates = $this->allDates($upper);
            if (count($dates) === 2) {
                [$issue, $expiry] = $dates[0] <= $dates[1] ? $dates : array_reverse($dates);
            }
        }

        return new ParsedLicence('digital', $score, $missing, $number, $tin, $issue, $expiry,
            expiryDateUnreadable: $expiry === null && preg_match('/EXPIRING\s+DATE\s*[:.]?\s*\S/u', $upper) === 1);
    }

    private function paper(string $upper, int $score, array $missing): ParsedLicence
    {
        // The printed serial under the title: "B 1917189".
        $number = null;
        if (preg_match('/LESENI\s+YA\s+BIASHARA[\s\S]{0,80}?\bB\s*([0-9OIL]{6,8})\b/u', $upper, $m)) {
            $number = 'B'.self::digits($m[1]);
        }

        // These are handwritten on the paper form: often unreadable, then a person reads them.
        $tin = $this->tinAfter($upper, 'NAMBARI\s+[YV]A\s+USHUR[UA]?(?:\s+WA\s+MAPATO)?');
        $expiry = $this->dateAfter($upper, 'UTAISHIA(?:\s+30\s+JUNI,?\s+20)?');
        $issue = null;
        if (preg_match_all('/TAREHE[\s.:_…]*('.self::DATE.')/u', $upper, $all) && $all[1]) {
            $issue = self::date(end($all[1]));
        }

        return new ParsedLicence('paper', $score, $missing, $number, $tin, $issue, $expiry);
    }

    private const DATE = '\d{4}\s*-\s*\d{1,2}\s*-\s*\d{1,2}|\d{1,2}\s*[\/.\-|]\s*\d{1,2}\s*[\/.\-|]\s*\d{2,4}';

    private function dateAfter(string $upper, string $label): ?CarbonImmutable
    {
        return preg_match('/'.$label.'[\s.:;_…]*('.self::DATE.')/u', $upper, $m) ? self::date($m[1]) : null;
    }

    /** @return list<CarbonImmutable> */
    private function allDates(string $upper): array
    {
        preg_match_all('/(?<!\d)('.self::DATE.')(?!\d)/u', $upper, $m);

        return array_values(array_filter(array_map(self::date(...), $m[1])));
    }

    private function tinAfter(string $upper, string $label): ?string
    {
        if (! preg_match('/'.$label.'[\s.:;_…]*([0-9OIL]{3}\s*[-–.]?\s*[0-9OIL]{3}\s*[-–.]?\s*[0-9OIL]{3})(?![0-9])/u', $upper, $m)) {
            return null;
        }

        return self::normaliseTin($m[1]);
    }

    /** The page's only "123-456-789" when its label was lost. */
    private function onlyTin(string $upper): ?string
    {
        preg_match_all('/(?<![\d-])(\d{3}-\d{3}-\d{3})(?![\d-])/u', $upper, $m);
        $tins = array_unique($m[1]);

        return count($tins) === 1 ? self::normaliseTin($tins[0]) : null;
    }

    /** A TIN as 9 digits ("145-098-947", "145 098 947" → "145098947"), or null. */
    public static function normaliseTin(?string $tin): ?string
    {
        $digits = self::digits((string) $tin);

        return strlen($digits) === 9 ? $digits : null;
    }

    /** A licence number as written: upper case, letters, digits and dashes ("b 1917189" → "B1917189"). */
    public static function cleanNumber(?string $number): string
    {
        return preg_replace('/[^A-Z0-9-]/', '', mb_strtoupper((string) $number));
    }

    /** A licence number for comparing: letters and digits, upper case. */
    public static function normaliseNumber(?string $number): string
    {
        return preg_replace('/[^A-Z0-9]/', '', mb_strtoupper((string) $number));
    }

    /** "2027-06-18", "17/03/2016", "17|03|2016", "17/3/16" → a date; impossible dates → null. */
    public static function date(string $raw): ?CarbonImmutable
    {
        $parts = preg_split('/\s*[\/.\-|]\s*/', trim(str_replace(' ', '', $raw)));
        if (count($parts) !== 3) {
            return null;
        }
        [$a, $b, $c] = array_map('intval', $parts);
        [$year, $month, $day] = strlen($parts[0]) === 4 ? [$a, $b, $c] : [$c < 100 ? 2000 + $c : $c, $b, $a];

        return checkdate($month, $day, $year) && $year >= 1990 && $year <= 2100
            ? CarbonImmutable::create($year, $month, $day, 0, 0, 0, config('partner.licence_verification.timezone'))
            : null;
    }

    /** Text as " WORD WORD ... ": upper case, letters and digits only, single spaces. */
    private static function plain(string $text): string
    {
        $text = mb_strtoupper($text);
        // "B.L. NO" → "BL NO": dots inside abbreviations join their letters.
        $text = preg_replace('/\b([A-Z])\s*\.\s*(?=[A-Z]\b)/u', '$1', $text);

        // Labels have no digits: a 0 or 1 in a label is OCR's O or I.
        $text = strtr($text, ['0' => 'O', '1' => 'I']);
        $plain = ' '.trim(preg_replace('/[^A-Z0-9]+/u', ' ', $text)).' ';

        // OCR often reads the Swahili "ya" as "va".
        return str_replace(' VA ', ' YA ', str_replace(' VA ', ' YA ', $plain));
    }

    /** Digits only, reading O as 0 and I/L as 1 (OCR mix-ups in number fields). */
    private static function digits(string $value, bool $keepDash = false): string
    {
        $value = strtr(mb_strtoupper($value), ['O' => '0', 'I' => '1', 'L' => '1', '–' => '-']);

        return preg_replace($keepDash ? '/[^0-9-]/' : '/[^0-9]/', '', $value);
    }
}
