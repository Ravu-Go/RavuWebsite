import { ChevronLeft, ChevronRight, CircleAlert, Search, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import InfoTip from "../InfoTip";
import Select from "../Select";
import { cardClass, Dialog, inputClass, secondaryButton, tzs } from "./portalUi";
import { firstError, Pill, when } from "./workspaceUi";

const SEGMENTS = [
    { id: "all", label: "All customers" },
    { id: "returning", label: "Returning" },
    { id: "new", label: "New this month" },
    { id: "lapsed", label: "Not seen in 90 days" },
];
const TYPE_LABEL = { product_order: "Order", service_booking: "Booking" };
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Dar_es_Salaam" });
const date = (iso) => (iso ? day.format(new Date(iso)) : "");

/**
 * Customers: the RAVU members who bought, booked or used a benefit here, built from those records.
 * Short names and Member IDs only; no contact details.
 */
export default function Customers() {
    const [segment, setSegment] = useState("all");
    const [q, setQ] = useState("");
    const [sort, setSort] = useState("recent");
    const [page, setPage] = useState(1);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [open, setOpen] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = Object.fromEntries(Object.entries({ segment, q, sort, page }).filter(([, v]) => v !== "" && v != null));
            const { data: result } = await window.axios.get("/partner/customers", { params });
            setData(result);
        } catch (e) {
            setError(firstError(e));
        } finally {
            setLoading(false);
        }
    }, [segment, q, sort, page]);

    useEffect(() => {
        const timer = setTimeout(load, q ? 300 : 0);
        return () => clearTimeout(timer);
    }, [load, q]);

    const openDetail = async (ref) => {
        try {
            const { data: detail } = await window.axios.get(`/partner/customers/${ref}`);
            setOpen(detail);
        } catch (e) {
            toast.error(firstError(e));
        }
    };

    const summary = data?.summary;
    const pages = data ? Math.max(1, Math.ceil(data.total / data.per_page)) : 1;

    return (
        <div className="space-y-5">
            <section className={`${cardClass} p-4 sm:p-6`}>
                <div className="flex items-center gap-2">
                    <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Customers</h2>
                    <InfoTip label="About customers">
                        RAVU members who have ordered, booked or used one of your benefits. Visits count orders and bookings that went ahead plus confirmed
                        benefit uses. Spent with you is the payments you recorded, less refunds. You see a member's first name, initial and Member ID, not
                        their contact details.
                    </InfoTip>
                </div>
                {summary && summary.total > 0 && (
                    <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-slate-100 pt-5 text-sm sm:max-w-lg">
                        {[
                            ["Customers", summary.total],
                            ["Returning", summary.returning],
                            ["New this month", summary.new_30_days],
                        ].map(([label, value]) => (
                            <div key={label}>
                                <dt className="text-xs text-slate-500">{label}</dt>
                                <dd className="mt-0.5 text-xl font-semibold tabular-nums text-slate-950">{value.toLocaleString("en-GB")}</dd>
                            </div>
                        ))}
                    </dl>
                )}
                <div role="tablist" aria-label="Customer groups" className="-mx-4 mt-5 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
                    {SEGMENTS.map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            role="tab"
                            aria-selected={segment === s.id}
                            onClick={(e) => {
                                setSegment(s.id);
                                setPage(1);
                                e.currentTarget.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
                            }}
                            className={`inline-flex min-h-[44px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-4 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] ${
                                segment === s.id ? "bg-[#EBF3FE] font-semibold text-[#040D35]" : "font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                            }`}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>
            </section>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                <label className="relative block">
                    <span className="sr-only">Search by name or Member ID</span>
                    <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="search"
                        value={q}
                        onChange={(e) => {
                            setQ(e.target.value);
                            setPage(1);
                        }}
                        placeholder="Name or Member ID"
                        className={`${inputClass} border-transparent bg-slate-100 pl-11 focus:bg-white`}
                    />
                </label>
                <Select
                    id="cust-sort"
                    aria-label="Sort"
                    size="sm"
                    className="sm:w-48"
                    value={sort}
                    onChange={(v) => {
                        setSort(v);
                        setPage(1);
                    }}
                    options={[
                        ["recent", "Most recent visit"],
                        ["spent", "Most spent"],
                        ["visits", "Most visits"],
                    ]}
                />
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
                <div className="space-y-2" aria-busy="true" aria-label="Loading customers">
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-200/60" />
                    ))}
                </div>
            ) : data.rows.length === 0 ? (
                <section className={`${cardClass} flex flex-col items-center px-6 py-14 text-center`}>
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBF3FE] text-[#040D35]">
                        <Users size={20} />
                    </span>
                    <p className="mt-4 text-sm font-semibold text-slate-900">{q || segment !== "all" ? "No customers match" : "No customers yet"}</p>
                    <p className="mt-1 max-w-sm text-sm text-slate-500">
                        {q || segment !== "all" ? "Try another group or search." : "Members appear here once they order, book or use one of your benefits with their Member ID."}
                    </p>
                </section>
            ) : (
                <section className={`${cardClass} overflow-hidden ${loading ? "opacity-60" : ""}`}>
                    <div className="hidden grid-cols-[minmax(0,1fr)_110px_150px_160px] gap-4 border-b border-slate-100 px-5 py-2.5 text-xs font-medium text-slate-500 lg:grid">
                        <span>Customer</span>
                        <span className="text-right">Visits</span>
                        <span className="text-right">Spent with you</span>
                        <span>Last visit</span>
                    </div>
                    <ul className="divide-y divide-slate-100">
                        {data.rows.map((c) => (
                            <li key={c.ref}>
                                <button
                                    type="button"
                                    onClick={() => openDetail(c.ref)}
                                    className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3.5 text-left transition-colors hover:bg-[#F6F8FB] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1864E8] sm:px-5 lg:grid-cols-[minmax(0,1fr)_110px_150px_160px]"
                                >
                                    <span className="flex min-w-0 items-center gap-3">
                                        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EBF3FE] text-sm font-semibold text-[#040D35]">
                                            {c.name.charAt(0)}
                                        </span>
                                        <span className="min-w-0">
                                            <span className="block truncate text-sm font-semibold text-slate-950">{c.name}</span>
                                            <span className="block truncate text-xs text-slate-500">
                                                {c.ref}
                                                {c.last_branch && `, ${c.last_branch}`}
                                            </span>
                                        </span>
                                    </span>
                                    <span className="text-right text-sm tabular-nums text-slate-700">
                                        {c.visits} {c.visits === 1 ? "visit" : "visits"}
                                    </span>
                                    <span className="hidden text-right text-sm font-semibold tabular-nums text-slate-950 lg:block">{tzs(c.spent)}</span>
                                    <span className="hidden text-sm text-slate-600 lg:block">{date(c.last_at)}</span>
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

            {open && <CustomerDetail customer={open} onClose={() => setOpen(null)} />}
        </div>
    );
}

function CustomerDetail({ customer, onClose }) {
    const stats = [
        ["Orders", customer.orders],
        ["Bookings", customer.bookings],
        ["Benefit uses", customer.redemptions],
        ["Spent with you", tzs(customer.spent)],
        ["Saved with RAVU", tzs(customer.saved)],
        ["Customer since", date(customer.first_at)],
    ];

    return (
        <Dialog title={customer.name} description={customer.ref} onClose={onClose}>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
                {stats.map(([label, value]) => (
                    <div key={label}>
                        <dt className="text-xs text-slate-500">{label}</dt>
                        <dd className="mt-0.5 font-semibold tabular-nums text-slate-950">{value}</dd>
                    </div>
                ))}
            </dl>

            <section className="mt-6">
                <h3 className="text-sm font-semibold text-slate-950">Orders and bookings</h3>
                {customer.history.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">Only benefit uses so far.</p>
                ) : (
                    <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {customer.history.map((t) => (
                            <li key={t.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                                <span className="min-w-0">
                                    <span className="block font-mono text-[13px] font-semibold text-slate-950">{t.reference}</span>
                                    <span className="block text-xs text-slate-500">{[TYPE_LABEL[t.type], when(t.at), t.location].filter(Boolean).join(", ")}</span>
                                </span>
                                <span className="flex shrink-0 items-center gap-3">
                                    <span className="hidden tabular-nums text-slate-700 sm:inline">{tzs(t.total)}</span>
                                    <Pill status={t.status} label={t.status_label} />
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </Dialog>
    );
}
