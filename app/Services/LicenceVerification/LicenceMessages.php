<?php

namespace App\Services\LicenceVerification;

use App\Models\PartnerLicence as L;
use Carbon\CarbonInterface;

/** The words partners and RAVU staff see about licence checks: portal, notifications and email. */
final class LicenceMessages
{
    /** What a reason code means, for the partner. */
    public static function reason(?string $code, ?string $detail = null): ?string
    {
        $text = match ($code) {
            null => null,
            L::FILE_UNAVAILABLE => 'Your saved licence file is unavailable. Please upload it again so verification can continue.',
            L::LAYOUT_MISMATCH => 'This file does not look like a Tanzanian business licence. Upload a clear photo or PDF of the whole licence, the right way up.',
            L::INACTIVE_BUSINESS => 'Your RAVU business is not active (suspended or archived), so the licence cannot be checked. Contact RAVU.',
            L::DUPLICATE_REGISTRATION => 'TIN or business licence number already in use by another business. Contact RAVU for review.',
            L::TIN_MISMATCH => 'The TIN on the licence does not match the TIN you entered for the business.',
            L::INVALID_LICENSE_NUMBER => 'The licence number could not be read, or does not match the number you entered.',
            L::EXPIRED_LICENSE => 'This licence has expired. Upload your renewed licence.',
            L::INVALID_DATE => 'The licence dates could not be read or are not valid.',
            L::REJECTED_BY_REVIEWER => 'A RAVU reviewer could not accept this licence.',
            L::ON_HOLD_REVIEW => 'Your account is on hold, so a RAVU reviewer will check this licence.',
            L::TIN_UNCLEAR => 'One digit of the TIN on the licence could not be read for certain, so a RAVU reviewer will check it.',
            L::HANDWRITING_REVIEW => 'The handwritten details on this licence will be checked by a RAVU reviewer.',
            L::LICENSE_EXPIRED => 'This licence has expired. Upload your renewed licence.',
            default => $code,
        };

        return $detail && $text ? "{$text} {$detail}" : $text;
    }

    public static function verified(string $which, ?CarbonInterface $expiry): array
    {
        return [
            "{$which} verified",
            "Your {$which} was checked and verified".($expiry ? ', valid until '.$expiry->format('j M Y').'.' : '.').' We will remind you before it expires.',
        ];
    }

    public static function failed(string $which, string $reason, int $attemptsLeft): array
    {
        $left = $attemptsLeft === 1
            ? 'One more failed check will put your account on hold.'
            : "{$attemptsLeft} more failed checks will put your account on hold.";

        return ["{$which} not accepted", "We could not verify your {$which}. {$reason} Please upload it again. {$left}"];
    }

    public static function held(string $which): array
    {
        return [
            'Licence checks on hold',
            "Your {$which} failed the automatic check too many times, so your account is on hold. A RAVU reviewer will look at your licence and contact you. You can still upload a corrected licence for the reviewer.",
        ];
    }

    public static function manualReview(string $which, string $reason): array
    {
        return ["{$which} sent for review", "{$reason} We will let you know when it has been checked."];
    }

    public static function released(): array
    {
        return ['Licence checks resumed', 'RAVU has taken your account off hold. Licences you upload are checked automatically again.'];
    }

    public static function reminder(string $which, CarbonInterface $expiry, int $days): array
    {
        $when = $days <= 0 ? 'today' : ($days === 1 ? 'tomorrow' : "in {$days} days");

        return [
            "{$which} expires {$when}",
            "Your {$which} expires {$when}, on ".$expiry->format('j M Y').'. Renew it and upload the new licence in the RAVU Partner Portal to keep your business listed.',
        ];
    }

    public static function expired(string $which, CarbonInterface $expiry): array
    {
        return [
            "{$which} expired",
            "Your {$which} expired on ".$expiry->format('j M Y').'. Upload your renewed licence in the RAVU Partner Portal.',
        ];
    }

    // RAVU staff.

    public static function adminHeld(string $business, int $failed): array
    {
        return ['Partner on hold: '.$business, "{$business} failed the automatic licence check {$failed} times and is now on hold. Review the licence in Super Admin and release the hold when it is sorted."];
    }

    public static function adminReview(string $business, string $which, string $reason): array
    {
        return ['Licence to review: '.$business, "{$business} uploaded a {$which} that needs a person: {$reason}"];
    }
}
