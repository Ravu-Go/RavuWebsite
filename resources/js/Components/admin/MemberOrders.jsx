import { ChevronLeft, ChevronRight, Info, Search, Smartphone } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import InfoTip from "../InfoTip";
import Select from "../Select";
import { Pill } from "../partner/workspaceUi";

const SOURCES = [
    ["", "All channels"],
    ["member_app", "RAVU app"],
    ["partner", "Partner Dashboard"],
];
const TYPES = [
    ["", "Orders and bookings"],
    ["product_order", "Product orders"],
    ["service_booking", "Service bookings"],
];
const PAYMENT = { unpaid: "Unpaid", partially_paid: "Partly paid", paid: "Paid", refunded: "Refunded", partially_refunded: "Partly refunded" };
const tzs = (n) => `TZS ${Math.round(Number(n) || 0).toLocaleString("en-GB")}`;
const day = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Dar_es_Salaam" }) : "");

/** Whether the client confirmed a delivery with their code. */
function deliveryProof({ status, delivery }) {
    if (delivery.confirmed_at) return `Client's code entered ${day(delivery.confirmed_at)}`;
    if (status === "completed") return "Delivered without a code";
    if (status === "out_for_delivery") return delivery.code_sent_at ? "Waiting for client's code" : "No code sent";
    return "Delivery";
}

/** Where the RAVU driver is with the order, and the shop's money they still hold. */
function DriverLine({ driver }) {
    return (
        <>
            <span className="mt-0.5 block text-[12px] text-slate-500">{[driver.status_label, driver.name].filter(Boolean).join(", ")}</span>
            {driver.owes_shop && (
                <span className={`mt-0.5 block text-[12px] tabular-nums ${driver.disputed ? "font-semibold text-rose-700" : "text-slate-500"}`}>
                    {driver.disputed ? "Payment disputed: " : "Driver owes shop "}
                    {tzs(driver.owes_shop)}
                </span>
            )}
        </>
    );
}

/** Read-only oversight of every partner order and booking, wherever it was placed. */
export default function MemberOrders() {
    const [filters, setFilters] = useState({ source: "", type: "", status: "", q: "" });
    const [page, setPage] = useState(1);
    const [state, setState] = useState({ data: null, error: null, loading: true });

    const load = useCallback(async () => {
        setState((s) => ({ ...s, loading: true, error: null }));
        try {
            const params = Object.fromEntries(Object.entries({ ...filters, q: filters.q.trim(), page }).filter(([, v]) => v !== ""));
            const { data } = await window.axios.get("/super-admin/orders", { params });
            setState({ data, error: null, loading: false });
        } catch {
            setState((s) => ({ ...s, error: "Orders could not be loaded. Try again.", loading: false }));
        }
    }, [filters, page]);

    useEffect(() => {
        const timer = setTimeout(load, filters.q ? 300 : 0);
        return () => clearTimeout(timer);
    }, [load, filters.q]);
    useEffect(() => setPage(1), [filters]);

    const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value }));
    const { data } = state;

    if (data && data.available === false) {
        return (
            <p className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
                <Info size={16} className="mt-0.5 shrink-0 text-slate-400" />
                Orders appear once the RAVU app's database has the partner orders tables (RAVU API update "partner transactions").
            </p>
        );
    }

    const pages = data ? Math.max(1, Math.ceil(data.total / data.per_page)) : 1;

    return (
        <div className={`space-y-5 ${state.loading && data ? "opacity-60" : ""}`} aria-busy={state.loading}>
            <div className="flex flex-wrap items-center gap-2">
                <label className="relative w-full sm:w-64">
                    <span className="sr-only">Search orders</span>
                    <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input
                        type="search"
                        value={filters.q}
                        maxLength={80}
                        onChange={(e) => set("q")(e.target.value)}
                        placeholder="Reference, business or Member ID"
                        className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[13px] focus:border-[#040D35] focus:outline-none focus:ring-4 focus:ring-[#040D35]/10"
                    />
                </label>
                <Select id="admin-orders-source" aria-label="Channel" size="sm" className="sm:w-44" value={filters.source} onChange={set("source")} options={SOURCES} />
                <Select id="admin-orders-type" aria-label="Type" size="sm" className="sm:w-48" value={filters.type} onChange={set("type")} options={TYPES} />
                <Select
                    id="admin-orders-status"
                    aria-label="Status"
                    size="sm"
                    className="sm:w-48"
                    value={filters.status}
                    onChange={set("status")}
                    options={[["", "Any status"], ...Object.entries(data?.statuses || {})]}
                />
            </div>

            <section className="rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                <header className="border-b border-slate-100 px-4 py-3.5 sm:px-5">
                    <h3 className="flex items-center gap-1.5 text-[14px] font-semibold tracking-tight text-slate-900">
                        Partner orders and bookings
                        <InfoTip label="About partner orders">
                            Every order and booking across all partners: those members placed in the RAVU app and those businesses recorded in the Partner Dashboard. Read-only here: each
                            business works its own orders in the Partner Dashboard. Amounts are in TZS; times are Tanzania time.
                        </InfoTip>
                    </h3>
                    {data && (
                        <p className="mt-0.5 text-[12.5px] text-slate-500">
                            {data.total} {data.total === 1 ? "order" : "orders"} shown. {data.counts.member_app} from the RAVU app, {data.counts.partner} recorded by partners in total.
                        </p>
                    )}
                </header>

                {state.error ? (
                    <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
                        <p className="text-sm text-slate-700">{state.error}</p>
                        <button type="button" onClick={load} className="rounded-xl border border-slate-200 px-3 py-1.5 text-[13px] font-semibold text-slate-700 hover:bg-slate-50">
                            Try again
                        </button>
                    </div>
                ) : !data ? (
                    <div className="space-y-2 p-5">
                        {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="h-12 animate-pulse rounded bg-slate-50" />
                        ))}
                    </div>
                ) : data.rows.length === 0 ? (
                    <p className="px-5 py-12 text-center text-sm text-slate-500">{Object.values(filters).some(Boolean) ? "No orders match these filters." : "No partner orders yet."}</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[860px] table-fixed text-left text-[13px]">
                            <thead className="border-b border-slate-100 text-[12px] font-medium text-slate-500">
                                <tr>
                                    <th className="w-[170px] px-5 py-2.5 font-medium">Order</th>
                                    <th className="px-3 py-2.5 font-medium">Business and branch</th>
                                    <th className="w-[140px] px-3 py-2.5 font-medium">Channel</th>
                                    <th className="w-[150px] px-3 py-2.5 font-medium">Status</th>
                                    <th className="w-[130px] px-3 py-2.5 text-right font-medium">Discount</th>
                                    <th className="w-[140px] px-5 py-2.5 text-right font-medium">Total</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {data.rows.map((row) => (
                                    <tr key={row.id}>
                                        <td className="px-5 py-3 align-top">
                                            <span className="block font-mono text-[12.5px] font-semibold text-slate-900">{row.reference}</span>
                                            <span className="block text-[12px] text-slate-500">{day(row.created_at)}</span>
                                        </td>
                                        <td className="px-3 py-3 align-top">
                                            <span className="block truncate font-medium text-slate-800">{row.business || "Unknown business"}</span>
                                            <span className="block truncate text-[12px] text-slate-500">{[row.branch || "No branch", row.member].filter(Boolean).join(", ")}</span>
                                        </td>
                                        <td className="px-3 py-3 align-top">
                                            {row.source === "member_app" ? (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-[#1864E8]/10 px-2 py-0.5 text-[11.5px] font-semibold text-[#1864E8]">
                                                    <Smartphone size={12} aria-hidden="true" />
                                                    RAVU app
                                                </span>
                                            ) : (
                                                <span className="text-slate-600">Partner Dashboard</span>
                                            )}
                                        </td>
                                        <td className="px-3 py-3 align-top">
                                            <Pill status={row.status} label={row.status_label} />
                                            <span className="mt-1 block text-[12px] text-slate-500">{PAYMENT[row.payment_status] || row.payment_status}</span>
                                            {row.delivery && <span className="mt-0.5 block text-[12px] text-slate-500">{deliveryProof(row)}</span>}
                                            {row.delivery?.driver && <DriverLine driver={row.delivery.driver} />}
                                        </td>
                                        <td className="px-3 py-3 text-right align-top tabular-nums text-slate-700">{row.discount ? tzs(row.discount) : "None"}</td>
                                        <td className="px-5 py-3 text-right align-top">
                                            <span className="block font-semibold tabular-nums text-slate-900">{tzs(row.total)}</span>
                                            {row.discount > 0 && <span className="block text-[12px] tabular-nums text-slate-500 line-through">{tzs(row.gross)}</span>}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {data && pages > 1 && (
                    <footer className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-[12.5px] text-slate-500">
                        <span>
                            Page {page} of {pages}
                        </span>
                        <span className="flex gap-1">
                            <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg p-1.5 hover:bg-slate-50 disabled:opacity-40">
                                <ChevronLeft size={16} />
                            </button>
                            <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg p-1.5 hover:bg-slate-50 disabled:opacity-40">
                                <ChevronRight size={16} />
                            </button>
                        </span>
                    </footer>
                )}
            </section>
        </div>
    );
}
