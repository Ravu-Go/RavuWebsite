import { CalendarClock, ChevronLeft, ChevronRight, CircleAlert, Loader2, Plus, Receipt, Search, Smartphone, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import InfoTip from "../InfoTip";
import Select from "../Select";
import DriverPanel from "./DriverPanel";
import { cardClass, Dialog, Field, inputClass, primaryButton, secondaryButton, tzs } from "./portalUi";
import { RecordReturnDialog } from "./Returns";
import { firstError, PAYMENT_METHODS, Pill, when } from "./workspaceUi";

const VIEWS = [
    { id: "all", label: "All Transactions", type: null },
    { id: "orders", label: "Product Orders", type: "product_order", needs: "products" },
    { id: "bookings", label: "Service Bookings", type: "service_booking", needs: "services" },
    { id: "redemptions", label: "Benefit Redemptions", type: "benefit_redemption" },
];

const ORDER_STATUSES = {
    pending: "Pending", accepted: "Accepted", preparing: "Preparing", ready_for_collection: "Ready for collection", out_for_delivery: "Out for delivery",
    completed: "Completed", rejected: "Rejected", cancelled: "Cancelled", failed: "Failed", refunded: "Refunded", partially_refunded: "Partially refunded",
};
const BOOKING_STATUSES = {
    requested: "Requested", confirmed: "Confirmed", rescheduled: "Rescheduled", checked_in: "Checked in", in_progress: "In progress",
    awaiting_member_approval: "Awaiting member approval", completed: "Completed", declined: "Declined", cancelled: "Cancelled", no_show: "No show",
};
const REDEMPTION_STATUSES = { pending: "Waiting for confirmation", confirmed: "Confirmed", rejected: "Rejected", disputed: "Disputed" };
const PAYMENT_STATUSES = { unpaid: "Unpaid", partially_paid: "Partly paid", paid: "Paid", refunded: "Refunded", partially_refunded: "Partly refunded" };
const TYPE_LABEL = { product_order: "Order", service_booking: "Booking", benefit_redemption: "Redemption" };


const newKey = () => (window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);


/**
 * Orders & Transactions: one list for product orders, service bookings and benefit redemptions, each
 * opening its own workflow. Everything shown comes from the server, already limited to what this
 * account may see.
 */
export default function Transactions({ capabilities, branches = [], offerings = [], permissions = [], returnsAvailable = false, onChanged }) {
    const views = VIEWS.filter((v) => !v.needs || capabilities[v.needs]);
    const [view, setView] = useState("all");
    const [filters, setFilters] = useState({ status: "", location_id: "", payment_status: "", source: "", from: "", to: "", q: "" });
    const [page, setPage] = useState(1);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [open, setOpen] = useState(null);
    const [recording, setRecording] = useState(null); // "order" | "booking"
    const [returning, setReturning] = useState(null); // transaction id
    const type = VIEWS.find((v) => v.id === view)?.type;
    const statusOptions = type === "service_booking" ? BOOKING_STATUSES : type === "benefit_redemption" ? REDEMPTION_STATUSES : type === "product_order" ? ORDER_STATUSES : { ...ORDER_STATUSES, ...BOOKING_STATUSES };
    const can = (permission) => permissions.includes(permission);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = Object.fromEntries(Object.entries({ ...filters, type, page }).filter(([, v]) => v !== "" && v !== null && v !== undefined));
            const { data: result } = await window.axios.get("/partner/transactions", { params });
            setData(result);
        } catch (e) {
            setError(firstError(e));
        } finally {
            setLoading(false);
        }
    }, [filters, type, page]);

    useEffect(() => {
        const timer = setTimeout(load, filters.q ? 300 : 0);
        return () => clearTimeout(timer);
    }, [load, filters.q]);

    const set = (key) => (value) => {
        setFilters((f) => ({ ...f, [key]: value }));
        setPage(1);
    };
    const changeView = (id) => {
        setView(id);
        setFilters((f) => ({ ...f, status: "", payment_status: id === "redemptions" ? "" : f.payment_status }));
        setPage(1);
    };
    const refreshed = (detail) => {
        setOpen(detail);
        load();
        onChanged?.();
    };

    const pages = data ? Math.max(1, Math.ceil(data.total / data.per_page)) : 1;
    const filtered = Object.values(filters).some(Boolean);

    return (
        <div className="space-y-5">
            <section className={`${cardClass} p-4 sm:p-6`}>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-2">
                        <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Orders &amp; Transactions</h2>
                        <InfoTip label="About orders and transactions">
                            Product orders, service bookings and benefit redemptions for your business. You collect payment directly from members; record what
                            you receive on each one. Accepting or completing an order does not mark it paid.
                        </InfoTip>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {capabilities.products && can("orders.accept") && (
                            <button type="button" onClick={() => setRecording("order")} className={primaryButton}>
                                <Plus size={16} /> Record order
                            </button>
                        )}
                        {capabilities.services && can("bookings.confirm") && (
                            <button type="button" onClick={() => setRecording("booking")} className={capabilities.products ? secondaryButton : primaryButton}>
                                <Plus size={16} /> Record booking
                            </button>
                        )}
                    </div>
                </div>
                <div role="tablist" aria-label="Transaction views" className="-mx-4 mt-5 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
                    {views.map((v) => (
                        <button
                            key={v.id}
                            type="button"
                            role="tab"
                            aria-selected={view === v.id}
                            onClick={(e) => {
                                changeView(v.id);
                                e.currentTarget.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
                            }}
                            className={`inline-flex min-h-[44px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-4 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] ${
                                view === v.id ? "bg-[#EBF3FE] font-semibold text-[#040D35]" : "font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                            }`}
                        >
                            {v.label}
                        </button>
                    ))}
                </div>
            </section>

            <div className="grid grid-cols-2 gap-2 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto_auto]">
                <label className="relative col-span-2 block lg:col-span-1">
                    <span className="sr-only">Search by reference or Member ID</span>
                    <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="search"
                        value={filters.q}
                        onChange={(e) => set("q")(e.target.value)}
                        placeholder={view === "redemptions" ? "Benefit code or Member ID" : "Reference or Member ID"}
                        className={`${inputClass} border-transparent bg-slate-100 pl-11 focus:bg-white`}
                    />
                </label>
                <Select id="tx-status" aria-label="Status" size="sm" className="lg:w-48" value={filters.status} onChange={set("status")} options={[["", "Any status"], ...Object.entries(statusOptions)]} />
                {branches.length > 1 && (
                    <Select id="tx-branch" aria-label="Branch" size="sm" className="lg:w-44" value={filters.location_id} onChange={set("location_id")} options={[["", "All branches"], ...branches.map((b) => [String(b.id), b.label])]} />
                )}
                {view !== "redemptions" && (
                    <Select id="tx-source" aria-label="Placed through" size="sm" className="lg:w-44" value={filters.source} onChange={set("source")} options={[["", "Any channel"], ...Object.entries(SOURCES)]} />
                )}
                {view !== "redemptions" && (
                    <Select id="tx-payment" aria-label="Payment" size="sm" className="lg:w-40" value={filters.payment_status} onChange={set("payment_status")} options={[["", "Any payment"], ...Object.entries(PAYMENT_STATUSES)]} />
                )}
                <label className="block">
                    <span className="sr-only">From date</span>
                    <input type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => set("from")(e.target.value)} className={`${inputClass} min-h-[40px] py-1.5 lg:w-40`} aria-label="From date" />
                </label>
                <label className="block">
                    <span className="sr-only">To date</span>
                    <input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => set("to")(e.target.value)} className={`${inputClass} min-h-[40px] py-1.5 lg:w-40`} aria-label="To date" />
                </label>
            </div>

            {error ? (
                <section className={`${cardClass} flex flex-col items-center gap-3 px-6 py-10 text-center`}>
                    <CircleAlert size={20} className="text-rose-600" />
                    <p className="text-sm text-slate-700">{error}</p>
                    <button type="button" onClick={load} className={secondaryButton}>
                        Try again
                    </button>
                </section>
            ) : loading && !data ? (
                <div className="space-y-2" aria-busy="true" aria-label="Loading transactions">
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-200/60" />
                    ))}
                </div>
            ) : data.rows.length === 0 ? (
                <section className={`${cardClass} flex flex-col items-center px-6 py-14 text-center`}>
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBF3FE] text-[#040D35]">
                        <Receipt size={20} />
                    </span>
                    <p className="mt-4 text-sm font-semibold text-slate-900">{filtered ? "Nothing matches these filters" : EMPTY[view][0]}</p>
                    <p className="mt-1 max-w-sm text-sm text-slate-500">{filtered ? "Try another status, branch, date or search." : EMPTY[view][1]}</p>
                </section>
            ) : (
                <section className={`${cardClass} overflow-hidden ${loading ? "opacity-60" : ""}`}>
                    <ul className="divide-y divide-slate-100">
                        {data.rows.map((row) => (
                            <li key={`${row.type}-${row.id}`}>
                                {row.type === "benefit_redemption" ? <RedemptionRow row={row} /> : <TransactionRow row={row} onOpen={() => openDetail(row.id, setOpen)} />}
                            </li>
                        ))}
                    </ul>
                    {pages > 1 && (
                        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5 text-sm text-slate-600 sm:px-5">
                            <span className="tabular-nums">
                                Page {data.page} of {pages}, {data.total.toLocaleString("en-GB")} in all
                            </span>
                            <div className="flex gap-1">
                                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={`${secondaryButton} px-2.5`} aria-label="Previous page">
                                    <ChevronLeft size={16} />
                                </button>
                                <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className={`${secondaryButton} px-2.5`} aria-label="Next page">
                                    <ChevronRight size={16} />
                                </button>
                            </div>
                        </div>
                    )}
                </section>
            )}

            {open && (
                <TransactionDetail
                    detail={open}
                    onClose={() => setOpen(null)}
                    onChanged={refreshed}
                    onFollowed={(detail) => (detail.version === open.version ? setOpen(detail) : refreshed(detail))}
                    onReturn={returnsAvailable && can("returns.manage") && open.paid > 0 ? () => setReturning(open.id) : null}
                />
            )}
            {returning && (
                <RecordReturnDialog
                    transactionId={returning}
                    onClose={() => setReturning(null)}
                    onCreated={(detail) => {
                        setReturning(null);
                        setOpen(null);
                        toast.success(`Request ${detail.reference} recorded. Find it under Returns & Refunds.`);
                        onChanged?.();
                    }}
                />
            )}
            {recording && (
                <RecordDialog
                    kind={recording}
                    branches={branches}
                    offerings={offerings}
                    onClose={() => setRecording(null)}
                    onCreated={(detail) => {
                        setRecording(null);
                        toast.success(recording === "order" ? `Order ${detail.reference} recorded` : `Booking ${detail.reference} recorded`);
                        refreshed(detail);
                    }}
                />
            )}
        </div>
    );
}

const EMPTY = {
    all: ["No transactions yet", "Orders and bookings members make through RAVU, and the ones you record here, appear in this list."],
    orders: ["No product orders yet", "Orders appear here as members place them, or when you record one."],
    bookings: ["No service bookings yet", "Booking requests appear here as members make them, or when you record one."],
    redemptions: ["No benefit redemptions yet", "Each time a member uses one of your benefits, it appears here."],
};

async function openDetail(id, setOpen) {
    try {
        const { data } = await window.axios.get(`/partner/transactions/${id}`);
        setOpen(data);
    } catch (e) {
        toast.error(firstError(e));
    }
}

/** Where an order or booking came from: the member's RAVU app, or recorded by the business. */
const SOURCES = { member_app: "RAVU app", partner: "Partner Dashboard" };

function AppBadge({ className = "" }) {
    return (
        <span className={`inline-flex items-center gap-1 rounded-full bg-[#1864E8]/10 px-2 py-0.5 text-[11px] font-semibold text-[#1864E8] ${className}`}>
            <Smartphone className="size-3" aria-hidden="true" />
            RAVU app
        </span>
    );
}

function TransactionRow({ row, onOpen }) {
    return (
        <button
            type="button"
            onClick={onOpen}
            className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3.5 text-left transition-colors hover:bg-[#F6F8FB] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1864E8] sm:px-5 lg:grid-cols-[150px_minmax(0,1fr)_170px_120px_110px]"
        >
            <span className="col-start-1 row-start-1 min-w-0 lg:col-start-auto lg:row-start-auto">
                <span className="block font-mono text-[13px] font-semibold text-slate-950">{row.reference}</span>
                <span className="block text-xs text-slate-500">
                    {TYPE_LABEL[row.type]}, {when(row.created_at)}
                </span>
                {row.source === "member_app" && <AppBadge className="mt-1" />}
            </span>
            <span className="col-span-2 row-start-2 min-w-0 lg:col-span-1 lg:row-start-auto">
                <span className="block truncate text-sm text-slate-800">{row.summary || "—"}</span>
                <span className="block truncate text-xs text-slate-500">
                    {[row.member ? `${row.member.name} (${row.member.ref})` : "Walk-in", row.location?.label].filter(Boolean).join(", ")}
                </span>
            </span>
            <span className="col-start-2 row-start-1 justify-self-end lg:col-start-auto lg:row-start-auto lg:justify-self-start">
                <Pill status={row.status} label={row.status_label} />
            </span>
            <span className="hidden text-right text-sm font-semibold tabular-nums text-slate-950 lg:block">{tzs(row.total)}</span>
            <span className="hidden lg:block">
                <Pill status={row.payment_status} label={PAYMENT_STATUSES[row.payment_status]} />
            </span>
            <span className="col-span-2 flex items-center gap-2 text-sm lg:hidden">
                <span className="font-semibold tabular-nums text-slate-950">{tzs(row.total)}</span>
                <span className="text-slate-500">{PAYMENT_STATUSES[row.payment_status]}</span>
            </span>
        </button>
    );
}

function RedemptionRow({ row }) {
    return (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3.5 sm:px-5 lg:grid-cols-[150px_minmax(0,1fr)_170px_120px_110px]">
            <span className="col-start-1 row-start-1 min-w-0 lg:col-start-auto lg:row-start-auto">
                <span className="block font-mono text-[13px] font-semibold text-slate-950">{row.reference}</span>
                <span className="block text-xs text-slate-500">Redemption, {when(row.created_at)}</span>
            </span>
            <span className="col-span-2 row-start-2 min-w-0 lg:col-span-1 lg:row-start-auto">
                <span className="block truncate text-sm text-slate-800">
                    {row.benefit?.title || "Member benefit"} <span className="font-mono text-xs text-slate-500">{row.benefit?.code}</span>
                </span>
                <span className="block truncate text-xs text-slate-500">
                    {[row.member ? `${row.member.name} (${row.member.ref})` : "RAVU member", row.location?.label].filter(Boolean).join(", ")}
                </span>
            </span>
            <span className="col-start-2 row-start-1 justify-self-end lg:col-start-auto lg:row-start-auto lg:justify-self-start">
                <Pill status={row.status === "confirmed" ? "completed" : row.status} label={REDEMPTION_STATUSES[row.status] || row.status} />
            </span>
            <span className="col-span-2 text-sm tabular-nums text-slate-700 lg:col-span-2 lg:text-right">
                Paid <span className="font-semibold text-slate-950">{tzs(row.paid)}</span>, saved {tzs(row.saving)}
            </span>
        </div>
    );
}

/* ------------------------------------------------------------------ Detail ------------------------------------------------------------------ */

function TransactionDetail({ detail, onClose, onChanged, onFollowed, onReturn }) {
    const [busy, setBusy] = useState(null);
    const [reasonFor, setReasonFor] = useState(null);
    const [reason, setReason] = useState("");
    const [panel, setPanel] = useState(null); // "payment" | "schedule" | "quote" | "code"
    const isBooking = detail.type === "service_booking";
    const openQuote = (detail.quotations || []).find((q) => q.status === "submitted");

    const post = async (url, body, label) => {
        setBusy(label);
        try {
            const { data } = await window.axios.post(url, body);
            onChanged(data);
            setPanel(null);
            setReasonFor(null);
            setReason("");
            return true;
        } catch (e) {
            toast.error(firstError(e));
            return false;
        } finally {
            setBusy(null);
        }
    };
    // Follow a driver's delivery while it is open here; the driver moves it, not this screen.
    const following = Boolean(detail.driver?.trip?.live) && !busy;
    useEffect(() => {
        if (!following) return undefined;
        let stopped = false;
        const timer = setInterval(async () => {
            if (document.hidden) return;
            try {
                const { data } = await window.axios.get(`/partner/transactions/${detail.id}`);
                if (!stopped) onFollowed(data);
            } catch {
                // The next round tries again.
            }
        }, 10000);
        return () => {
            stopped = true;
            clearInterval(timer);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [following, detail]);
    const delivery = detail.order?.delivery_code;
    const move = (next) => {
        if (next.status === "completed" && delivery?.required) {
            setReasonFor(null);
            setPanel("code");
            return;
        }
        if (next.needs_reason && reasonFor?.status !== next.status) {
            setReasonFor(next);
            return;
        }
        post(`/partner/transactions/${detail.id}/status`, { status: next.status, reason: reason || null, version: detail.version }, next.status);
    };

    const facts = [
        ["Member", detail.member ? `${detail.member.name} (${detail.member.ref})` : "Walk-in"],
        ["Branch", detail.location?.label || "Any branch"],
        isBooking ? ["Service", detail.booking?.service] : ["Fulfilment", detail.order?.fulfilment === "delivery" ? "Delivery" : "Collection"],
        isBooking && ["Preferred time", detail.booking?.preferred_at ? when(detail.booking.preferred_at) : "None given"],
        isBooking && ["Appointment", detail.booking?.scheduled_at ? when(detail.booking.scheduled_at) : "Not set"],
        !isBooking && detail.order?.delivery_address && ["Deliver to", detail.order.delivery_address],
        delivery?.confirmed_at && ["Client confirmed delivery", when(delivery.confirmed_at)],
        ["Placed through", SOURCES[detail.source] || "Partner Dashboard"],
        ["Recorded", when(detail.created_at)],
    ].filter(Boolean);

    return (
        <Dialog title={detail.reference} description={`${TYPE_LABEL[detail.type]}, ${detail.status_label}`} onClose={onClose}>
            <div className="flex flex-wrap items-center gap-2">
                <Pill status={detail.status} label={detail.status_label} />
                <Pill status={detail.payment_status} label={PAYMENT_STATUSES[detail.payment_status]} />
                {detail.source === "member_app" && <AppBadge />}
            </div>

            <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                {facts.map(([label, value]) => (
                    <div key={label} className="min-w-0">
                        <dt className="text-xs text-slate-500">{label}</dt>
                        <dd className="mt-0.5 break-words font-medium text-slate-900">{value}</dd>
                    </div>
                ))}
            </dl>
            {(detail.order?.notes || detail.booking?.member_notes) && (
                <p className="mt-4 whitespace-pre-line rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">{detail.order?.notes || detail.booking?.member_notes}</p>
            )}

            {detail.driver && <DriverPanel detail={detail} busy={busy} post={post} />}

            {!isBooking && (
                <table className="mt-5 w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                            <th className="py-2 font-medium">Item</th>
                            <th className="py-2 text-right font-medium">Qty</th>
                            <th className="py-2 text-right font-medium">Price</th>
                            <th className="py-2 text-right font-medium">Total</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {detail.items.map((item) => (
                            <tr key={item.id}>
                                <td className="py-2 pr-2 text-slate-900">{item.name}</td>
                                <td className="py-2 text-right tabular-nums">{item.quantity}</td>
                                <td className="py-2 text-right tabular-nums">{tzs(item.unit_price)}</td>
                                <td className="py-2 text-right font-medium tabular-nums">{tzs(item.line_total)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}

            <dl className="mt-4 space-y-1.5 border-t border-slate-200 pt-3 text-sm">
                <MoneyLine label="Gross" value={detail.gross} />
                {detail.discount > 0 && <MoneyLine label="Member discount" value={-detail.discount} />}
                <MoneyLine label="Total" value={detail.total} strong />
                <MoneyLine label="Received" value={detail.paid} />
                <MoneyLine label="Outstanding" value={detail.outstanding} strong={detail.outstanding > 0} />
            </dl>

            {isBooking && detail.quotations?.length > 0 && (
                <section className="mt-5">
                    <h3 className="text-sm font-semibold text-slate-950">Quotations</h3>
                    <ul className="mt-2 space-y-2">
                        {detail.quotations.map((q) => (
                            <li key={q.id} className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm">
                                <span className="min-w-0">
                                    <span className="block font-semibold tabular-nums text-slate-950">{tzs(q.amount)}</span>
                                    {q.notes && <span className="block text-slate-600">{q.notes}</span>}
                                </span>
                                <Pill status={q.status === "approved" ? "completed" : q.status === "submitted" ? "pending" : "cancelled"} label={{ submitted: "Waiting for member", approved: "Approved", declined: "Declined", superseded: "Replaced" }[q.status]} />
                            </li>
                        ))}
                    </ul>
                    {openQuote && detail.can.quote && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                            <span className="text-sm text-slate-600">The member answered:</span>
                            <button type="button" disabled={Boolean(busy)} onClick={() => post(`/partner/transactions/${detail.id}/quotation/decision`, { decision: "approved", version: detail.version }, "approve")} className={secondaryButton}>
                                Approved
                            </button>
                            <button type="button" disabled={Boolean(busy)} onClick={() => post(`/partner/transactions/${detail.id}/quotation/decision`, { decision: "declined", version: detail.version }, "decline")} className={secondaryButton}>
                                Declined
                            </button>
                        </div>
                    )}
                </section>
            )}

            {detail.payments.length > 0 && (
                <section className="mt-5">
                    <h3 className="text-sm font-semibold text-slate-950">Payments received</h3>
                    <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {detail.payments.map((p) => (
                            <PaymentLine key={p.id} payment={p} canVoid={detail.can.record_payment} busy={busy} onVoid={(why) => post(`/partner/transactions/${detail.id}/payments/${p.id}/void`, { reason: why }, `void-${p.id}`)} />
                        ))}
                    </ul>
                </section>
            )}

            {/* What the partner can do next */}
            <section className="mt-6 space-y-3 border-t border-slate-200 pt-5">
                {reasonFor && (
                    <Field id="tx-reason" label={`Why ${reasonFor.label.toLowerCase()}?`}>
                        <textarea id="tx-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} data-autofocus />
                    </Field>
                )}
                {panel === "payment" && <PaymentForm detail={detail} busy={busy} onSubmit={(body) => post(`/partner/transactions/${detail.id}/payments`, body, "payment")} onCancel={() => setPanel(null)} />}
                {panel === "schedule" && <ScheduleForm detail={detail} busy={busy} onSubmit={(at) => post(`/partner/transactions/${detail.id}/schedule`, { scheduled_at: at, version: detail.version }, "schedule")} onCancel={() => setPanel(null)} />}
                {panel === "quote" && <QuoteForm busy={busy} onSubmit={(body) => post(`/partner/transactions/${detail.id}/quotation`, { ...body, version: detail.version }, "quote")} onCancel={() => setPanel(null)} />}

                {panel === "code" && (
                    <DeliveryCodeForm
                        delivery={delivery}
                        busy={busy}
                        onSubmit={(code) => post(`/partner/transactions/${detail.id}/status`, { status: "completed", delivery_code: code, version: detail.version }, "code")}
                        onResend={async () => {
                            if (await post(`/partner/transactions/${detail.id}/delivery-code`, { version: detail.version }, "resend")) toast.success("New code sent to the client");
                        }}
                        onCancel={() => setPanel(null)}
                    />
                )}

                {!panel && (
                    <div className="flex flex-wrap gap-2">
                        {isBooking && detail.can.schedule && ["requested", "confirmed", "rescheduled"].includes(detail.status) && (
                            <button type="button" onClick={() => setPanel("schedule")} className={primaryButton}>
                                <CalendarClock size={16} /> {detail.status === "requested" ? "Confirm a time" : "Reschedule"}
                            </button>
                        )}
                        {detail.next.map((next) => (
                            <button
                                key={next.status}
                                type="button"
                                disabled={Boolean(busy)}
                                onClick={() => move(next)}
                                className={next.needs_reason ? secondaryButton : primaryButton}
                            >
                                {busy === next.status && <Loader2 size={15} className="animate-spin" />}
                                {reasonFor?.status === next.status ? `Confirm: ${next.label.toLowerCase()}` : next.label}
                            </button>
                        ))}
                        {isBooking && detail.can.quote && ["requested", "confirmed", "rescheduled", "checked_in", "in_progress"].includes(detail.status) && (
                            <button type="button" onClick={() => setPanel("quote")} className={secondaryButton}>
                                Send quotation
                            </button>
                        )}
                        {detail.can.record_payment && detail.outstanding > 0 && !["rejected", "cancelled", "declined", "no_show"].includes(detail.status) && (
                            <button type="button" onClick={() => setPanel("payment")} className={secondaryButton}>
                                Record payment
                            </button>
                        )}
                        {onReturn && (
                            <button type="button" onClick={onReturn} className={secondaryButton}>
                                Return or refund
                            </button>
                        )}
                        {reasonFor && (
                            <button type="button" onClick={() => setReasonFor(null)} className={secondaryButton}>
                                Keep as is
                            </button>
                        )}
                    </div>
                )}
            </section>

            <section className="mt-6">
                <h3 className="text-sm font-semibold text-slate-950">History</h3>
                <ol className="mt-3 space-y-3 border-l border-slate-200 pl-4">
                    {detail.history.map((e) => (
                        <li key={e.id} className="relative text-sm">
                            <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-[#1864E8]" aria-hidden="true" />
                            <span className="block text-slate-900">{historyText(e)}</span>
                            <span className="block text-xs text-slate-500">
                                {[when(e.at), e.actor].filter(Boolean).join(", ")}
                                {e.note ? `: ${e.note}` : ""}
                            </span>
                        </li>
                    ))}
                </ol>
            </section>
        </Dialog>
    );
}

const ALL_STATUSES = { ...ORDER_STATUSES, ...BOOKING_STATUSES };
const DRIVER_HISTORY = {
    driver_requested: "Asked for a RAVU driver", driver_cancelled: "Cancelled the driver", driver_code_renewed: "Made a new code for the driver",
    driver_cash_received: "Received the driver's cash", driver_cash_disputed: "Said the driver's cash did not arrive", driver_fee_paid: "Paid the driver for the returned trip",
};
function historyText(e) {
    if (e.event === "created") return "Recorded";
    if (e.event === "payment_recorded") return "Payment recorded";
    if (e.event === "payment_voided") return "Payment voided";
    if (e.event === "quotation_submitted") return "Quotation sent to the member";
    if (e.event === "quotation_approved") return "Member approved the quotation";
    if (e.event === "quotation_declined") return "Member declined the quotation";
    if (e.event === "booking_confirmed") return "Booking confirmed";
    if (e.event === "booking_rescheduled") return "Booking rescheduled";
    if (e.event === "delivery_code_sent") return "Delivery code sent to the client";
    if (e.event === "delivery_code_refused") return "Wrong delivery code entered";
    if (e.event === "delivery_confirmed") return "Client confirmed delivery with their code";
    if (DRIVER_HISTORY[e.event]) return DRIVER_HISTORY[e.event];
    return `${ALL_STATUSES[e.from] || e.from} to ${ALL_STATUSES[e.to] || e.to}`;
}

function MoneyLine({ label, value, strong = false }) {
    return (
        <div className="flex justify-between gap-3">
            <dt className={strong ? "font-semibold text-slate-950" : "text-slate-600"}>{label}</dt>
            <dd className={`tabular-nums ${strong ? "font-semibold text-slate-950" : "text-slate-800"}`}>{value < 0 ? `− ${tzs(-value)}` : tzs(value)}</dd>
        </div>
    );
}

function PaymentLine({ payment, canVoid, busy, onVoid }) {
    const [voiding, setVoiding] = useState(false);
    const [why, setWhy] = useState("");
    const voided = payment.status === "voided";
    return (
        <li className="px-3.5 py-2.5 text-sm">
            <div className="flex items-center justify-between gap-3">
                <span className={`min-w-0 ${voided ? "text-slate-400 line-through" : "text-slate-900"}`}>
                    <span className="font-semibold tabular-nums">{tzs(payment.amount)}</span> by {payment.method_label.toLowerCase()}
                    {payment.reference && <span className="text-slate-500">, ref {payment.reference}</span>}
                </span>
                <span className="shrink-0 text-xs text-slate-500">{when(payment.received_at)}</span>
                {canVoid && !voided && !voiding && (
                    <button type="button" onClick={() => setVoiding(true)} aria-label="Void this payment" title="Void this payment" className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-rose-700">
                        <Trash2 size={15} />
                    </button>
                )}
            </div>
            {voided && <p className="mt-1 text-xs text-slate-500">Voided: {payment.void_reason}</p>}
            {voiding && (
                <form
                    className="mt-2 flex gap-2"
                    onSubmit={async (e) => {
                        e.preventDefault();
                        if (await onVoid(why)) setVoiding(false);
                    }}
                >
                    <label htmlFor={`void-${payment.id}`} className="sr-only">
                        Why is this payment void?
                    </label>
                    <input id={`void-${payment.id}`} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why is it void?" className={`${inputClass} min-h-[40px] py-1.5`} />
                    <button type="submit" disabled={why.trim().length < 3 || Boolean(busy)} className={secondaryButton}>
                        Void
                    </button>
                    <button type="button" onClick={() => setVoiding(false)} aria-label="Keep payment" className={`${secondaryButton} px-2.5`}>
                        <X size={15} />
                    </button>
                </form>
            )}
        </li>
    );
}

function PaymentForm({ detail, busy, onSubmit, onCancel }) {
    const [form, setForm] = useState({ method: "cash", amount: String(detail.outstanding), reference: "" });
    return (
        <form
            className="space-y-3 rounded-xl border border-slate-200 p-4"
            onSubmit={(e) => {
                e.preventDefault();
                onSubmit({ method: form.method, amount: Number(form.amount), reference: form.reference || null });
            }}
        >
            <div className="grid gap-3 sm:grid-cols-2">
                <Field id="pay-method" label="Method">
                    <Select id="pay-method" value={form.method} onChange={(method) => setForm((f) => ({ ...f, method }))} options={PAYMENT_METHODS} />
                </Field>
                <Field id="pay-amount" label="Amount received (TZS)" hint={`Up to ${tzs(detail.outstanding)} is still owed.`}>
                    <input id="pay-amount" inputMode="numeric" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value.replace(/\D/g, "") }))} className={inputClass} />
                </Field>
                <Field id="pay-ref" label="Reference" optional wide hint="The mobile money or bank transaction ID, or a receipt number.">
                    <input id="pay-ref" value={form.reference} maxLength={80} onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))} className={inputClass} />
                </Field>
            </div>
            <div className="flex gap-2">
                <button type="submit" disabled={!Number(form.amount) || Boolean(busy)} className={primaryButton}>
                    {busy === "payment" && <Loader2 size={15} className="animate-spin" />} Record payment
                </button>
                <button type="button" onClick={onCancel} className={secondaryButton}>
                    Cancel
                </button>
            </div>
        </form>
    );
}

function DeliveryCodeForm({ delivery, busy, onSubmit, onResend, onCancel }) {
    const [code, setCode] = useState("");
    return (
        <form
            className="space-y-3 rounded-xl border border-slate-200 p-4"
            onSubmit={(e) => {
                e.preventDefault();
                onSubmit(code);
            }}
        >
            <Field
                id="delivery-code"
                label="Client's delivery code"
                hint="The client finds this 4-digit code in their RAVU app notifications and gives it to the driver when they receive the order. It is the proof of delivery, so the order cannot be completed without it. If the client cannot be reached, mark the order failed and say why."
            >
                <input
                    id="delivery-code"
                    inputMode="numeric"
                    autoComplete="off"
                    value={code}
                    maxLength={4}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    className={`${inputClass} max-w-40 font-mono tracking-[0.3em]`}
                    data-autofocus
                />
            </Field>
            <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={code.length !== 4 || Boolean(busy)} className={primaryButton}>
                    {busy === "code" && <Loader2 size={15} className="animate-spin" />} Confirm delivery
                </button>
                {delivery.can_resend && (
                    <button type="button" disabled={Boolean(busy)} onClick={onResend} className={secondaryButton}>
                        {busy === "resend" && <Loader2 size={15} className="animate-spin" />} Send client a new code
                    </button>
                )}
                <button type="button" onClick={onCancel} className={secondaryButton}>
                    Cancel
                </button>
            </div>
        </form>
    );
}

function ScheduleForm({ detail, busy, onSubmit, onCancel }) {
    const initial = detail.booking?.scheduled_at || detail.booking?.preferred_at;
    const [at, setAt] = useState(initial ? toLocalInput(initial) : "");
    return (
        <form
            className="space-y-3 rounded-xl border border-slate-200 p-4"
            onSubmit={(e) => {
                e.preventDefault();
                onSubmit(at);
            }}
        >
            <Field id="schedule-at" label="Appointment" hint="RAVU checks this branch has room at that time before confirming.">
                <input id="schedule-at" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className={inputClass} />
            </Field>
            <div className="flex gap-2">
                <button type="submit" disabled={!at || Boolean(busy)} className={primaryButton}>
                    {busy === "schedule" && <Loader2 size={15} className="animate-spin" />} {detail.status === "requested" ? "Confirm booking" : "Reschedule booking"}
                </button>
                <button type="button" onClick={onCancel} className={secondaryButton}>
                    Cancel
                </button>
            </div>
        </form>
    );
}

function QuoteForm({ busy, onSubmit, onCancel }) {
    const [amount, setAmount] = useState("");
    const [notes, setNotes] = useState("");
    return (
        <form
            className="space-y-3 rounded-xl border border-slate-200 p-4"
            onSubmit={(e) => {
                e.preventDefault();
                onSubmit({ amount: Number(amount), notes: notes || null });
            }}
        >
            <Field id="quote-amount" label="Quoted amount (TZS)" hint="The booking waits for the member's answer. Work goes ahead only once they approve.">
                <input id="quote-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} className={inputClass} />
            </Field>
            <Field id="quote-notes" label="What it covers" optional>
                <textarea id="quote-notes" rows={2} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
            </Field>
            <div className="flex gap-2">
                <button type="submit" disabled={!Number(amount) || Boolean(busy)} className={primaryButton}>
                    {busy === "quote" && <Loader2 size={15} className="animate-spin" />} Send quotation
                </button>
                <button type="button" onClick={onCancel} className={secondaryButton}>
                    Cancel
                </button>
            </div>
        </form>
    );
}

const toLocalInput = (iso) => {
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/* ------------------------------------------------------------------ Recording ------------------------------------------------------------------ */

function RecordDialog({ kind, branches, offerings, onClose, onCreated }) {
    const isOrder = kind === "order";
    const choices = useMemo(
        () => offerings.filter((o) => o.status === "active" && o.kind === (isOrder ? "product" : "service") && (!isOrder || (o.pricing_model === "fixed" && o.price_tzs))),
        [offerings, isOrder],
    );
    const [key] = useState(newKey);
    const [form, setForm] = useState({ member_code: "", location_id: branches.length === 1 ? String(branches[0].id) : "", fulfilment: "collection", delivery_address: "", notes: "", preferred_at: "", offering_id: "" });
    const [items, setItems] = useState([{ offering_id: "", quantity: "1" }]);
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e?.target ? e.target.value : e }));
    const total = items.reduce((sum, item) => sum + (choices.find((o) => String(o.id) === String(item.offering_id))?.price_tzs || 0) * (Number(item.quantity) || 0), 0);

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setErrors({});
        const body = {
            idempotency_key: key,
            member_code: form.member_code || null,
            location_id: form.location_id || null,
            notes: form.notes || null,
            ...(isOrder
                ? {
                      fulfilment: form.fulfilment,
                      delivery_address: form.fulfilment === "delivery" ? form.delivery_address : null,
                      items: items.filter((i) => i.offering_id).map((i) => ({ offering_id: Number(i.offering_id), quantity: Number(i.quantity) || 1 })),
                  }
                : { offering_id: form.offering_id ? Number(form.offering_id) : null, preferred_at: form.preferred_at || null }),
        };
        try {
            const { data } = await window.axios.post(isOrder ? "/partner/transactions/orders" : "/partner/transactions/bookings", body);
            onCreated(data);
        } catch (error) {
            const found = error?.response?.data?.errors;
            if (found) setErrors(Object.fromEntries(Object.entries(found).map(([k, v]) => [k, v[0]])));
            else toast.error(firstError(error));
        } finally {
            setBusy(false);
        }
    };

    const options = choices.map((o) => [String(o.id), `${o.name}${o.price_label ? `, ${o.price_label}` : ""}`]);

    return (
        <Dialog
            title={isOrder ? "Record an order" : "Record a booking"}
            info={isOrder ? "For an order a member placed in person or by phone. Prices are taken from your catalogue now and kept with the order." : "For a booking a member asked for in person or by phone. Confirm a time from the booking once it is recorded."}
            onClose={onClose}
            footer={
                <>
                    <button type="button" onClick={onClose} className={secondaryButton}>
                        Cancel
                    </button>
                    <button type="submit" form="record-form" disabled={busy} className={primaryButton}>
                        {busy && <Loader2 size={15} className="animate-spin" />} {isOrder ? "Record order" : "Record booking"}
                    </button>
                </>
            }
        >
            <form id="record-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
                {choices.length === 0 && (
                    <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 sm:col-span-2">
                        <CircleAlert size={16} className="mt-0.5 shrink-0" />
                        {isOrder ? "Add a product with a fixed price under Products & Services first." : "Add a service under Products & Services first."}
                    </p>
                )}
                <Field id="rec-member" label="Member ID" optional error={errors.member_code} hint="The member's RAVU Member ID, e.g. RAVU-00042. Leave empty for a walk-in customer.">
                    <input id="rec-member" value={form.member_code} onChange={set("member_code")} autoCapitalize="characters" className={inputClass} aria-invalid={Boolean(errors.member_code)} />
                </Field>
                {branches.length > 0 && (
                    <Field id="rec-branch" label="Branch" error={errors.location_id}>
                        <Select id="rec-branch" value={form.location_id} onChange={set("location_id")} placeholder="Choose a branch" options={branches.map((b) => [String(b.id), b.label])} invalid={Boolean(errors.location_id)} />
                    </Field>
                )}

                {isOrder ? (
                    <>
                        <fieldset className="space-y-2 sm:col-span-2">
                            <legend className="mb-1.5 text-[13px] font-semibold text-slate-700">Products</legend>
                            {items.map((item, index) => (
                                <div key={index} className="flex gap-2">
                                    <div className="min-w-0 flex-1">
                                        <Select
                                            id={`rec-item-${index}`}
                                            aria-label={`Product ${index + 1}`}
                                            value={item.offering_id}
                                            placeholder="Choose a product"
                                            onChange={(value) => setItems((list) => list.map((it, i) => (i === index ? { ...it, offering_id: value } : it)))}
                                            options={options}
                                            invalid={Boolean(errors[`items.${index}.offering_id`])}
                                        />
                                    </div>
                                    <label htmlFor={`rec-qty-${index}`} className="sr-only">
                                        Quantity
                                    </label>
                                    <input
                                        id={`rec-qty-${index}`}
                                        inputMode="numeric"
                                        value={item.quantity}
                                        onChange={(e) => setItems((list) => list.map((it, i) => (i === index ? { ...it, quantity: e.target.value.replace(/\D/g, "") } : it)))}
                                        className={`${inputClass} w-20 text-center`}
                                    />
                                    {items.length > 1 && (
                                        <button type="button" aria-label="Remove product" onClick={() => setItems((list) => list.filter((_, i) => i !== index))} className={`${secondaryButton} px-2.5`}>
                                            <X size={15} />
                                        </button>
                                    )}
                                </div>
                            ))}
                            {Object.entries(errors).filter(([k]) => k.startsWith("items")).map(([k, v]) => (
                                <p key={k} role="alert" className="text-xs font-medium text-rose-700">
                                    {v}
                                </p>
                            ))}
                            <div className="flex items-center justify-between">
                                <button type="button" onClick={() => setItems((list) => [...list, { offering_id: "", quantity: "1" }])} className="min-h-[44px] cursor-pointer text-sm font-semibold text-[#1864E8] hover:underline">
                                    Add another product
                                </button>
                                <span className="text-sm text-slate-600">
                                    Total <span className="font-semibold tabular-nums text-slate-950">{tzs(total)}</span>
                                </span>
                            </div>
                        </fieldset>
                        <Field id="rec-fulfilment" label="Fulfilment">
                            <Select id="rec-fulfilment" value={form.fulfilment} onChange={set("fulfilment")} options={[["collection", "Collection"], ["delivery", "Delivery"]]} />
                        </Field>
                        {form.fulfilment === "delivery" && (
                            <Field id="rec-address" label="Delivery address" error={errors.delivery_address}>
                                <input id="rec-address" value={form.delivery_address} onChange={set("delivery_address")} className={inputClass} aria-invalid={Boolean(errors.delivery_address)} />
                            </Field>
                        )}
                    </>
                ) : (
                    <>
                        <Field id="rec-service" label="Service" error={errors.offering_id}>
                            <Select id="rec-service" value={form.offering_id} onChange={set("offering_id")} placeholder="Choose a service" options={options} invalid={Boolean(errors.offering_id)} />
                        </Field>
                        <Field id="rec-preferred" label="Preferred time" optional>
                            <input id="rec-preferred" type="datetime-local" value={form.preferred_at} onChange={set("preferred_at")} className={inputClass} />
                        </Field>
                    </>
                )}
                <Field id="rec-notes" label="Notes" optional wide>
                    <textarea id="rec-notes" rows={2} maxLength={1000} value={form.notes} onChange={set("notes")} className={inputClass} />
                </Field>
            </form>
        </Dialog>
    );
}
