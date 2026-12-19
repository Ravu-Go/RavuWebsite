import { useCallback, useEffect, useRef, useState } from "react";
import { firstError } from "./workspaceUi";
import { tzs } from "./portalUi";

/** Shared by the Overview's Business Performance and the Revenue & Earnings page. */

export const TZ = "Africa/Dar_es_Salaam";
const isoDay = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export const today = () => isoDay(new Date());
export const daysAgo = (n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return isoDay(d);
};
const fmtDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const prettyDay = (d) => fmtDay.format(new Date(`${d}T00:00:00Z`));
const fmtWhen = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ });
export const prettyWhen = (iso) => (iso ? fmtWhen.format(new Date(iso)) : "");
export const count = (n) => Number(n || 0).toLocaleString("en-GB");

/** 1,250,000 → "1.25M", 45,000 → "45K": for axis ticks and labels above bars. */
export function compact(n) {
    const v = Math.abs(Number(n) || 0);
    const sign = n < 0 ? "-" : "";
    const trim = (x) => String(Number(x.toFixed(x >= 100 ? 0 : x >= 10 ? 1 : 2)));
    if (v >= 1e9) return `${sign}${trim(v / 1e9)}B`;
    if (v >= 1e6) return `${sign}${trim(v / 1e6)}M`;
    if (v >= 1e3) return `${sign}${trim(v / 1e3)}K`;
    return `${sign}${Math.round(v)}`;
}

/** The Overview's period choices: each a range and how the bars are grouped. */
export const CHART_PERIODS = [
    ["day", "Last 30 days"],
    ["week", "Last 12 weeks"],
    ["month", "Last 12 months"],
];
export function chartRange(group) {
    if (group === "week") return { from: daysAgo(7 * 12 - 1), to: today(), group };
    if (group === "month") {
        const [y, m] = today().split("-").map(Number);
        const first = new Date(Date.UTC(y, m - 12, 1));
        return { from: first.toISOString().slice(0, 10), to: today(), group };
    }
    return { from: daysAgo(29), to: today(), group: "day" };
}

/** Loads /partner/revenue for the given filters; null filters wait. */
export function useRevenue(params) {
    const key = JSON.stringify(params);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const { data: result } = await window.axios.get("/partner/revenue", { params: JSON.parse(key) });
            setData(result);
        } catch (e) {
            setError(e?.response?.status === 403 ? "You do not have permission to see revenue." : firstError(e));
        } finally {
            setLoading(false);
        }
    }, [key]);
    useEffect(() => {
        load();
    }, [load]);
    return { data, loading, error, reload: load };
}

/** Percent change against the previous period. Nothing is shown when there was nothing to compare with. */
export function Change({ value, label = "vs previous period" }) {
    if (value === null || value === undefined) return <span className="text-xs text-slate-500 sm:text-[13px]">No earlier figure to compare</span>;
    const up = value > 0;
    const flat = value === 0;
    return (
        <span className="text-xs text-slate-500 sm:text-[13px]">
            <span className={`font-semibold tabular-nums ${flat ? "text-slate-600" : up ? "text-[#1864E8]" : "text-rose-700"}`}>
                {flat ? "No change" : `${up ? "▲" : "▼"} ${Math.abs(value).toLocaleString("en-GB")}%`}
            </span>{" "}
            {label}
        </span>
    );
}

function niceMax(max) {
    if (max <= 0) return 1000;
    max *= 1.08; // headroom for the value labels above the tallest bar
    const pow = 10 ** Math.floor(Math.log10(max / 4));
    const step = [1, 2, 2.5, 5, 10].find((s) => s * pow * 4 >= max) * pow;
    return step * 4;
}

/**
 * "Sales performance": one electric-blue bar per day, week or month, on a TZS axis with light grid lines.
 * Values sit above the bars when there is room; every bar also shows its figures on hover and focus.
 * A hidden table carries the same numbers for screen readers.
 */
export function SalesPerformanceChart({ series = [], valueKey = "sales", format = tzs, height = 220, caption = "Sales performance" }) {
    const [active, setActive] = useState(null);
    const plot = useRef(null);
    const [width, setWidth] = useState(0);
    useEffect(() => {
        if (!plot.current || typeof ResizeObserver === "undefined") return undefined;
        const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
        observer.observe(plot.current);
        return () => observer.disconnect();
    }, []);
    const money = format === tzs;
    const top = Math.max(0, ...series.map((s) => s[valueKey] || 0));
    // Counts get whole-number ticks; money gets round TZS steps.
    const max = money ? niceMax(top) : Math.max(4, Math.ceil((top * 1.08) / 4) * 4);
    const ticks = [0, 1, 2, 3, 4].map((i) => (max / 4) * i);
    // Values above bars and axis labels only where they fit without touching.
    const slot = width ? width / Math.max(1, series.length) : 0;
    const showValues = slot >= 46;
    const every = Math.max(1, Math.ceil(series.length / Math.max(2, Math.floor((width || 600) / 72))));

    if (!series.length) return null;
    return (
        <figure className="m-0">
            <div className="flex gap-2">
                <div className="relative w-11 shrink-0 text-right text-[11px] tabular-nums text-slate-500" style={{ height }} aria-hidden="true">
                    {ticks.map((t) => (
                        <span key={t} className="absolute right-0" style={{ bottom: `${(t / max) * 100}%`, transform: "translateY(50%)" }}>
                            {money ? compact(t) : count(t)}
                        </span>
                    ))}
                </div>
                <div ref={plot} className="relative min-w-0 flex-1" style={{ height }}>
                    {ticks.map((t) => (
                        <div key={t} className={`absolute inset-x-0 border-t ${t === 0 ? "border-slate-300" : "border-slate-100"}`} style={{ bottom: `${(t / max) * 100}%` }} aria-hidden="true" />
                    ))}
                    <div className="absolute inset-0 flex items-end gap-[2px] sm:gap-1" aria-hidden="true">
                        {series.map((s, i) => {
                            const v = s[valueKey] || 0;
                            const pct = (v / max) * 100;
                            return (
                                <div
                                    key={s.key}
                                    className="group relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center outline-none"
                                    tabIndex={0}
                                    onMouseEnter={() => setActive(i)}
                                    onMouseLeave={() => setActive(null)}
                                    onFocus={() => setActive(i)}
                                    onBlur={() => setActive(null)}
                                >
                                    {showValues && v > 0 && (
                                        <span className="absolute w-max -translate-y-1 text-[11px] font-semibold tabular-nums text-slate-700" style={{ bottom: `${pct}%` }}>
                                            {money ? compact(v) : count(v)}
                                        </span>
                                    )}
                                    <div
                                        className={`w-full max-w-[44px] rounded-t-[4px] transition-colors ${active === i ? "bg-[#040D35]" : "bg-[#1864E8]"} group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-[#040D35]`}
                                        style={{ height: v > 0 ? `max(${pct}%, 2px)` : 0 }}
                                    />
                                </div>
                            );
                        })}
                    </div>
                    {active !== null && series[active] && (
                        <div
                            role="status"
                            className="pointer-events-none absolute top-0 z-10 w-max max-w-[220px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
                            style={{ left: `${((active + 0.5) / series.length) * 100}%`, transform: `translateX(${active / series.length > 0.6 ? "-100%" : active / series.length < 0.2 ? "0" : "-50%"})` }}
                        >
                            <p className="font-semibold text-slate-950">{series[active].from === series[active].to ? prettyDay(series[active].from) : `${prettyDay(series[active].from)} to ${prettyDay(series[active].to)}`}</p>
                            <p className="mt-1 tabular-nums text-slate-700">{format(series[active][valueKey] || 0)}</p>
                            {valueKey === "sales" && <p className="tabular-nums text-slate-500">{count(series[active].transactions)} {series[active].transactions === 1 ? "sale" : "sales"}</p>}
                        </div>
                    )}
                </div>
            </div>
            <div className="relative ml-[52px] mt-2 h-4" aria-hidden="true">
                {series.map((s, i) =>
                    i % every === 0 ? (
                        <span key={s.key} className="absolute -translate-x-1/2 text-[11px] whitespace-nowrap text-slate-500" style={{ left: `${((i + 0.5) / series.length) * 100}%` }}>
                            {s.label}
                        </span>
                    ) : null,
                )}
            </div>
            <table className="sr-only">
                <caption>{caption}</caption>
                <thead>
                    <tr>
                        <th scope="col">Period</th>
                        <th scope="col">Value</th>
                    </tr>
                </thead>
                <tbody>
                    {series.map((s) => (
                        <tr key={s.key}>
                            <th scope="row">{s.from === s.to ? s.from : `${s.from} to ${s.to}`}</th>
                            <td>{format(s[valueKey] || 0)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </figure>
    );
}

/** The four headline figures, the same on the Overview and on Revenue & Earnings. */
export function kpis(summary) {
    return [
        { key: "sales", label: "Sales through RAVU", value: tzs(summary.sales), change: summary.change?.sales, info: "What RAVU members paid you on completed orders and bookings and confirmed benefit redemptions, after their discount and less refunds paid. This is money received, not profit." },
        { key: "customers", label: "RAVU customers", value: count(summary.customers), change: summary.change?.customers, info: "Distinct RAVU members with at least one counted sale. A member who came back three times counts once." },
        { key: "savings", label: "Member savings", value: tzs(summary.savings), change: summary.change?.savings, info: "The discount members actually received on counted sales, from your benefits and listing discounts." },
        { key: "transactions", label: "Transactions", value: count(summary.transactions), change: summary.change?.transactions, info: "Completed member orders and bookings plus confirmed redemptions. Pending, cancelled, rejected and disputed ones are not counted, and a sale refunded in full drops out." },
    ];
}
