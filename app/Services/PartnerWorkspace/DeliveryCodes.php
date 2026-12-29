<?php

namespace App\Services\PartnerWorkspace;

use App\Models\User;
use App\Models\UserNotification;
use App\Support\AppSchema;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Proof of delivery. When a member's delivery order goes out, the member (never the partner) gets a
 * four-digit code. Whoever hands the order over must enter it before the order can be completed, so a
 * completed delivery always means the client confirmed receiving it.
 *
 * A wrong code counts against the current one; after MAX_ATTEMPTS a new code must be sent, and only
 * MAX_ISSUES codes are ever sent for one order, so the code cannot be guessed. An order nobody can
 * confirm ends as Failed, with a reason. Orders with no RAVU member have no client to send a code to.
 */
class DeliveryCodes
{
    public const MAX_ATTEMPTS = 5;

    public const MAX_ISSUES = 4;

    /** The API's columns (2026_12_31_000001) are in place. */
    public static function available(): bool
    {
        return AppSchema::hasColumn('product_orders', 'delivery_code');
    }

    /** Whether this transaction may only be completed with the client's code. */
    public static function required(object $t): bool
    {
        return $t->type === 'product_order' && ($t->fulfilment ?? null) === 'delivery' && $t->member_id !== null && self::available();
    }

    /** Send the member a new code, replacing any earlier one. Returns which code this is, or null when no more may be sent. */
    public function issue(object $t): ?int
    {
        $issue = (int) $this->order($t)->value('delivery_code_issues') + 1;
        if ($issue > self::MAX_ISSUES) {
            return null;
        }
        $code = (string) random_int(1000, 9999);
        $this->order($t)->update(['delivery_code' => $code, 'delivery_code_sent_at' => now(), 'delivery_code_issues' => $issue,
            'delivery_code_attempts' => 0, 'updated_at' => now()]);
        UserNotification::create([
            'user_id' => $t->member_id,
            'type' => 'delivery.code',
            'title' => ['en' => "Delivery code {$code} for {$t->reference}", 'sw' => "Msimbo wa kupokea {$code} kwa oda {$t->reference}"],
            'body' => [
                'en' => 'Your order is on its way. Give this code to the driver only once you have received your order. It confirms the delivery.',
                'sw' => 'Oda yako iko njiani. Mpe dereva msimbo huu baada tu ya kupokea oda yako. Msimbo unathibitisha kuwa umepokea.',
            ],
            'data' => ['reference' => $t->reference],
            'deduplication_key' => "delivery-code:{$t->id}:{$issue}",
        ]);

        return $issue;
    }

    /** Check the code the client gave and record the result. Null when it is right, otherwise what to tell the partner. */
    public function confirm(object $t, ?string $code, User $user): ?string
    {
        $order = $this->order($t)->first();
        if ($order->delivery_code === null) {
            return 'Send the client a delivery code first.';
        }
        if ((int) $order->delivery_code_attempts >= self::MAX_ATTEMPTS) {
            return 'Too many wrong codes. Send the client a new code.';
        }
        if (! hash_equals($order->delivery_code, (string) $code)) {
            $left = self::MAX_ATTEMPTS - (int) $order->delivery_code_attempts - 1;
            $this->order($t)->update(['delivery_code_attempts' => (int) $order->delivery_code_attempts + 1, 'updated_at' => now()]);

            return $left > 0
                ? "That is not the client's code. ".$left.($left === 1 ? ' try left.' : ' tries left.')
                : 'Too many wrong codes. Send the client a new code.';
        }
        $this->order($t)->update(['delivery_code' => null, 'delivery_confirmed_at' => now(), 'delivery_confirmed_by' => $user->id, 'updated_at' => now()]);

        return null;
    }

    /** The code is useless once an order fails; the record that one was sent stays. */
    public function forget(object $t): void
    {
        $this->order($t)->update(['delivery_code' => null, 'updated_at' => now()]);
    }

    /** What the partner may know about the code: never the code itself. */
    public function state(object $t, object $order): ?array
    {
        if (! self::required($t)) {
            return null;
        }

        return [
            'required' => $t->status === 'out_for_delivery',
            'sent_at' => TransactionService::iso($order->delivery_code_sent_at),
            'locked' => (int) $order->delivery_code_attempts >= self::MAX_ATTEMPTS,
            'can_resend' => (int) $order->delivery_code_issues < self::MAX_ISSUES,
            'confirmed_at' => TransactionService::iso($order->delivery_confirmed_at),
        ];
    }

    private function order(object $t): Builder
    {
        return DB::table('product_orders')->where('partner_transaction_id', $t->id);
    }
}
