import { ArrowRight, CircleAlert } from "lucide-react";
import { useState } from "react";
import InfoTip from "../InfoTip";
import Select from "../Select";
import { cardClass, secondaryButton, tzs } from "./portalUi";
import { CHART_PERIODS, Change, chartRange, kpis, prettyWhen, SalesPerformanceChart, useRevenue } from "./revenueUi";

/**
 * The Overview's Business Performance: the four headline figures, the Sales performance chart and the
 * latest counted sales. Figures come from the same service as the Revenue & Earnings page.
 */
export default function BusinessPerformance({ go }) {
    const [group, setGroup] = useState("month");
    const { data, loading, error, reload } = useRevenue(chartRange(group));
    const cards = data ? kpis(data.summary) : null;

    return (
        <section aria-labelledby="performance-heading" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <h2 id="performance-heading" className="text-lg font-semibold tracking-tight text-slate-950">
                        Business performance
                    </h2>
                    <InfoTip label="About business performance">
                        Sales by RAVU members over the period you choose, counted in Tanzania time. Only completed orders and bookings and confirmed benefit redemptions count.
                        The change compares with the period of the same length just before.
                    </InfoTip>
                </div>
                <div className="flex items-center gap-2">
                    <div className="w-44">
                        <Select id="performance-period" value={group} onChange={setGroup} options={CHART_PERIODS} aria-label="Period" />
                    </div>
                    <div className="hidden sm:block">
                        <button type="button" onClick={() => go("revenue")} className={secondaryButton}>
                            Open Revenue & Earnings
                        </button>
                    </div>
                </div>
            </div>

            {error ? (
                <div className={`${cardClass} flex flex-col items-center gap-3 px-6 py-8 text-center`}>
                    <CircleAlert size={20} className="text-rose-600" aria-hidden="true" />
                    <p className="text-sm text-slate-700">{error}</p>
                    <button type="button" onClick={reload} className={secondaryButton}>
                        Try again
                    </button>
                </div>
            ) : (
                <>
                    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 xl:grid-cols-4" aria-busy={loading}>
                        {(cards || kpis({ sales: 0, customers: 0, savings: 0, transactions: 0, change: {} })).map((card) => (
                            <div key={card.key} className="flex min-w-0 flex-col gap-2 bg-white p-4 sm:gap-3 sm:p-6">
                                <span className="flex min-w-0 items-start gap-1.5 text-[13px] font-medium text-slate-600">
                                    <span className="leading-snug">{card.label}</span>
                                    <InfoTip label={`About ${card.label.toLowerCase()}`}>{card.info}</InfoTip>
                                </span>
                                {cards ? (
                                    <span className="text-lg font-semibold leading-tight tracking-tight break-words text-slate-950 tabular-nums sm:text-[28px] sm:leading-none">{card.value}</span>
                                ) : (
                                    <span className="h-7 w-24 animate-pulse rounded bg-slate-100" />
                                )}
                                {cards ? <Change value={card.change} /> : <span className="h-4 w-32 animate-pulse rounded bg-slate-100" />}
                            </div>
                        ))}
                    </div>

                    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                        <div className={`${cardClass} min-w-0 p-4 sm:p-6`}>
                            <h3 className="text-[15px] font-semibold text-slate-950">Sales performance</h3>
                            <div className="mt-4">
                                {!data ? (
                                    <div className="h-[220px] animate-pulse rounded-lg bg-slate-50" />
                                ) : data.summary.transactions === 0 ? (
                                    <div className="flex h-[220px] flex-col items-center justify-center gap-1 text-center">
                                        <p className="text-sm font-medium text-slate-900">No member sales in this period</p>
                                        <p className="text-sm text-slate-500">Completed orders, bookings and confirmed redemptions show here.</p>
                                    </div>
                                ) : (
                                    <SalesPerformanceChart series={data.series} />
                                )}
                            </div>
                        </div>

                        <div className={`${cardClass} min-w-0 p-4 sm:p-6`}>
                            <div className="flex items-center justify-between gap-2">
                                <h3 className="text-[15px] font-semibold text-slate-950">Recent transactions</h3>
                                <button type="button" onClick={() => go("transactions")} className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 text-sm font-semibold text-[#1864E8] hover:text-[#040D35]">
                                    All orders <ArrowRight size={14} aria-hidden="true" />
                                </button>
                            </div>
                            {!data ? (
                                <div className="mt-2 space-y-2">
                                    {[0, 1, 2].map((i) => (
                                        <div key={i} className="h-11 animate-pulse rounded bg-slate-50" />
                                    ))}
                                </div>
                            ) : data.recent.length === 0 ? (
                                <p className="mt-2 text-sm text-slate-500">No counted sales yet.</p>
                            ) : (
                                <ul className="mt-1 divide-y divide-slate-100">
                                    {data.recent.map((row) => (
                                        <li key={row.key} className="flex items-center justify-between gap-3 py-2.5">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-medium text-slate-900">{row.member.name}</p>
                                                <p className="truncate text-xs text-slate-500">
                                                    {row.channel_label}, {prettyWhen(row.at)}
                                                </p>
                                            </div>
                                            <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-950">{tzs(row.sale)}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <button type="button" onClick={() => go("revenue")} className={`${secondaryButton} mt-3 w-full sm:hidden`}>
                                Open Revenue & Earnings
                            </button>
                        </div>
                    </div>
                </>
            )}
        </section>
    );
}
