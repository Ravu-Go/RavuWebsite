import { ChevronLeft, ChevronRight, CircleAlert, Loader2, Plus, RotateCcw, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import InfoTip from "../InfoTip";
import Select from "../Select";
import { cardClass, Dialog, Field, inputClass, primaryButton, secondaryButton, tzs } from "./portalUi";
import { firstError, PAYMENT_METHODS, when } from "./workspaceUi";

const STATUSES = { submitted: "New", under_review: "Under review", info_requested: "Waiting on member", approved: "Approved", rejected: "Rejected", closed: "Closed" };
const KINDS = { product_return: "Product return", refund: "Refund", service_cancellation: "Service cancellation" };
const REFUND = { not_due: "No refund", pending: "Refund owed", paid: "Refunded" };
const METHOD_LABEL = Object.fromEntries(PAYMENT_METHODS);

const VIEWS = [
    { id: "open", label: "Open" },
    { id: "refund_owed", label: "Refund owed" },
    { id: "all", label: "All requests" },
];

const tone = (status) => {
    if (status === "submitted" || status === "pending") return "bg-amber-50 text-amber-900 ring-amber-200";
    if (status === "closed" || status === "paid") return "bg-emerald-50 text-emerald-800 ring-emerald-200";
    if (status === "rejected" || status === "not_due") return "bg-slate-100 text-slate-600 ring-slate-200";
    return "bg-[#EBF3FE] text-[#040D35] ring-blue-200";
};

function Pill({ status, children }) {
    return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${tone(status)}`}>{children}</span>;
}

/**
 * Returns & Refunds: requests members make about an order or booking, decided by the partner. Every
 * request belongs to a transaction, so branch staff see their own branch's only.
 */
export default function Returns({ onChanged }) {
    const [view, setView] = useState("open");
    const [filters, setFilters] = useState({ kind: "", q: "" });
    const [page, setPage] = useState(1);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [open, setOpen] = useState(null);
    const [recording, setRecording] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const scope = view === "open" ? { status: "open" } : view === "refund_owed" ? { refund_status: "pending" } : {};
            const params = Object.fromEntries(Object.entries({ ...filters, ...scope, page }).filter(([, v]) => v !== "" && v != null));
            const { data: result } = await window.axios.get("/partner/returns", { params });
            setData(result);
        } catch (e) {
            setError(firstError(e));
        } finally {
            setLoading(false);
        }
    }, [filters, view, page]);

    useEffect(() => {
        const timer = setTimeout(load, filters.q ? 300 : 0);
        return () => clearTimeout(timer);
    }, [load, filters.q]);

    const set = (key) => (value) => {
        setFilters((f) => ({ ...f, [key]: value }));
        setPage(1);
    };
    const refreshed = (detail) => {
        setOpen(detail);
        load();
        onChanged?.();
    };
    const openDetail = async (id) => {
        try {
            const { data: detail } = await window.axios.get(`/partner/returns/${id}`);
            setOpen(detail);
        } catch (e) {
            toast.error(firstError(e));
        }
    };

    const pages = data ? Math.max(1, Math.ceil(data.total / data.per_page)) : 1;
    const filtered = Boolean(filters.kind || filters.q);

    return (
        <div className="space-y-5">
            <section className={`${cardClass} p-4 sm:p-6`}>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-2">
                        <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Returns &amp; Refunds</h2>
                        <InfoTip label="About returns and refunds">
                            Requests members make to return a product, get money back or cancel a service. Review each one, approve or reject it with a
                            reason, and record the refund once you have paid it. Refunds are paid by you directly; RAVU does not move money.
                        </InfoTip>
                    </div>
                    <button type="button" onClick={() => setRecording(true)} className={primaryButton}>
                        <Plus size={16} /> Record request
                    </button>
                </div>
                <div role="tablist" aria-label="Return views" className="-mx-4 mt-5 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
                    {VIEWS.map((v) => (
                        <button
                            key={v.id}
                            type="button"
                            role="tab"
                            aria-selected={view === v.id}
                            onClick={() => {
                                setView(v.id);
                                setPage(1);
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

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                <label className="relative block">
                    <span className="sr-only">Search by request, order or Member ID</span>
                    <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input type="search" value={filters.q} onChange={(e) => set("q")(e.target.value)} placeholder="Request, order or Member ID" className={`${inputClass} border-transparent bg-slate-100 pl-11 focus:bg-white`} />
                </label>
                <Select id="ret-kind" aria-label="Request type" size="sm" className="sm:w-52" value={filters.kind} onChange={set("kind")} options={[["", "Any request type"], ...Object.entries(KINDS)]} />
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
                <div className="space-y-2" aria-busy="true" aria-label="Loading requests">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-200/60" />
                    ))}
                </div>
            ) : data.rows.length === 0 ? (
                <section className={`${cardClass} flex flex-col items-center px-6 py-14 text-center`}>
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBF3FE] text-[#040D35]">
                        <RotateCcw size={20} />
                    </span>
                    <p className="mt-4 text-sm font-semibold text-slate-900">
                        {filtered ? "Nothing matches this search" : view === "open" ? "No open requests" : view === "refund_owed" ? "No refunds owed" : "No return or refund requests yet"}
                    </p>
                    <p className="mt-1 max-w-sm text-sm text-slate-500">
                        {filtered ? "Try another type or search." : "When a member asks to return something or get money back, record it here so the decision and refund are kept with the order."}
                    </p>
                </section>
            ) : (
                <section className={`${cardClass} overflow-hidden ${loading ? "opacity-60" : ""}`}>
                    <ul className="divide-y divide-slate-100">
                        {data.rows.map((row) => (
                            <li key={row.id}>
                                <button
                                    type="button"
                                    onClick={() => openDetail(row.id)}
                                    className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3.5 text-left transition-colors hover:bg-[#F6F8FB] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1864E8] sm:px-5 lg:grid-cols-[150px_minmax(0,1fr)_150px_120px_120px]"
                                >
                                    <span className="col-start-1 row-start-1 min-w-0 lg:col-start-auto lg:row-start-auto">
                                        <span className="block font-mono text-[13px] font-semibold text-slate-950">{row.reference}</span>
                                        <span className="block text-xs text-slate-500">{when(row.created_at)}</span>
                                    </span>
                                    <span className="col-span-2 row-start-2 min-w-0 lg:col-span-1 lg:row-start-auto">
                                        <span className="block truncate text-sm text-slate-800">
                                            {row.kind_label} for <span className="font-mono text-[13px]">{row.transaction_reference}</span>
                                        </span>
                                        <span className="block truncate text-xs text-slate-500">
                                            {[row.member ? `${row.member.name} (${row.member.ref})` : "Walk-in", row.location?.label].filter(Boolean).join(", ")}
                                        </span>
                                    </span>
                                    <span className="col-start-2 row-start-1 justify-self-end lg:col-start-auto lg:row-start-auto lg:justify-self-start">
                                        <Pill status={row.status}>{row.status_label}</Pill>
                                    </span>
                                    <span className="col-span-2 text-sm font-semibold tabular-nums text-slate-950 lg:col-span-1 lg:text-right">{row.requested > 0 ? tzs(row.requested) : "No refund"}</span>
                                    <span className="hidden lg:block">{row.refund_status !== "not_due" && <Pill status={row.refund_status}>{REFUND[row.refund_status]}</Pill>}</span>
                                </button>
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

            {open && <ReturnDetail detail={open} onClose={() => setOpen(null)} onChanged={refreshed} />}
            {recording && (
                <RecordReturnDialog
                    onClose={() => setRecording(false)}
                    onCreated={(detail) => {
                        setRecording(false);
                        toast.success(`Request ${detail.reference} recorded`);
                        refreshed(detail);
                    }}
                />
            )}
        </div>
    );
}

function ReturnDetail({ detail, onClose, onChanged }) {
    const [busy, setBusy] = useState(null);
    const [noteFor, setNoteFor] = useState(null);
    const [note, setNote] = useState("");
    const [refunding, setRefunding] = useState(false);

    const post = async (url, body, label) => {
        setBusy(label);
        try {
            const { data } = await window.axios.post(url, body);
            onChanged(data);
            setNoteFor(null);
            setNote("");
            setRefunding(false);
            if (label === "refund") toast.success("Refund recorded");
        } catch (e) {
            toast.error(firstError(e));
        } finally {
            setBusy(null);
        }
    };
    const move = (next) => {
        if (next.needs_note && noteFor?.status !== next.status) {
            setNoteFor(next);
            return;
        }
        post(`/partner/returns/${detail.id}/status`, { status: next.status, note: note || null, version: detail.version }, next.status);
    };

    const facts = [
        ["Member", detail.member ? `${detail.member.name} (${detail.member.ref})` : "Walk-in"],
        [detail.transaction.type === "service_booking" ? "Booking" : "Order", detail.transaction.reference],
        ["Branch", detail.location?.label || "Any branch"],
        ["Recorded", when(detail.created_at)],
        ["Refund asked for", detail.requested > 0 ? tzs(detail.requested) : "None"],
        ["Paid on the order", tzs(detail.transaction.received)],
    ];

    return (
        <Dialog title={detail.reference} description={`${detail.kind_label}, ${detail.status_label}`} onClose={onClose}>
            <div className="flex flex-wrap items-center gap-2">
                <Pill status={detail.status}>{detail.status_label}</Pill>
                {detail.refund_status !== "not_due" && <Pill status={detail.refund_status}>{REFUND[detail.refund_status]}</Pill>}
            </div>

            <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                {facts.map(([label, value]) => (
                    <div key={label} className="min-w-0">
                        <dt className="text-xs text-slate-500">{label}</dt>
                        <dd className="mt-0.5 break-words font-medium text-slate-900">{value}</dd>
                    </div>
                ))}
            </dl>

            <section className="mt-5">
                <h3 className="text-sm font-semibold text-slate-950">What the member asked</h3>
                <p className="mt-1.5 whitespace-pre-line rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">{detail.reason}</p>
            </section>

            {detail.items.length > 0 && (
                <table className="mt-5 w-full text-sm">
                    <thead>
                        <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                            <th className="py-2 font-medium">Item returned</th>
                            <th className="py-2 text-right font-medium">Qty</th>
                            <th className="py-2 text-right font-medium">Price</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {detail.items.map((item, i) => (
                            <tr key={i}>
                                <td className="py-2 pr-2 text-slate-900">{item.name}</td>
                                <td className="py-2 text-right tabular-nums">{item.quantity}</td>
                                <td className="py-2 text-right tabular-nums">{tzs(item.unit_price)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}

            {detail.decision_note && (
                <section className="mt-5">
                    <h3 className="text-sm font-semibold text-slate-950">Your decision</h3>
                    <p className="mt-1.5 whitespace-pre-line text-sm text-slate-700">{detail.decision_note}</p>
                </section>
            )}

            {detail.refund_status === "paid" && (
                <p className="mt-5 rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-700">
                    <span className="font-semibold tabular-nums text-slate-950">{tzs(detail.refund)}</span> refunded by {METHOD_LABEL[detail.refund_method]?.toLowerCase()}
                    {detail.refund_reference && <>, ref {detail.refund_reference}</>}, {when(detail.refunded_at)}
                </p>
            )}

            {(detail.next.length > 0 || detail.can.record_refund) && (
                <section className="mt-6 space-y-3 border-t border-slate-200 pt-5">
                    {noteFor && (
                        <Field id="ret-note" label={noteFor.status === "rejected" ? "Why are you rejecting it?" : "What do you need from the member?"}>
                            <textarea id="ret-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} data-autofocus />
                        </Field>
                    )}
                    {refunding ? (
                        <RefundForm detail={detail} busy={busy} onSubmit={(body) => post(`/partner/returns/${detail.id}/refund`, { ...body, version: detail.version }, "refund")} onCancel={() => setRefunding(false)} />
                    ) : (
                        <div className="flex flex-wrap gap-2">
                            {detail.can.record_refund && (
                                <button type="button" onClick={() => setRefunding(true)} className={primaryButton}>
                                    Record refund
                                </button>
                            )}
                            {detail.next.map((next) => (
                                <button key={next.status} type="button" disabled={Boolean(busy)} onClick={() => move(next)} className={next.primary ? primaryButton : secondaryButton}>
                                    {busy === next.status && <Loader2 size={15} className="animate-spin" />}
                                    {noteFor?.status === next.status ? `Confirm: ${next.label.toLowerCase()}` : next.label}
                                </button>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {detail.history.length > 0 && (
                <section className="mt-6">
                    <h3 className="text-sm font-semibold text-slate-950">History</h3>
                    <ol className="mt-2 space-y-2.5 border-l border-slate-200 pl-4">
                        {detail.history.map((h, i) => (
                            <li key={i} className="relative text-sm">
                                <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-[#1864E8]" aria-hidden="true" />
                                <span className="block text-slate-900">{h.label}</span>
                                {h.note && <span className="block text-slate-600">{h.note}</span>}
                                <span className="block text-xs text-slate-500">{[when(h.at), h.actor].filter(Boolean).join(", ")}</span>
                            </li>
                        ))}
                    </ol>
                </section>
            )}
        </Dialog>
    );
}

function RefundForm({ detail, busy, onSubmit, onCancel }) {
    const [form, setForm] = useState({ method: "mobile_money", amount: String(detail.requested), reference: "" });
    return (
        <form
            className="space-y-3 rounded-xl border border-slate-200 p-4"
            onSubmit={(e) => {
                e.preventDefault();
                onSubmit({ method: form.method, amount: Number(form.amount), reference: form.reference || null });
            }}
        >
            <div className="grid gap-3 sm:grid-cols-2">
                <Field id="refund-method" label="Refunded by">
                    <Select id="refund-method" value={form.method} onChange={(method) => setForm((f) => ({ ...f, method }))} options={PAYMENT_METHODS} />
                </Field>
                <Field id="refund-amount" label="Amount refunded (TZS)" hint={`Up to the ${tzs(detail.requested)} approved.`}>
                    <input id="refund-amount" inputMode="numeric" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value.replace(/\D/g, "") }))} className={inputClass} />
                </Field>
                <Field id="refund-ref" label="Reference" optional wide hint="The mobile money or bank transaction ID, or a receipt number.">
                    <input id="refund-ref" value={form.reference} maxLength={80} onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))} className={inputClass} />
                </Field>
            </div>
            <div className="flex gap-2">
                <button type="submit" disabled={!Number(form.amount) || Boolean(busy)} className={primaryButton}>
                    {busy === "refund" && <Loader2 size={15} className="animate-spin" />} Record refund
                </button>
                <button type="button" onClick={onCancel} className={secondaryButton}>
                    Cancel
                </button>
            </div>
        </form>
    );
}

/**
 * Record a request a member made in person, by phone or message. Starts from the order or booking
 * reference (or a transaction already chosen, from its own detail).
 */
export function RecordReturnDialog({ transactionId = null, onClose, onCreated }) {
    const [reference, setReference] = useState("");
    const [options, setOptions] = useState(null);
    const [finding, setFinding] = useState(false);
    const [findError, setFindError] = useState(null);
    const [form, setForm] = useState({ kind: "", reason: "", amount: "0", items: {} });
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const loadOptions = useCallback(async (id) => {
        try {
            const { data } = await window.axios.get(`/partner/returns/options/${id}`);
            setOptions(data);
            setForm((f) => ({ ...f, kind: data.kinds[0] }));
        } catch (e) {
            setFindError(firstError(e));
        }
    }, []);

    useEffect(() => {
        if (transactionId) loadOptions(transactionId);
    }, [transactionId, loadOptions]);

    const find = async (e) => {
        e.preventDefault();
        setFinding(true);
        setFindError(null);
        try {
            const { data } = await window.axios.get("/partner/transactions", { params: { q: reference.trim() } });
            const match = data.rows.find((r) => r.reference.toLowerCase() === reference.trim().toLowerCase());
            if (!match) setFindError("No order or booking has that reference. Check it on the receipt.");
            else await loadOptions(match.id);
        } catch (err) {
            setFindError(firstError(err));
        } finally {
            setFinding(false);
        }
    };

    const submit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setErrors({});
        try {
            const items = Object.entries(form.items).filter(([, q]) => Number(q) > 0).map(([order_item_id, quantity]) => ({ order_item_id: Number(order_item_id), quantity: Number(quantity) }));
            const { data } = await window.axios.post("/partner/returns", {
                transaction_id: options.transaction.id,
                kind: form.kind,
                reason: form.reason,
                amount: Number(form.amount) || 0,
                items: form.kind === "product_return" ? items : [],
            });
            onCreated(data);
        } catch (err) {
            const fieldErrors = err?.response?.data?.errors;
            if (fieldErrors) setErrors(Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [k.split(".")[0], v[0]])));
            else toast.error(firstError(err));
        } finally {
            setSaving(false);
        }
    };

    const footer = options && !options.open && (
        <>
            <button type="button" onClick={onClose} className={secondaryButton}>
                Cancel
            </button>
            <button type="submit" form="return-form" disabled={saving} className={primaryButton}>
                {saving && <Loader2 size={15} className="animate-spin" />} Record request
            </button>
        </>
    );

    return (
        <Dialog title="Record a return or refund request" info="Use this when a member asks in person, by phone or by message. The request is kept with the order or booking, with every decision and refund." onClose={onClose} footer={footer}>
            {!options ? (
                transactionId && !findError ? (
                    <div className="flex justify-center py-8" aria-busy="true">
                        <Loader2 size={20} className="animate-spin text-slate-400" />
                    </div>
                ) : (
                    <form onSubmit={find} className="space-y-3">
                        <Field id="ret-ref" label="Order or booking reference" error={findError}>
                            <input id="ret-ref" value={reference} onChange={(e) => setReference(e.target.value.toUpperCase())} placeholder="ORD-7KQ2M9XA" className={`${inputClass} font-mono`} data-autofocus />
                        </Field>
                        <button type="submit" disabled={reference.trim().length < 5 || finding} className={primaryButton}>
                            {finding && <Loader2 size={15} className="animate-spin" />} Find it
                        </button>
                    </form>
                )
            ) : options.open ? (
                <p className="rounded-lg bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
                    {options.open} is still open for {options.transaction.reference}. Decide it before recording another request.
                </p>
            ) : (
                <form id="return-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2 flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm">
                        <span className="font-mono font-semibold text-slate-950">{options.transaction.reference}</span>
                        <span className="text-slate-600">Paid {tzs(options.transaction.received)}</span>
                    </div>
                    <Field id="ret-kind-new" label="Request" error={errors.kind}>
                        <Select id="ret-kind-new" value={form.kind} onChange={(kind) => setForm((f) => ({ ...f, kind }))} options={options.kinds.map((k) => [k, KINDS[k]])} />
                    </Field>
                    <Field id="ret-amount" label="Refund asked for (TZS)" error={errors.amount} hint="Enter 0 for an exchange or a cancellation with nothing to pay back.">
                        <input id="ret-amount" inputMode="numeric" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value.replace(/\D/g, "") }))} className={inputClass} />
                    </Field>
                    {form.kind === "product_return" && (
                        <fieldset className="sm:col-span-2">
                            <legend className="text-sm font-medium text-slate-900">What is coming back</legend>
                            <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                                {options.items.map((item) => (
                                    <li key={item.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                                        <label htmlFor={`ret-item-${item.id}`} className="min-w-0">
                                            <span className="block text-slate-900">{item.name}</span>
                                            <span className="block text-xs text-slate-500">
                                                {item.returnable} of {item.quantity} can be returned
                                            </span>
                                        </label>
                                        <input
                                            id={`ret-item-${item.id}`}
                                            inputMode="numeric"
                                            disabled={item.returnable === 0}
                                            value={form.items[item.id] ?? ""}
                                            placeholder="0"
                                            onChange={(e) => {
                                                const q = Math.min(item.returnable, Number(e.target.value.replace(/\D/g, "")) || 0);
                                                setForm((f) => ({ ...f, items: { ...f.items, [item.id]: q ? String(q) : "" } }));
                                            }}
                                            className={`${inputClass} w-20 text-right`}
                                        />
                                    </li>
                                ))}
                            </ul>
                            {errors.items && <p className="mt-1.5 text-sm text-rose-700">{errors.items}</p>}
                        </fieldset>
                    )}
                    <Field id="ret-reason" label="What the member said" wide error={errors.reason || errors.transaction_id}>
                        <textarea id="ret-reason" rows={3} value={form.reason} maxLength={2000} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} className={inputClass} />
                    </Field>
                </form>
            )}
        </Dialog>
    );
}
