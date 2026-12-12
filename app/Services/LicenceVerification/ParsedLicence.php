<?php

namespace App\Services\LicenceVerification;

use Carbon\CarbonImmutable;

/** What was read from a licence: its layout and fields. A null field could not be read. */
final class ParsedLicence
{
    /**
     * @param  'digital'|'paper'|null  $layout
     * @param  list<string>  $missingAnchors  layout labels not found on the page
     */
    public function __construct(
        public readonly ?string $layout,
        public readonly int $anchorScore,
        public readonly array $missingAnchors,
        public readonly ?string $licenceNumber,
        public readonly ?string $tin,
        public readonly ?CarbonImmutable $issueDate,
        public readonly ?CarbonImmutable $expiryDate,
        public readonly bool $expiryDateUnreadable = false,
    ) {}

    public function compliant(): bool
    {
        return $this->layout !== null;
    }

    /** How good a read this is, to choose between reads: a matched layout, then fields read, then labels found. */
    public function quality(): int
    {
        $fields = count(array_filter([$this->licenceNumber, $this->tin, $this->expiryDate, $this->issueDate]));

        return ($this->compliant() ? 1000 : 0) + $fields * 100 + $this->anchorScore;
    }
}
