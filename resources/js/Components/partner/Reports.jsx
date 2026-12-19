import { CircleAlert } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import InfoTip from "../InfoTip";
import Select from "../Select";
import { cardClass, inputClass, secondaryButton, tzs } from "./portalUi";
import { firstError } from "./workspaceUi";

const TZ = "Africa/Dar_es_Salaam";
const iso = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const shift = (days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return iso(d);
};
const PERIODS = [
    ["7", "Last 7 days"],
    ["30", "Last 30 days"],
    ["90", "Last 90 days"],
    ["month", "This month"],
    ["last_month", "Last month"],
    ["custom", "Custom dates"],
];
function range(period, custom) {
    const today = iso(new Date());
    const [y, m] = today.split("-").map(Number);
    if (period === "month") return { from: `${today.slice(0, 7)}-01`, to: today };
    if (period === "last_month") {
        const first = new Date(Date.UTC(y, m - 2, 1));
        const last = new Date(Date.UTC(y, m - 1, 0));
        return { from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) };
    }
    if (period === "custom") return custom;
    return { from: shift(-(Number(period) - 1)), to: today };
}
const fmtDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const pretty = (d) => fmtDay.format(new Date(`${d}T00:00:00Z`));
const count = (n) => Number(n || 0).toLocaleString("en-GB");

/**
 * Reports: what happened over a period, from real orders, bookings, payments, returns, reviews and
 * benefit redemptions. Every figure says how it is worked out; orders, bookings and redemptions are
 * never added into one number.
 */
export default function Reports() {
    const [period, setPeriod] = useState("30");
    const [custom, setCustom] = useState(() => ({ from: shift(-29), to: iso(new Date()) }));
    const [location, setLocation] = useState("");
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = { ...range(period, custom), ...(location ? { location_id: location } : {}) };
            const { data: result } = await window.axios.get("/partner/reports", { params });
            setData(result);
        } catch (e) {
            setError(firstError(e));
        } finally {
            setLoading(false);
        }
    }, [period, custom, location]);

    useEffect(() => {
        load();
    }, [load]);

    const branches = data?.branches || [];

    return (
        <div className="space-y-5">
            <section className={`${cardClass} p-4 sm:p-6`}>
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Reports</h2>
                            <InfoTip label="How reports are worked out">
                                Built only from what is recorded in the portal. Orders and bookings count from the day they were placed; rejected, declined, cancelled,
                                failed and no-show ones are left out of every amount. Benefit redemptions are shown on their own and never added to order value.
                            </InfoTip>
                        </div>
                        {data && (
                            <p className="mt-1 text-sm text-slate-500">
                                {pretty(data.period.from)} to {pretty(data.period.to)}
                                {data.period.location_id ? `, ${branches.find((b) => b.id === data.period.location_id)?.label}` : branches.length > 1 ? ", all branches" : ""}
                            </p>
                        )}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 lg:flex lg:items-center">
                        <div className="lg:w-44">
                            <Select id="report-period" value={period} onChange={setPeriod} options={PERIODS} aria-label="Period" />
                        </div>
                        {branches.length > 1 && (
                            <div className="lg:w-48">
                                <Select id="report-branch" value={location} onChange={setLocation} options={[["", "All branches"], ...branches.map((b) => [String(b.id), b.label])]} aria-label="Branch" />
                            </div>
                        )}
                    </div>
                </div>
                {period === "custom" && (
                    <div className="mt-4 grid max-w-md grid-cols-2 gap-3">
                        <label className="text-sm font-medium text-slate-900">
                            From
                            <input type="date" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))} className={`${inputClass} mt-1.5`} />
                        </label>
                        <label className="text-sm font-medium text-slate-900">
                            To
                            <input type="date" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))} className={`${inputClass} mt-1.5`} />
                        </label>
                    </div>
                )}
            </section>

            {error ? (
                <section className={`${cardClass} flex flex-col items-center gap-3 px-6 py-10 text-center`}>
                    <CircleAlert size={20} className="text-rose-600" />
                    <p className="text-sm text-slate-700">{error}</p>
                    <button type="button" onClick={load} className={secondaryButton}>
                        Try again
                    </button>
                </section>
            ) : !data ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true" aria-label="Loading report">
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200/60" />
                    ))}
                </div>
            ) : (
                <div className={`space-y-5 transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
                    <Money money={data.money} />

                    <div className="grid gap-5 lg:grid-cols-2">
                        <Activity title="Orders" info="Product orders placed in the period. Value counts orders that were not closed without a sale." stats={data.orders} />
                        <Activity title="Bookings" info="Service bookings placed in the period. Value counts bookings that were not closed without a sale." stats={data.bookings} />
                    </div>

                    <div className="grid gap-5 lg:grid-cols-2">
                        <Ranked
                            title="Products"
                            info="Products on counted orders placed in the period, by value. Up to ten."
                            empty="No product orders in this period."
                            columns={["Sold", "Value"]}
                            rows={data.products.map((p) => [p.name, count(p.quantity), tzs(p.value)])}
                        />
                        <Ranked
                            title="Services"
                            info="Services on counted bookings placed in the period, by number of bookings. Up to ten."
                            empty="No service bookings in this period."
                            columns={["Booked", "Done", "Value"]}
                            rows={data.services.map((s) => [s.name, count(s.bookings), count(s.completed), tzs(s.value)])}
                        />
                    </div>

                    <div className="grid gap-5 lg:grid-cols-2">
                        <Methods rows={data.payments_by_method} />
                        {data.by_branch.length > 0 && (
                            <Ranked
                                title="Branches"
                                info="Counted orders and bookings placed at each branch, their value, and payments recorded on them."
                                empty="No branches yet."
                                columns={["Orders", "Bookings", "Value", "Paid"]}
                                rows={data.by_branch.map((b) => [b.label, count(b.orders), count(b.bookings), tzs(b.value), tzs(b.paid)])}
                            />
                        )}
                    </div>

                    <div className="grid gap-5 md:grid-cols-3">
                        {data.returns && (
                            <Small
                                title="Returns and refunds"
                                info="Return and refund requests raised in the period. Refunds paid are in the money figures above."
                                lead={count(data.returns.requests)}
                                leadLabel={data.returns.requests === 1 ? "request" : "requests"}
                                lines={[
                                    ["Approved", count(data.returns.approved)],
                                    ["Rejected", count(data.returns.rejected)],
                                    ["Still open", count(data.returns.open)],
                                ]}
                            />
                        )}
                        {data.reviews && (
                            <Small
                                title="Reviews"
                                info="Published reviews left in the period, their average rating, and how many you answered."
                                lead={data.reviews.average != null ? `${data.reviews.average.toFixed(1)} / 5` : "None yet"}
                                leadLabel={data.reviews.average != null ? "average" : ""}
                                lines={[
                                    ["Reviews", count(data.reviews.count)],
                                    ["Answered", count(data.reviews.answered)],
                                ]}
                            />
                        )}
                        {data.redemptions && (
                            <Small
                                title="Benefit redemptions"
                                info="RAVU member benefits confirmed in the period. The bill is what members paid you after the discount. Shown apart from orders and bookings."
                                lead={count(data.redemptions.count)}
                                leadLabel={data.redemptions.count === 1 ? "redemption" : "redemptions"}
                                lines={[
                                    ["Bills paid", tzs(data.redemptions.paid)],
                                    ["Members saved", tzs(data.redemptions.saved)],
                                ]}
                            />
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

function Money({ money }) {
    const main = [
        ["Order value", money.value, "What members were charged, after discounts, on counted orders and bookings placed in the period."],
        ["Payments recorded", money.paid, "Money recorded as received on orders and bookings placed in the period. Voided entries are left out. Accepting or completing an order does not count as paid."],
        ["Outstanding", money.outstanding, "Order value not yet recorded as received, worked out per order and never below zero."],
        ["Refunds paid", money.refunds, "Refunds recorded as paid to members in the period."],
    ];
    return (
        <section className={`${cardClass} overflow-hidden`} aria-label="Money">
            <dl className="grid divide-slate-100 sm:grid-cols-2 sm:divide-x lg:grid-cols-4">
                {main.map(([label, value, info], i) => (
                    <div key={label} className={`px-5 py-4 ${i > 0 ? "border-t border-slate-100 sm:border-t-0" : ""} ${i === 2 ? "sm:border-t lg:border-t-0" : ""} ${i === 3 ? "sm:border-t lg:border-t-0" : ""}`}>
                        <dt className="flex items-center gap-1.5 text-sm text-slate-500">
                            {label}
                            <InfoTip label={`About ${label.toLowerCase()}`}>{info}</InfoTip>
                        </dt>
                        <dd className={`mt-1.5 text-2xl font-semibold tabular-nums tracking-tight ${label === "Outstanding" && value > 0 ? "text-amber-800" : "text-slate-950"}`}>{tzs(value)}</dd>
                    </div>
                ))}
            </dl>
            <dl className="flex flex-wrap gap-x-8 gap-y-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-sm">
                <div className="flex items-center gap-2">
                    <dt className="text-slate-500">Before discounts</dt>
                    <dd className="font-medium tabular-nums text-slate-900">{tzs(money.gross)}</dd>
                </div>
                <div className="flex items-center gap-2">
                    <dt className="text-slate-500">Discounts given</dt>
                    <dd className="font-medium tabular-nums text-slate-900">{tzs(money.discounts)}</dd>
                </div>
                <div className="flex items-center gap-2">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                        Kept after refunds
                        <InfoTip label="About kept after refunds">Payments recorded less refunds paid, for the period.</InfoTip>
                    </dt>
                    <dd className="font-medium tabular-nums text-slate-900">{tzs(money.net_received)}</dd>
                </div>
            </dl>
        </section>
    );
}

function CardHead({ title, info }) {
    return (
        <div className="flex items-center gap-1.5">
            <h3 className="text-base font-semibold text-slate-950">{title}</h3>
            <InfoTip label={`About ${title.toLowerCase()}`}>{info}</InfoTip>
        </div>
    );
}

function Activity({ title, info, stats }) {
    const parts = [
        ["Completed", stats.completed, "bg-[#040D35]"],
        ["Open", stats.open, "bg-[#1864E8]"],
        ["Closed without a sale", stats.closed, "bg-slate-300"],
    ];
    return (
        <section className={`${cardClass} p-5`}>
            <div className="flex items-start justify-between gap-3">
                <CardHead title={title} info={info} />
                <p className="text-right text-sm text-slate-500">
                    <span className="block text-2xl font-semibold tabular-nums text-slate-950">{count(stats.placed)}</span>placed
                </p>
            </div>
            {stats.placed > 0 ? (
                <>
                    <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={parts.map(([l, n]) => `${l}: ${n}`).join(", ")}>
                        {parts.map(([label, n, color]) => n > 0 && <span key={label} className={color} style={{ width: `${(n / stats.placed) * 100}%` }} />)}
                    </div>
                    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                        {parts.map(([label, n, color]) => (
                            <li key={label} className="flex items-center gap-2 text-slate-600">
                                <span aria-hidden="true" className={`h-2 w-2 rounded-full ${color}`} />
                                {label} <span className="font-medium tabular-nums text-slate-900">{count(n)}</span>
                            </li>
                        ))}
                    </ul>
                    <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm">
                        <div>
                            <dt className="text-slate-500">Value</dt>
                            <dd className="mt-0.5 font-semibold tabular-nums text-slate-950">{tzs(stats.value)}</dd>
                        </div>
                        <div>
                            <dt className="text-slate-500">Of which completed</dt>
                            <dd className="mt-0.5 font-semibold tabular-nums text-slate-950">{tzs(stats.completed_value)}</dd>
                        </div>
                    </dl>
                </>
            ) : (
                <p className="mt-4 text-sm text-slate-500">Nothing placed in this period.</p>
            )}
        </section>
    );
}

function Ranked({ title, info, empty, columns, rows }) {
    return (
        <section className={`${cardClass} overflow-hidden`}>
            <div className="px-5 pt-5">
                <CardHead title={title} info={info} />
            </div>
            {rows.length === 0 ? (
                <p className="px-5 pb-5 pt-3 text-sm text-slate-500">{empty}</p>
            ) : (
                <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-y border-slate-100 bg-slate-50/60 text-left text-xs font-medium text-slate-500">
                                <th scope="col" className="px-5 py-2 font-medium">
                                    Name
                                </th>
                                {columns.map((c) => (
                                    <th key={c} scope="col" className="px-3 py-2 text-right font-medium last:pr-5">
                                        {c}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.map(([name, ...cells], i) => (
                                <tr key={`${name}-${i}`}>
                                    <th scope="row" className="px-5 py-2.5 text-left font-medium text-slate-900">
                                        {name}
                                    </th>
                                    {cells.map((cell, j) => (
                                        <td key={j} className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700 last:pr-5">
                                            {cell}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}

function Methods({ rows }) {
    const max = Math.max(1, ...rows.map((r) => r.amount));
    return (
        <section className={`${cardClass} p-5`}>
            <CardHead title="Payments by method" info="Payments recorded on orders and bookings placed in the period, by how members paid. Voided entries are left out." />
            {rows.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No payments recorded in this period.</p>
            ) : (
                <ul className="mt-4 space-y-3.5">
                    {rows.map((r) => (
                        <li key={r.method}>
                            <div className="flex items-baseline justify-between gap-3 text-sm">
                                <span className="font-medium text-slate-900">
                                    {r.label} <span className="font-normal text-slate-500">({count(r.count)})</span>
                                </span>
                                <span className="tabular-nums text-slate-900">{tzs(r.amount)}</span>
                            </div>
                            <div className="mt-1.5 h-2 rounded-full bg-slate-100">
                                <div className="h-2 rounded-full bg-[#1864E8]" style={{ width: `${Math.max(2, (r.amount / max) * 100)}%` }} />
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

function Small({ title, info, lead, leadLabel, lines }) {
    return (
        <section className={`${cardClass} p-5`}>
            <CardHead title={title} info={info} />
            <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight text-slate-950">
                {lead} <span className="text-sm font-normal text-slate-500">{leadLabel}</span>
            </p>
            <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm">
                {lines.map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-3">
                        <dt className="text-slate-500">{label}</dt>
                        <dd className="font-medium tabular-nums text-slate-900">{value}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
