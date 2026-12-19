import { ChevronLeft, ChevronRight, CircleAlert, Download, Landmark, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import InfoTip from "../InfoTip";
import Select from "../Select";
import { cardClass, inputClass, secondaryButton, tzs } from "./portalUi";
import { Change, count, daysAgo, kpis, prettyDay, prettyWhen, SalesPerformanceChart, today, useRevenue } from "./revenueUi";
import { firstError } from "./workspaceUi";

const PERIODS = [
    ["7", "Last 7 days"],
    ["30", "Last 30 days"],
    ["90", "Last 90 days"],
    ["month", "This month"],
    ["last_month", "Last month"],
    ["year", "Last 12 months"],
    ["custom", "Custom dates"],
];
function range(period, custom) {
    const now = today();
    const [y, m] = now.split("-").map(Number);
    if (period === "month") return { from: `${now.slice(0, 7)}-01`, to: now };
    if (period === "last_month") {
        return { from: new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10), to: new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10) };
    }
    if (period === "year") return { from: new Date(Date.UTC(y, m - 12, 1)).toISOString().slice(0, 10), to: now };
    if (period === "custom") return custom;
    return { from: daysAgo(Number(period) - 1), to: now };
}

const TABS = [
    ["overview", "Revenue Overview"],
    ["transactions", "Transactions"],
    ["members", "Member Insights"],
    ["savings", "Discounts & Savings"],
    ["payouts", "Payouts & Statements"],
];

/**
 * Revenue & Earnings: what RAVU members spent at the business, from completed orders and bookings and
 * confirmed benefit redemptions. Never called profit, and RAVU never holds or pays out this money.
 */
export default function RevenueEarnings({ go }) {
    const [period, setPeriod] = useState("30");
    const [custom, setCustom] = useState(() => ({ from: daysAgo(29), to: today() }));
    const [location, setLocation] = useState("");
    const [tab, setTab] = useState("overview");
    const params = { ...range(period, custom), ...(location ? { location_id: location } : {}) };
    const { data, loading, error, reload } = useRevenue(params);
    const branches = data?.branches || [];

    const onTabKey = (e) => {
        const i = TABS.findIndex(([key]) => key === tab);
        const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
        if (next === null) return;
        e.preventDefault();
        const key = TABS[(next + TABS.length) % TABS.length][0];
        setTab(key);
        document.getElementById(`revenue-tab-${key}`)?.focus();
    };

    return (
        <div className="space-y-5">
            <section className={`${cardClass} p-4 pb-0 sm:p-6 sm:pb-0`}>
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Revenue & Earnings</h2>
                            <InfoTip label="About Revenue & Earnings">
                                What RAVU members spent with your business, built only from completed orders and bookings and confirmed benefit redemptions, in Tanzania time and
                                TZS. These are sales, not profit: your costs are not in RAVU. Members pay you directly, so RAVU never holds or pays out this money.
                            </InfoTip>
                        </div>
                        {data && (
                            <p className="mt-1 text-sm text-slate-500">
                                {prettyDay(data.period.from)} to {prettyDay(data.period.to)}
                                {data.period.location_id ? `, ${branches.find((b) => b.id === data.period.location_id)?.label}` : branches.length > 1 ? ", all branches" : ""}
                            </p>
                        )}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 lg:flex lg:items-center">
                        <div className="lg:w-44">
                            <Select id="revenue-period" value={period} onChange={setPeriod} options={PERIODS} aria-label="Period" />
                        </div>
                        {branches.length > 1 && (
                            <div className="lg:w-48">
                                <Select id="revenue-branch" value={location} onChange={setLocation} options={[["", "All branches"], ...branches.map((b) => [String(b.id), b.label])]} aria-label="Branch" />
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
                <div role="tablist" aria-label="Revenue views" className="-mx-4 mt-5 flex gap-1 overflow-x-auto border-t border-slate-100 px-4 sm:-mx-6 sm:px-6" onKeyDown={onTabKey}>
                    {TABS.map(([key, label]) => (
                        <button
                            key={key}
                            id={`revenue-tab-${key}`}
                            type="button"
                            role="tab"
                            aria-selected={tab === key}
                            aria-controls="revenue-panel"
                            tabIndex={tab === key ? 0 : -1}
                            onClick={() => setTab(key)}
                            className={`-mb-px inline-flex min-h-[44px] shrink-0 cursor-pointer items-center border-b-2 px-3 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1864E8] ${
                                tab === key ? "border-[#1864E8] text-slate-950" : "border-transparent text-slate-500 hover:text-slate-900"
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </section>

            <div id="revenue-panel" role="tabpanel" aria-labelledby={`revenue-tab-${tab}`} aria-busy={loading}>
                {error ? (
                    <section className={`${cardClass} flex flex-col items-center gap-3 px-6 py-10 text-center`}>
                        <CircleAlert size={20} className="text-rose-600" aria-hidden="true" />
                        <p className="text-sm text-slate-700">{error}</p>
                        <button type="button" onClick={reload} className={secondaryButton}>
                            Try again
                        </button>
                    </section>
                ) : !data ? (
                    <div className="space-y-4">
                        <div className="h-28 animate-pulse rounded-xl bg-white" />
                        <div className="h-72 animate-pulse rounded-xl bg-white" />
                    </div>
                ) : (
                    <div className={`space-y-5 transition-opacity ${loading ? "opacity-60" : ""}`}>
                        {tab === "overview" && <OverviewTab data={data} />}
                        {tab === "transactions" && <TransactionsTab params={params} redemptions={data.redemptions_included} go={go} />}
                        {tab === "members" && <MembersTab data={data} />}
                        {tab === "savings" && <SavingsTab data={data} />}
                        {tab === "payouts" && <PayoutsTab data={data} params={params} />}
                    </div>
                )}
            </div>
        </div>
    );
}

function Kpis({ items }) {
    return (
        <div className={`grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 ${items.length === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
            {items.map((card) => (
                <div key={card.key} className="flex min-w-0 flex-col gap-2 bg-white p-4 sm:gap-3 sm:p-6">
                    <span className="flex min-w-0 items-start gap-1.5 text-[13px] font-medium text-slate-600">
                        <span className="leading-snug">{card.label}</span>
                        {card.info && <InfoTip label={`About ${card.label.toLowerCase()}`}>{card.info}</InfoTip>}
                    </span>
                    <span className="text-lg font-semibold leading-tight tracking-tight break-words text-slate-950 tabular-nums sm:text-[28px] sm:leading-none">{card.value}</span>
                    {"change" in card ? <Change value={card.change} /> : card.detail ? <span className="text-xs text-slate-500 sm:text-[13px]">{card.detail}</span> : null}
                </div>
            ))}
        </div>
    );
}

function Panel({ title, info, action, children }) {
    return (
        <section className={`${cardClass} min-w-0 p-4 sm:p-6`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <h3 className="text-[15px] font-semibold text-slate-950">{title}</h3>
                    {info && <InfoTip label={`About ${title.toLowerCase()}`}>{info}</InfoTip>}
                </div>
                {action}
            </div>
            <div className="mt-4">{children}</div>
        </section>
    );
}

function Empty({ children }) {
    return <p className="py-6 text-center text-sm text-slate-500">{children}</p>;
}

/** Rows of label, bar share and figure: used for channels, branches and benefits. */
function ShareRows({ rows, value = "sales", format = tzs, detail }) {
    const total = rows.reduce((s, r) => s + (r[value] || 0), 0);
    return (
        <ul className="space-y-3">
            {rows.map((r) => (
                <li key={r.key ?? r.id ?? r.label ?? r.title}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate font-medium text-slate-900">{r.label ?? r.title}</span>
                        <span className="shrink-0 font-semibold tabular-nums text-slate-950">{format(r[value] || 0)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-[#1864E8]" style={{ width: total ? `${((r[value] || 0) / total) * 100}%` : 0 }} />
                    </div>
                    {detail && <p className="mt-1 text-xs text-slate-500">{detail(r)}</p>}
                </li>
            ))}
        </ul>
    );
}

const sales = (n) => `${count(n)} ${n === 1 ? "sale" : "sales"}`;

function OverviewTab({ data }) {
    const nc = data.not_counted;
    const left = nc.open + nc.closed + nc.redemptions_pending + nc.redemptions_disputed + nc.redemptions_rejected;
    return (
        <>
            <Kpis items={kpis(data.summary)} />
            <Panel
                title="Sales performance"
                info={`Each bar is one ${data.period.group === "day" ? "day" : data.period.group === "week" ? "week (Monday to Sunday)" : "month"} in Tanzania time, after discounts and refunds.`}
            >
                {data.summary.transactions === 0 ? <Empty>No member sales in this period.</Empty> : <SalesPerformanceChart series={data.series} />}
            </Panel>
            <div className="grid items-start gap-5 lg:grid-cols-2">
                <Panel title="Sales by channel" info="Benefit redemptions count under the branch the member named. Older redemptions with no branch are shown only for the whole business.">
                    <ShareRows rows={data.channels} detail={(r) => `${sales(r.transactions)}, ${tzs(r.savings)} saved by members`} />
                </Panel>
                <Panel title="Sales by branch" info="Every branch plus sales with no branch recorded. The rows add up to Sales through RAVU.">
                    {data.by_branch.length === 0 ? <Empty>No branches yet.</Empty> : <ShareRows rows={data.by_branch} detail={(r) => `${sales(r.transactions)}, ${count(r.customers)} ${r.customers === 1 ? "customer" : "customers"}`} />}
                </Panel>
            </div>
            <section className={`${cardClass} flex flex-wrap items-center gap-x-6 gap-y-2 p-4 text-sm text-slate-600 sm:px-6`}>
                <span className="flex items-center gap-1.5 font-semibold text-slate-900">
                    Not counted in this period
                    <InfoTip label="Why these are not counted">
                        Member orders and bookings placed in the period that are still open or ended without a sale, and benefit redemptions that are pending, disputed or
                        rejected. They count once completed or confirmed.
                    </InfoTip>
                </span>
                {left === 0 ? (
                    <span>Nothing</span>
                ) : (
                    <>
                        <span>{count(nc.open)} still open</span>
                        <span>{count(nc.closed)} cancelled or declined</span>
                        {data.redemptions_included && <span>{count(nc.redemptions_pending + nc.redemptions_disputed)} redemptions pending or disputed</span>}
                    </>
                )}
                {data.summary.refunds > 0 && <span>{tzs(data.summary.refunds)} refunded and taken off</span>}
            </section>
        </>
    );
}

function TransactionsTab({ params, redemptions, go }) {
    const [channel, setChannel] = useState("");
    const [q, setQ] = useState("");
    const [page, setPage] = useState(1);
    const [state, setState] = useState({ rows: null, total: 0, per_page: 25, error: null });
    const key = JSON.stringify(params);

    const load = useCallback(async () => {
        setState((s) => ({ ...s, error: null }));
        try {
            const { data } = await window.axios.get("/partner/revenue/transactions", { params: { ...JSON.parse(key), page, ...(channel ? { channel } : {}), ...(q.trim() ? { q: q.trim() } : {}) } });
            setState({ rows: data.rows, total: data.total, per_page: data.per_page, error: null });
        } catch (e) {
            setState((s) => ({ ...s, error: firstError(e) }));
        }
    }, [key, page, channel, q]);
    useEffect(() => {
        const timer = setTimeout(load, q ? 300 : 0);
        return () => clearTimeout(timer);
    }, [load, q]);
    useEffect(() => setPage(1), [key, channel, q]);

    const pages = Math.max(1, Math.ceil(state.total / state.per_page));
    const options = [["", "All channels"], ["product_order", "Product orders"], ["service_booking", "Service bookings"], ...(redemptions ? [["benefit_redemption", "Benefit redemptions"]] : [])];

    return (
        <Panel
            title="Counted sales"
            info="Only completed orders and bookings and confirmed redemptions, dated when they were completed or confirmed. To work on an order, open Orders & Transactions."
            action={
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                    <label className="relative block sm:w-56">
                        <span className="sr-only">Search by reference or Member ID</span>
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                        <input
                            type="search"
                            value={q}
                            maxLength={60}
                            onChange={(e) => setQ(e.target.value)}
                            placeholder="Reference or Member ID"
                            className={`${inputClass} min-h-[40px] py-1.5 pl-9`}
                        />
                    </label>
                    <div className="sm:w-48">
                        <Select id="revenue-channel" value={channel} onChange={setChannel} options={options} aria-label="Channel" size="sm" />
                    </div>
                </div>
            }
        >
            {state.error ? (
                <div className="flex flex-col items-center gap-3 py-6 text-center">
                    <p className="text-sm text-slate-700">{state.error}</p>
                    <button type="button" onClick={load} className={secondaryButton}>
                        Try again
                    </button>
                </div>
            ) : !state.rows ? (
                <div className="space-y-2">
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="h-12 animate-pulse rounded bg-slate-50" />
                    ))}
                </div>
            ) : state.rows.length === 0 ? (
                <Empty>{q.trim() ? "No counted sales match this search." : "No counted sales in this period."}</Empty>
            ) : (
                <>
                    <div className="-mx-4 overflow-x-auto sm:mx-0">
                        <table className="w-full table-fixed text-left text-sm">
                            <thead className="text-xs text-slate-500">
                                <tr className="border-b border-slate-200">
                                    <th scope="col" className="px-4 py-2 font-medium sm:px-0 sm:pr-3">Sale</th>
                                    <th scope="col" className="hidden w-36 py-2 pr-3 font-medium md:table-cell">Branch</th>
                                    <th scope="col" className="hidden w-28 py-2 pr-3 text-right font-medium sm:table-cell">Saved</th>
                                    <th scope="col" className="hidden w-28 py-2 pr-3 text-right font-medium sm:table-cell">Refunded</th>
                                    <th scope="col" className="w-32 px-4 py-2 text-right font-medium sm:px-0">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {state.rows.map((r) => (
                                    <tr key={r.key}>
                                        <td className="px-4 py-2.5 sm:px-0 sm:pr-3">
                                            <p className="truncate font-medium text-slate-900">
                                                {r.member.name} <span className="font-normal text-slate-500">{r.reference}</span>
                                            </p>
                                            <p className="truncate text-xs text-slate-500">
                                                {r.channel_label}
                                                {r.title ? `: ${r.title}` : ""}, {prettyWhen(r.at)}
                                            </p>
                                        </td>
                                        <td className="hidden py-2.5 pr-3 text-slate-600 md:table-cell">{r.location?.label || (r.channel === "benefit_redemption" ? "Business-wide" : "None")}</td>
                                        <td className="hidden py-2.5 pr-3 text-right tabular-nums text-slate-600 sm:table-cell">{r.discount ? tzs(r.discount) : "None"}</td>
                                        <td className="hidden py-2.5 pr-3 text-right tabular-nums text-slate-600 sm:table-cell">{r.refunded ? tzs(r.refunded) : "None"}</td>
                                        <td className="px-4 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums text-slate-950 sm:px-0">{tzs(r.sale)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <button type="button" onClick={() => go("transactions")} className="inline-flex min-h-[44px] cursor-pointer items-center text-sm font-semibold text-[#1864E8] hover:text-[#040D35]">
                            Open Orders & Transactions
                        </button>
                        {pages > 1 && (
                            <div className="flex items-center gap-2 text-sm text-slate-600">
                                <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={`${secondaryButton} px-3 disabled:opacity-40`}>
                                    <ChevronLeft size={16} />
                                </button>
                                <span className="tabular-nums">
                                    Page {page} of {pages}
                                </span>
                                <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className={`${secondaryButton} px-3 disabled:opacity-40`}>
                                    <ChevronRight size={16} />
                                </button>
                            </div>
                        )}
                    </div>
                </>
            )}
        </Panel>
    );
}

function MembersTab({ data }) {
    const c = data.customers;
    return (
        <>
            <Kpis
                items={[
                    { key: "total", label: "RAVU customers", value: count(c.total), change: data.summary.change?.customers, info: "Distinct members with at least one counted sale." },
                    { key: "new", label: "New customers", value: count(c.new), detail: "First counted sale in this period", info: "Members whose first counted sale with you falls in this period." },
                    { key: "returning", label: "Returning customers", value: count(c.returning), detail: `${count(c.repeat)} bought more than once`, info: "Members who also had a counted sale with you before this period." },
                    { key: "average", label: "Average spend", value: tzs(c.average_spend), detail: "Per customer", info: "Sales through RAVU divided by RAVU customers." },
                ]}
            />
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
                <Panel title="Customers over time" info="Distinct members with a counted sale in each bar's period. A member who came in two different weeks counts in both.">
                    {c.total === 0 ? <Empty>No RAVU customers in this period.</Empty> : <SalesPerformanceChart series={data.series} valueKey="customers" format={(n) => `${count(n)} ${n === 1 ? "customer" : "customers"}`} caption="Customers over time" />}
                </Panel>
                <Panel title="Top members" info="By what they spent in the period. Only a first name and initial are shown.">
                    {c.top.length === 0 ? (
                        <Empty>No members yet.</Empty>
                    ) : (
                        <ul className="divide-y divide-slate-100">
                            {c.top.map((m) => (
                                <li key={m.ref} className="flex items-center justify-between gap-3 py-2.5">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-medium text-slate-900">
                                            {m.name} <span className="font-normal text-slate-500">{m.ref}</span>
                                        </p>
                                        <p className="text-xs text-slate-500">
                                            {sales(m.visits)}, saved {tzs(m.saved)}
                                        </p>
                                    </div>
                                    <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-950">{tzs(m.spent)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Panel>
            </div>
        </>
    );
}

function SavingsTab({ data }) {
    const s = data.savings;
    return (
        <>
            <Kpis
                items={[
                    { key: "total", label: "Member savings", value: tzs(s.total), change: data.summary.change?.savings, info: "The discount members actually received on counted sales." },
                    { key: "count", label: "Discounted sales", value: count(s.discounted_sales), detail: `of ${sales(data.summary.transactions)}`, info: "Counted sales where the member received a discount." },
                    { key: "average", label: "Average saving", value: tzs(s.average), detail: "Per discounted sale" },
                    { key: "members", label: "Members who saved", value: count(s.members), detail: `of ${count(data.summary.customers)} customers` },
                ]}
            />
            <div className="grid items-start gap-5 lg:grid-cols-2">
                <Panel title="Savings by channel">
                    {s.total === 0 ? <Empty>No discounts given in this period.</Empty> : <ShareRows rows={data.channels} value="savings" detail={(r) => `${sales(r.transactions)}, ${tzs(r.sales)} paid`} />}
                </Panel>
                <Panel title="Savings by benefit" info="Confirmed redemptions of your member benefits in the RAVU app. Under a branch filter, only redemptions recorded at that branch.">
                    {!data.redemptions_included ? (
                        <Empty>Benefit redemptions are shown for all branches together.</Empty>
                    ) : s.benefits.length === 0 ? (
                        <Empty>No confirmed redemptions in this period.</Empty>
                    ) : (
                        <ShareRows rows={s.benefits} value="saved" detail={(r) => `${count(r.count)} ${r.count === 1 ? "redemption" : "redemptions"}`} />
                    )}
                </Panel>
            </div>
        </>
    );
}

function PayoutsTab({ data, params }) {
    const p = data.payments;
    const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v !== undefined)).toString();
    return (
        <>
            <section className={`${cardClass} flex items-start gap-3 p-4 sm:p-6`}>
                <Landmark size={20} className="mt-0.5 shrink-0 text-[#1864E8]" aria-hidden="true" />
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <h3 className="text-[15px] font-semibold text-slate-950">RAVU does not hold or pay out your money</h3>
                        <InfoTip label="How members pay you">
                            Members pay you directly, by cash, mobile money, card or bank transfer, using the methods you set in Payment Methods. RAVU charges no commission on these
                            sales and makes no payouts, so there is nothing to settle here. Below is what you recorded as received, and a statement you can download.
                        </InfoTip>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">No commission and no payouts: members pay you directly.</p>
                </div>
            </section>
            <Kpis
                items={[
                    { key: "received", label: "Recorded as received", value: tzs(p.received), detail: "On counted orders and bookings", info: "Payments you or your team recorded on counted orders and bookings, voided entries left out." },
                    { key: "outstanding", label: "Not yet recorded as paid", value: tzs(p.outstanding), detail: "Completed but unpaid in RAVU", info: "Completed member orders and bookings with no payment recorded for part or all of the amount. Record payments in Orders & Transactions." },
                    { key: "refunds", label: "Refunds paid", value: tzs(data.summary.refunds), detail: "Already taken off sales", info: "Refunds paid on counted sales. Each is taken off its own sale once." },
                ]}
            />
            <div className="grid items-start gap-5 lg:grid-cols-2">
                <Panel title="Received by method">
                    {p.methods.length === 0 ? <Empty>No payments recorded on counted sales.</Empty> : <ShareRows rows={p.methods} value="amount" detail={(r) => `${count(r.count)} ${r.count === 1 ? "payment" : "payments"}`} />}
                </Panel>
                <Panel title="Statement" info="Every counted sale in the period with its branch, member ID, saving, refund and amount, as a CSV file that opens in Excel or Google Sheets.">
                    <p className="text-sm text-slate-600">
                        {prettyDay(data.period.from)} to {prettyDay(data.period.to)}, {sales(data.summary.transactions)}, {tzs(data.summary.sales)}
                    </p>
                    <a href={`/partner/revenue/statement?${query}`} className={`${secondaryButton} mt-4 inline-flex gap-2`} download>
                        <Download size={16} aria-hidden="true" />
                        Download statement
                    </a>
                </Panel>
            </div>
        </>
    );
}
