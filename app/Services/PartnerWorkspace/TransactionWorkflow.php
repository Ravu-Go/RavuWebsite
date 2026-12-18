<?php

namespace App\Services\PartnerWorkspace;

/**
 * The lifecycle of product orders and service bookings: every status, which moves are allowed from each,
 * and the permission each move needs. The server refuses any move not listed here.
 *
 * Payment is never part of a status: an order can be completed unpaid, and a paid order is still pending
 * until the partner accepts it. Refund statuses are reached only through Returns & Refunds.
 */
final class TransactionWorkflow
{
    public const ORDER_STATUSES = [
        'pending' => 'Pending', 'accepted' => 'Accepted', 'preparing' => 'Preparing', 'ready_for_collection' => 'Ready for collection',
        'out_for_delivery' => 'Out for delivery', 'completed' => 'Completed', 'rejected' => 'Rejected', 'cancelled' => 'Cancelled',
        'failed' => 'Failed', 'refunded' => 'Refunded', 'partially_refunded' => 'Partially refunded',
    ];

    public const BOOKING_STATUSES = [
        'requested' => 'Requested', 'confirmed' => 'Confirmed', 'rescheduled' => 'Rescheduled', 'checked_in' => 'Checked in',
        'in_progress' => 'In progress', 'awaiting_member_approval' => 'Awaiting member approval', 'completed' => 'Completed',
        'declined' => 'Declined', 'cancelled' => 'Cancelled', 'no_show' => 'No show',
    ];

    /** Statuses that still need the partner to act, for the sidebar count. */
    public const NEEDS_ACTION = ['pending', 'requested'];

    /** Statuses that hold a booking slot. */
    public const HOLDS_SLOT = ['confirmed', 'rescheduled', 'checked_in', 'in_progress', 'awaiting_member_approval'];

    private const ORDER_MOVES = [
        'pending' => ['accepted', 'rejected', 'cancelled'],
        'accepted' => ['preparing', 'ready_for_collection', 'out_for_delivery', 'cancelled', 'failed'],
        'preparing' => ['ready_for_collection', 'out_for_delivery', 'cancelled', 'failed'],
        'ready_for_collection' => ['completed', 'cancelled', 'failed'],
        'out_for_delivery' => ['completed', 'failed'],
    ];

    // Confirming needs a time and rescheduling is its own action (TransactionService::schedule); quotations
    // move a booking to and from awaiting_member_approval (TransactionService::submitQuotation / decideQuotation).
    private const BOOKING_MOVES = [
        'requested' => ['declined', 'cancelled'],
        'confirmed' => ['checked_in', 'cancelled', 'no_show'],
        'rescheduled' => ['checked_in', 'cancelled', 'no_show'],
        'checked_in' => ['in_progress', 'completed', 'cancelled'],
        'in_progress' => ['completed'],
        'awaiting_member_approval' => ['cancelled'],
    ];

    public static function statuses(string $type): array
    {
        return $type === 'service_booking' ? self::BOOKING_STATUSES : self::ORDER_STATUSES;
    }

    /** The statuses an order or booking may move to next, given how the order is fulfilled. */
    public static function next(string $type, string $status, ?string $fulfilment = null): array
    {
        $moves = ($type === 'service_booking' ? self::BOOKING_MOVES : self::ORDER_MOVES)[$status] ?? [];
        if ($type === 'product_order') {
            $moves = array_values(array_filter($moves, fn ($to) => match ($to) {
                'ready_for_collection' => $fulfilment !== 'delivery',
                'out_for_delivery' => $fulfilment === 'delivery',
                default => true,
            }));
        }

        return $moves;
    }

    public static function allowed(string $type, string $from, string $to, ?string $fulfilment = null): bool
    {
        return in_array($to, self::next($type, $from, $fulfilment), true);
    }

    /** The permission a move needs. */
    public static function permission(string $type, string $to): string
    {
        if ($type === 'service_booking') {
            return 'bookings.confirm';
        }

        return in_array($to, ['accepted', 'rejected', 'cancelled'], true) ? 'orders.accept' : 'orders.complete';
    }

    /** The button label for a move, in the partner's words. */
    public static function actionLabel(string $to): string
    {
        return [
            'accepted' => 'Accept order', 'rejected' => 'Reject order', 'preparing' => 'Start preparing',
            'ready_for_collection' => 'Mark ready for collection', 'out_for_delivery' => 'Mark out for delivery', 'completed' => 'Mark completed',
            'cancelled' => 'Cancel', 'failed' => 'Mark failed', 'declined' => 'Decline booking', 'checked_in' => 'Check in',
            'in_progress' => 'Start work', 'no_show' => 'Mark no-show',
        ][$to] ?? ucfirst(str_replace('_', ' ', $to));
    }

    /** Moves that end a transaction and so need a reason. */
    public static function needsReason(string $to): bool
    {
        return in_array($to, ['rejected', 'cancelled', 'failed', 'declined'], true);
    }
}
