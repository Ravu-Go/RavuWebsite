import { ArrowRight, CalendarClock, CircleAlert, Package, Receipt, ShieldCheck, Tag, Wrench } from "lucide-react";
import InfoTip from "../InfoTip";
import { cardClass } from "./portalUi";

const activeOf = (offerings, kind) => offerings.filter((o) => o.status === "active" && o.kind === kind);

/**
 * The Overview's figures, all counted from the partner's own records: listings by approval status,
 * live member benefits and their redemptions, and Member ID checks. A figure for something the
 * business does not do (products for a services-only garage) is left out rather than shown as zero.
 */
const OPEN_ORDERS = ["pending", "accepted", "preparing", "ready_for_collection", "out_for_delivery"];
const OPEN_BOOKINGS = ["requested", "confirmed", "rescheduled", "checked_in", "in_progress", "awaiting_member_approval"];
const sum = (counts = {}, statuses) => statuses.reduce((total, status) => total + (counts[status] || 0), 0);

export function OverviewStats({ capabilities, offerings = [], offers = [], checksLast30Days = 0, transactions = null, go }) {
    const listing = (kind) => {
        const list = activeOf(offerings, kind);
        const approved = list.filter((o) => o.review_status === "approved").length;
        const pending = list.filter((o) => o.review_status === "pending").length;
        return { value: list.length, detail: list.length ? `${approved} approved, ${pending} in review` : "None listed yet" };
    };

    const live = offers.filter((o) => o.state === "live").length;
    const redemptions = offers.reduce((sum, o) => sum + (o.redemptions?.counts?.total || 0), 0);

    const tiles = [
        capabilities.products && { key: "products", label: "Products", icon: Package, tab: "offerings", ...listing("product") },
        capabilities.services && { key: "services", label: "Services", icon: Wrench, tab: "offerings", ...listing("service") },
        transactions && capabilities.products && {
            key: "orders",
            label: "Open orders",
            icon: Receipt,
            tab: "transactions",
            value: sum(transactions.orders, OPEN_ORDERS),
            detail: `${(transactions.orders?.pending || 0).toLocaleString("en-GB")} waiting for you, ${(transactions.orders?.completed || 0).toLocaleString("en-GB")} completed`,
        },
        transactions && capabilities.services && {
            key: "bookings",
            label: "Open bookings",
            icon: CalendarClock,
            tab: "transactions",
            value: sum(transactions.bookings, OPEN_BOOKINGS),
            detail: `${(transactions.bookings?.requested || 0).toLocaleString("en-GB")} requests to answer, ${(transactions.bookings?.completed || 0).toLocaleString("en-GB")} completed`,
        },
        {
            key: "benefits",
            label: "Live member benefits",
            icon: Tag,
            tab: "offers",
            value: live,
            detail: redemptions === 1 ? "1 redemption so far" : `${redemptions.toLocaleString("en-GB")} redemptions so far`,
            info: "Benefits members can use now, and every redemption of your benefits recorded in the RAVU app, whatever its status.",
        },
        {
            key: "checks",
            label: "Member checks",
            icon: ShieldCheck,
            tab: "overview",
            value: checksLast30Days,
            detail: "Last 30 days",
            info: "Member IDs checked from this account in the last 30 days.",
        },
    ].filter(Boolean);

    return (
        <section aria-label="Business at a glance" className={`grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 ${tiles.length === 4 ? "xl:grid-cols-4" : tiles.length === 5 ? "xl:grid-cols-5" : "xl:grid-cols-3"}`}>
            {tiles.map((tile) => {
                const Icon = tile.icon;
                return (
                    <button
                        key={tile.key}
                        type="button"
                        onClick={() => go(tile.tab)}
                        className="group flex min-w-0 cursor-pointer flex-col gap-2 bg-white p-4 text-left transition-colors last:odd:col-span-2 hover:bg-[#F6F8FB] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1864E8] sm:gap-3 sm:p-6 xl:last:odd:col-span-1"
                    >
                        <span className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-slate-600">
                            <Icon size={15} className="shrink-0 text-[#1864E8]" aria-hidden="true" />
                            {tile.label}
                            {tile.info && <InfoTip label={`About ${tile.label.toLowerCase()}`}>{tile.info}</InfoTip>}
                        </span>
                        <span className="text-[26px] font-semibold leading-none sm:text-[32px] tracking-tight text-slate-950 tabular-nums">{tile.value.toLocaleString("en-GB")}</span>
                        <span className="text-xs text-slate-500 sm:text-[13px]">{tile.detail}</span>
                    </button>
                );
            })}
        </section>
    );
}

/**
 * What is waiting on the partner, each with the page that fixes it. Only real, actionable items:
 * RAVU's requests for changes and unread updates. Empty when nothing is waiting.
 */
export function pendingActions({ business, offerings = [], offers = [], unread = 0 }) {
    const actions = [];
    if (business?.status === "rejected") {
        actions.push({ key: "registration", text: "RAVU asked for changes to your business registration", tab: "business", cta: "Review" });
    }
    const rejected = offerings.filter((o) => o.status === "active" && o.review_status === "rejected").length;
    if (rejected) {
        actions.push({ key: "offerings", text: rejected === 1 ? "1 listing was not approved" : `${rejected} listings were not approved`, tab: "offerings", cta: "Fix" });
    }
    const declined = offers.filter((o) => o.state === "declined").length;
    if (declined) {
        actions.push({ key: "offers", text: declined === 1 ? "1 member benefit was declined" : `${declined} member benefits were declined`, tab: "offers", cta: "Review" });
    }
    if (unread) {
        actions.push({ key: "updates", text: unread === 1 ? "1 unread update from RAVU" : `${unread} unread updates from RAVU`, tab: "settings", cta: "Read" });
    }
    return actions;
}

export function PendingActions({ actions, go }) {
    if (!actions.length) return null;
    return (
        <section aria-labelledby="pending-heading" className={`${cardClass} p-5 sm:p-6`}>
            <h2 id="pending-heading" className="flex items-center gap-2 text-[15px] font-semibold text-slate-950">
                <CircleAlert size={16} className="text-amber-600" aria-hidden="true" />
                Needs your attention
            </h2>
            <ul className="mt-2 divide-y divide-slate-100">
                {actions.map((action) => (
                    <li key={action.key} className="flex items-center justify-between gap-3 py-1">
                        <span className="min-w-0 text-sm text-slate-800">{action.text}</span>
                        <button
                            type="button"
                            onClick={() => go(action.tab)}
                            className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 text-sm font-semibold text-[#1864E8] transition-colors hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8]"
                        >
                            {action.cta}
                            <ArrowRight size={14} aria-hidden="true" />
                        </button>
                    </li>
                ))}
            </ul>
        </section>
    );
}
