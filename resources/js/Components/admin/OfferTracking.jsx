import { Download, Info, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { ChartCard, StatTile } from "./chartKit";

/* ==========================================================================
   Offers & codes — tracking and reconciliation (read-only).
   Partner offer requests, every offer with its discount code, and redemptions
   per code from the RAVU app's tables. Amounts are TZS minor units (scale 100).
   Only confirmed redemptions count as confirmed savings; the rest are claims.
   Review, approval and publishing happen in the admin console.
   ========================================================================== */

const PERIODS = [
    { id: "all", label: "All time" },
    { id: "this_month", label: "This month" },
    { id: "last_month", label: "Last month" },
    { id: "30_days", label: "30 days" },
];

const STATE = {
    submitted: { label: "Awaiting console", tone: "bg-amber-50 text-amber-800 ring-amber-600/20" },
    in_review: { label: "In review", tone: "bg-blue-50 text-blue-800 ring-blue-600/20" },
    live: { label: "Live", tone: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
    paused: { label: "Paused", tone: "bg-slate-100 text-slate-700 ring-slate-500/20" },
    deleted: { label: "Deleted by partner", tone: "bg-slate-100 text-slate-500 ring-slate-500/20" },
    disabled: { label: "Disabled by partner", tone: "bg-slate-100 text-slate-500 ring-slate-500/20" },
    ended: { label: "Ended", tone: "bg-slate-100 text-slate-600 ring-slate-500/20" },
    draft: { label: "Draft", tone: "bg-slate-100 text-slate-600 ring-slate-500/20" },
    declined: { label: "Declined", tone: "bg-rose-50 text-rose-700 ring-rose-600/20" },
    withdrawn: { label: "Withdrawn", tone: "bg-slate-100 text-slate-500 ring-slate-500/20" },
};

const tzs = (minor) => `TSh ${Math.round((minor || 0) / 100).toLocaleString("en-GB")}`;
const day = (iso) => (iso ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(iso)) : "—");

function StateBadge({ state }) {
    const s = STATE[state] || STATE.draft;
    return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${s.tone}`}>{s.label}</span>;
}

function Code({ value }) {
    return value ? (
        <span className="rounded-md bg-[#040D35] px-2 py-0.5 text-[12.5px] font-bold tracking-wide text-white">{value}</span>
    ) : (
        <span className="text-slate-400">No code</span>
    );
}

export default function OfferTracking({ data, loading, onChange }) {
    const [query, setQuery] = useState(data?.filters?.q || "");
    const period = data?.filters?.period || "all";
    useEffect(() => setQuery(data?.filters?.q || ""), [data?.filters?.q]);

    if (!data) {
        return <p className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading offers…</p>;
    }
    if (data.available === false) {
        return (
            <p className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
                <Info size={16} className="mt-0.5 shrink-0 text-slate-400" />
                Offer tracking starts once the RAVU app's database has discount codes and offer requests (RAVU API update "discount codes and partner offer requests").
            </p>
        );
    }

    const t = data.totals;
    const exportHref = `/super-admin/offers/export?period=${encodeURIComponent(period)}`;
    const submit = (e) => {
        e.preventDefault();
        onChange({ period, q: query.trim() || undefined });
    };

    return (
        <div className={`space-y-5 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1" role="group" aria-label="Redemption period">
                    {PERIODS.map((p) => (
                        <button
                            key={p.id}
                            type="button"
                            onClick={() => onChange({ period: p.id, q: data.filters.q || undefined })}
                            aria-pressed={period === p.id}
                            className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${period === p.id ? "bg-[#040D35] text-white" : "text-slate-600 hover:text-slate-950"}`}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <form onSubmit={submit} className="relative">
                        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Code or business"
                            aria-label="Search offers by code or business"
                            className="h-9 w-56 rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[13px] focus:border-[#111D38] focus:outline-none focus:ring-4 focus:ring-[#111D38]/10"
                        />
                    </form>
                    <a href={exportHref} className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700 hover:bg-slate-50">
                        <Download size={15} /> Export redemptions
                    </a>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatTile label="Confirmed redemptions" value={t.counts.confirmed.toLocaleString("en-GB")} />
                <StatTile label="Confirmed member savings" value={tzs(t.confirmed.saving_minor)} />
                <StatTile label="Paid to partners (confirmed)" value={tzs(t.confirmed.paid_minor)} />
                <StatTile label="Awaiting confirmation" value={(t.counts.pending + t.counts.disputed).toLocaleString("en-GB")}>
                    <p className="mt-0.5 text-[12px] text-slate-500">{tzs(t.claimed.saving_minor)} claimed, {t.counts.rejected} rejected</p>
                </StatTile>
            </div>

            <ChartCard
                title="Offers by code"
                description={`${data.summary.live} live, ${data.summary.with_code} with a discount code. Redemptions counted ${PERIODS.find((p) => p.id === period)?.label.toLowerCase()}.`}
            >
                {data.offers.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">{data.filters.q ? "No offers match that search." : "No offers published yet."}</p>
                ) : (
                    <div className="-mx-4 overflow-x-auto sm:-mx-5">
                        <table className="w-full min-w-[820px] text-left text-[13px]">
                            <thead className="border-y border-slate-100 bg-slate-50/60 text-[12px] text-slate-500">
                                <tr>
                                    <th scope="col" className="px-4 py-2 font-medium sm:px-5">Code</th>
                                    <th scope="col" className="px-3 py-2 font-medium">Offer</th>
                                    <th scope="col" className="px-3 py-2 font-medium">Status</th>
                                    <th scope="col" className="px-3 py-2 text-right font-medium">Confirmed</th>
                                    <th scope="col" className="px-3 py-2 text-right font-medium">Pending</th>
                                    <th scope="col" className="px-3 py-2 text-right font-medium">Quoted</th>
                                    <th scope="col" className="px-3 py-2 text-right font-medium">Paid</th>
                                    <th scope="col" className="px-4 py-2 text-right font-medium sm:px-5">Saved</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {data.offers.map((o) => (
                                    <tr key={o.id} className="align-top">
                                        <td className="px-4 py-3 sm:px-5">
                                            <Code value={o.code} />
                                            {o.percent ? <p className="mt-1 text-[12px] text-slate-500">{o.percent}% off</p> : null}
                                        </td>
                                        <td className="px-3 py-3">
                                            <p className="font-semibold text-slate-900">{o.title}</p>
                                            <p className="text-[12px] text-slate-500">
                                                {o.business || "Unknown business"} · {day(o.starts_at)} to {day(o.ends_at)}
                                                {o.redemption_limit ? ` · limit ${o.redemption_limit.toLocaleString("en-GB")}` : ""}
                                            </p>
                                        </td>
                                        <td className="px-3 py-3"><StateBadge state={o.state} /></td>
                                        <td className="px-3 py-3 text-right tabular-nums">{o.redemptions.counts.confirmed}</td>
                                        <td className="px-3 py-3 text-right tabular-nums">{o.redemptions.counts.pending + o.redemptions.counts.disputed}</td>
                                        <td className="px-3 py-3 text-right tabular-nums">{tzs(o.redemptions.confirmed.quoted_minor)}</td>
                                        <td className="px-3 py-3 text-right tabular-nums">{tzs(o.redemptions.confirmed.paid_minor)}</td>
                                        <td className="px-4 py-3 text-right font-semibold tabular-nums sm:px-5">{tzs(o.redemptions.confirmed.saving_minor)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <p className="mt-3 flex items-start gap-1.5 text-[12px] text-slate-500">
                    <Info size={13} className="mt-px shrink-0" /> Money columns are confirmed redemptions only. The export has every redemption, one row each, with its status.
                </p>
            </ChartCard>

            <ChartCard title="Partner offer requests" description={`${data.summary.awaiting_review} waiting for the admin console. Partners propose these from the partner portal.`}>
                {data.requests.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">No partner has proposed an offer yet.</p>
                ) : (
                    <ul className="-mx-4 divide-y divide-slate-100 border-t border-slate-100 sm:-mx-5">
                        {data.requests.map((r) => (
                            <li key={r.id} className="flex items-start gap-4 px-4 py-3 sm:px-5">
                                <div className="w-24 shrink-0 sm:w-28">
                                    <Code value={r.code} />
                                    <p className="mt-1 text-[12px] text-slate-500">{r.percent}% off</p>
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <p className="text-[13px] font-semibold text-slate-900">{r.title?.en}</p>
                                        <StateBadge state={r.state} />
                                    </div>
                                    <p className="text-[12px] text-slate-500">
                                        {r.business || "Unknown business"} · submitted {day(r.submitted_at)} · runs {day(r.starts_at)} to {day(r.ends_at)}
                                    </p>
                                    {r.state === "declined" && r.decline_reason && <p className="mt-1 text-[12px] text-rose-700">Declined: {r.decline_reason}</p>}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </ChartCard>
        </div>
    );
}
