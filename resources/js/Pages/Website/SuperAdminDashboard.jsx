import { Head, Link, router, useForm, usePage } from "@inertiajs/react";
import SessionTimeout from "../../Components/SessionTimeout";
import InfoTip from "../../Components/InfoTip";
import {
    ArrowRight,
    ArrowUpRight,
    BarChart3,
    Building2,
    CalendarDays,
    CheckCircle2,
    CircleDollarSign,
    HandCoins,
    Trophy,
    ChevronRight,
    Clock,
    CornerDownLeft,
    ExternalLink,
    Eye,
    FileText,
    Globe2,
    History,
    Image as ImageIcon,
    Inbox,
    KeyRound,
    Layers,
    TicketPercent,
    Tags,
    Loader2,
    LogOut,
    Menu,
    Package,
    MessageSquareWarning,
    RotateCcw,
    Save,
    ScrollText,
    Search,
    Send,
    ShieldCheck,
    Smartphone,
    Sparkles,
    Trash2,
    Undo2,
    Upload,
    UserCog,
    Users,
    X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import ContentEditor, {
    clone,
    MediaUploadButton,
} from "../../Components/admin/ContentEditor";
import ActivityLog, { categoryStyle } from "../../Components/admin/ActivityLog";
import BusinessTypes from "../../Components/admin/BusinessTypes";
import MembershipPlans from "../../Components/admin/MembershipPlans";
import MembershipRevenue from "../../Components/admin/MembershipRevenue";
import MobileApp from "../../Components/admin/MobileApp";
import OfferTracking from "../../Components/admin/OfferTracking";
import OfferingReviews from "../../Components/admin/OfferingReviews";
import { BUNDLED_MEDIA, CONTENT_DEFAULTS, thumbFor } from "../../content";

/* ==========================================================================
   RAVU Super Admin console
   - Website content: edit every page's copy as a draft, preview, publish.
   - Partner applications: the review queue from the partner portal.
   ========================================================================== */

/* ---------------------------------- Tokens -------------------------------- */

const btn = {
    primary:
        "inline-flex items-center justify-center gap-2 rounded-lg bg-[#111D38] px-3.5 py-2 text-[13px] font-semibold text-white shadow-[0_1px_2px_rgba(17,29,56,0.25),inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-[#1c2d57] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#111D38]/20 disabled:cursor-not-allowed disabled:opacity-45",
    secondary:
        "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-200 disabled:cursor-not-allowed disabled:opacity-45",
    ghost:
        "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-200",
};

const STATUS = {
    draft: { label: "Onboarding", dot: "bg-slate-400", pill: "bg-slate-50 text-slate-600 ring-slate-500/15", bar: "bg-slate-300" },
    submitted: { label: "Submitted", dot: "bg-blue-500", pill: "bg-blue-50 text-blue-700 ring-blue-600/15", bar: "bg-blue-500" },
    under_review: { label: "Under review", dot: "bg-indigo-500", pill: "bg-indigo-50 text-indigo-700 ring-indigo-600/15", bar: "bg-indigo-500" },
    action_required: { label: "Action required", dot: "bg-amber-500", pill: "bg-amber-50 text-amber-800 ring-amber-600/20", bar: "bg-amber-400" },
    approved: { label: "Approved", dot: "bg-emerald-500", pill: "bg-emerald-50 text-emerald-700 ring-emerald-600/15", bar: "bg-emerald-500" },
    rejected: { label: "Rejected", dot: "bg-rose-500", pill: "bg-rose-50 text-rose-700 ring-rose-600/15", bar: "bg-rose-400" },
    suspended: { label: "Suspended", dot: "bg-slate-600", pill: "bg-slate-100 text-slate-700 ring-slate-600/20", bar: "bg-slate-500" },
};
const PIPELINE = ["draft", "submitted", "under_review", "action_required", "approved", "rejected", "suspended"];

const statusLabel = (value = "") =>
    STATUS[value]?.label || value.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());

const formatDate = (value) =>
    value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";

const relative = (value) => {
    if (!value) return "";
    const diff = (Date.now() - new Date(value).getTime()) / 1000;
    if (diff < 60) return "just now";
    if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
    if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} d ago`;
    return new Date(value).toLocaleDateString();
};

const greeting = () => {
    const hour = new Date().getHours();
    return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/* ------------------------------- Primitives ------------------------------- */

function StatusPill({ status }) {
    const s = STATUS[status] || STATUS.draft;
    return (
        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${s.pill}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
            {statusLabel(status)}
        </span>
    );
}

function Avatar({ name = "", size = "md", tone = "brand" }) {
    const initials =
        name
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0]?.toUpperCase())
            .join("") || "R";
    const sizes = { sm: "h-7 w-7 text-[10px]", md: "h-9 w-9 text-xs", lg: "h-16 w-16 text-lg" };
    const tones = {
        brand: "bg-[#111D38] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]",
        glass: "bg-white/10 text-white ring-1 ring-white/15",
        soft: "bg-slate-100 text-slate-600",
    };
    return (
        <span className={`flex shrink-0 items-center justify-center rounded-full font-semibold tracking-wide ${sizes[size]} ${tones[tone]}`}>
            {initials}
        </span>
    );
}

function Card({ title, description, info, action, children, className = "", bodyClassName = "" }) {
    return (
        <section className={`rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className}`}>
            {(title || action) && (
                <header className="flex items-start justify-between gap-4 px-4 pb-2 pt-3.5 sm:px-5">
                    <div className="min-w-0">
                        {title && (
                            <div className="flex items-center gap-1.5">
                                <h3 className="text-[14px] font-semibold tracking-tight text-slate-900">{title}</h3>
                                {info && <InfoTip label={`About ${title}`}>{info}</InfoTip>}
                            </div>
                        )}
                        {description && <p className="mt-0.5 text-[12.5px] text-slate-500">{description}</p>}
                    </div>
                    {action}
                </header>
            )}
            <div className={bodyClassName}>{children}</div>
        </section>
    );
}

function EmptyState({ icon: Icon = Inbox, title, text, action }) {
    return (
        <div className="flex flex-col items-center px-6 py-6 text-center">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
                <Icon size={17} />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-800">{title}</p>
            {text && <p className="mt-1 max-w-xs text-[13px] text-slate-500">{text}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

function Kbd({ children, dark = false }) {
    return (
        <kbd className={`inline-flex h-5 min-w-5 items-center justify-center rounded-md border px-1 font-sans text-[11px] font-medium ${dark ? "border-white/15 bg-white/5 text-slate-400" : "border-slate-200 bg-white text-slate-500 shadow-[0_1px_0_rgba(16,24,40,0.06)]"}`}>
            {children}
        </kbd>
    );
}

function SectionHeading({ eyebrow, title, description, info, actions }) {
    return (
        <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
                {eyebrow && <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#111D38]">{eyebrow}</p>}
                <div className="mt-0.5 flex items-center gap-2">
                    <h2 className="text-xl font-semibold tracking-tight text-slate-950">{title}</h2>
                    {info && <InfoTip label={`About ${title}`}>{info}</InfoTip>}
                </div>
                {description && <p className="mt-0.5 max-w-2xl text-[13px] text-slate-500">{description}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
    );
}

/* ---------------------------------- Shell --------------------------------- */

export default function SuperAdminDashboard({
    auth,
    flash,
    pages = [],
    editor = null,
    revisions = [],
    media = [],
    partnerSummary,
    insights = null,
    revenue = null,
    partnerPerformance = null,
    payouts = null,
    plans = null,
    mobile = null,
    activityLog = null,
    offers = null,
    offeringReviews = null,
    businessTypes = null,
    activity = [],
    mediaMaxKb,
}) {
    const mustChangePassword = Boolean(auth?.user?.password_change_required);
    const [chosenSection, setSection] = useState(() => {
        if (typeof window === "undefined") return "overview";
        return new URLSearchParams(window.location.search).get("section") || "overview";
    });
    // Accounts on a one-time password only see the account screen until they set their own.
    const section = mustChangePassword ? "account" : chosenSection;
    // The server sends the draft for one page at a time; follow whichever page it sent.
    const [selectedKey, setSelectedKey] = useState(() => editor?.key || "home");
    const [loadingKey, setLoadingKey] = useState(null);
    const [insightsLoading, setInsightsLoading] = useState(false);
    const [activityLoading, setActivityLoading] = useState(false);
    const [offersLoading, setOffersLoading] = useState(false);
    const [offeringsLoading, setOfferingsLoading] = useState(false);
    const [revenueLoading, setRevenueLoading] = useState(false);
    const [performanceLoading, setPerformanceLoading] = useState(false);
    const [payoutsLoading, setPayoutsLoading] = useState(false);
    const [mobileNav, setMobileNav] = useState(false);
    const [paletteOpen, setPaletteOpen] = useState(false);
    const [dirty, setDirty] = useState(false);

    useEffect(() => {
        if (flash?.success) toast.success(flash.success);
        if (flash?.error) toast.error(flash.error);
    }, [flash]);

    // Opening the content section from a URL that has no draft loaded yet.
    useEffect(() => {
        if (section === "content" && !editor && !loadingKey) go("content", selectedKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [section]);

    // Warn before leaving the browser tab with unsaved edits.
    useEffect(() => {
        if (!dirty) return undefined;
        const handler = (event) => {
            event.preventDefault();
            event.returnValue = "";
        };
        window.addEventListener("beforeunload", handler);
        return () => window.removeEventListener("beforeunload", handler);
    }, [dirty]);

    // Ctrl/⌘ + K opens the quick-jump palette.
    useEffect(() => {
        if (mustChangePassword) return undefined;
        const onKey = (event) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                setPaletteOpen((open) => !open);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [mustChangePassword]);

    const go = useCallback(
        (nextSection, pageKey) => {
            if (dirty && !window.confirm("You have unsaved changes. Leave without saving?")) return;
            setDirty(false);
            setSection(nextSection);
            setMobileNav(false);
            setPaletteOpen(false);
            window.scrollTo({ top: 0 });

            if (nextSection === "insights") {
                if (insights) {
                    window.history.replaceState(window.history.state, "", `/super-admin?section=insights&range=${insights.range}`);
                } else {
                    router.get("/super-admin", { section: "insights" }, { only: ["insights"], preserveState: true, preserveScroll: true, replace: true });
                }
                return;
            }

            if (nextSection === "offers") {
                if (offers) {
                    const q = offers.filters?.q ? `&q=${encodeURIComponent(offers.filters.q)}` : "";
                    window.history.replaceState(window.history.state, "", `/super-admin?section=offers&period=${offers.filters?.period || "all"}${q}`);
                } else {
                    router.get("/super-admin", { section: "offers" }, { only: ["offers"], preserveState: true, preserveScroll: true, replace: true });
                }
                return;
            }

            if (nextSection === "business-types") {
                // Always fetch: partners may have typed new types since.
                router.get("/super-admin", { section: "business-types" }, { only: ["businessTypes"], preserveState: true, preserveScroll: true, replace: true });
                return;
            }

            if (nextSection === "offerings") {
                // Always fetch: the queue changes as partners add and edit offerings.
                router.get("/super-admin", { section: "offerings" }, { only: ["offeringReviews"], preserveState: true, preserveScroll: true, replace: true });
                return;
            }

            if (nextSection === "plans") {
                if (plans) {
                    window.history.replaceState(window.history.state, "", `/super-admin?section=plans`);
                } else {
                    router.get("/super-admin", { section: "plans" }, { only: ["plans"], preserveState: true, preserveScroll: true, replace: true });
                }
                return;
            }

            if (nextSection === "mobile") {
                if (mobile) {
                    window.history.replaceState(window.history.state, "", `/super-admin?section=mobile`);
                } else {
                    router.get("/super-admin", { section: "mobile" }, { only: ["mobile"], preserveState: true, preserveScroll: true, replace: true });
                }
                return;
            }

            if (nextSection === "revenue") {
                if (revenue) {
                    window.history.replaceState(window.history.state, "", `/super-admin?section=revenue&range=${revenue.range}`);
                } else {
                    router.get("/super-admin", { section: "revenue" }, { only: ["revenue"], preserveState: true, preserveScroll: true, replace: true });
                }
                return;
            }

            if (nextSection === "partner-performance" || nextSection === "payouts") {
                const prop = nextSection === "payouts" ? "payouts" : "partnerPerformance";
                const loaded = nextSection === "payouts" ? payouts : partnerPerformance;
                if (loaded) {
                    window.history.replaceState(window.history.state, "", `/super-admin?section=${nextSection}&period=${loaded.period.key}`);
                } else {
                    router.get("/super-admin", { section: nextSection }, { only: [prop], preserveState: true, preserveScroll: true, replace: true });
                }
                return;
            }

            if (nextSection === "activity") {
                if (activityLog) {
                    window.history.replaceState(window.history.state, "", `/super-admin?section=activity`);
                } else {
                    router.get("/super-admin", { section: "activity" }, { only: ["activityLog"], preserveState: true, preserveScroll: true, replace: true });
                }
                return;
            }

            if (nextSection !== "content") {
                window.history.replaceState(window.history.state, "", `/super-admin?section=${nextSection}`);
                return;
            }

            const key = pageKey || selectedKey;
            setSelectedKey(key);
            if (editor?.key === key) {
                window.history.replaceState(window.history.state, "", `/super-admin?section=content&page=${key}`);
                return;
            }
            // Fetch just this page's draft; every other prop stays as it is.
            setLoadingKey(key);
            router.get(
                "/super-admin",
                { section: "content", page: key },
                {
                    only: ["editor"],
                    preserveState: true,
                    preserveScroll: true,
                    replace: true,
                    onFinish: () => setLoadingKey(null),
                },
            );
        },
        [dirty, selectedKey, editor?.key, insights, revenue, partnerPerformance, payouts, plans, mobile, activityLog],
    );

    const changePerformancePeriod = (period) => {
        setPerformanceLoading(true);
        router.get(
            "/super-admin",
            { section: "partner-performance", period },
            { only: ["partnerPerformance"], preserveState: true, preserveScroll: true, replace: true, onFinish: () => setPerformanceLoading(false) },
        );
    };

    const changePayoutMonth = (period) => {
        setPayoutsLoading(true);
        router.get(
            "/super-admin",
            { section: "payouts", period },
            { only: ["payouts"], preserveState: true, preserveScroll: true, replace: true, onFinish: () => setPayoutsLoading(false) },
        );
    };

    const openPayoutsFor = (period) => {
        setSection("payouts");
        window.scrollTo({ top: 0 });
        changePayoutMonth(period);
    };

    // Period and search refetch only the offers; the current numbers stay up, dimmed.
    const changeOffers = (filters) => {
        setOffersLoading(true);
        router.get(
            "/super-admin",
            Object.fromEntries(Object.entries({ section: "offers", ...filters }).filter(([, v]) => v !== undefined && v !== "")),
            { only: ["offers"], preserveState: true, preserveScroll: true, replace: true, onFinish: () => setOffersLoading(false) },
        );
    };

    // Status, search and page refetch only the review queue.
    const changeOfferings = (filters) => {
        setOfferingsLoading(true);
        router.get(
            "/super-admin",
            Object.fromEntries(Object.entries({ section: "offerings", ...filters }).filter(([, v]) => v !== undefined && v !== "")),
            { only: ["offeringReviews"], preserveState: true, preserveScroll: true, replace: true, onFinish: () => setOfferingsLoading(false) },
        );
    };

    const changeRevenueRange = (range) => {
        setRevenueLoading(true);
        router.get(
            "/super-admin",
            { section: "revenue", range },
            { only: ["revenue"], preserveState: true, preserveScroll: true, replace: true, onFinish: () => setRevenueLoading(false) },
        );
    };

    // Filters and paging refetch only the log; the current page stays up, dimmed.
    const changeActivity = (filters) => {
        const params = Object.fromEntries(
            Object.entries({ section: "activity", ...filters }).filter(([, v]) => v !== "" && v !== null && v !== undefined),
        );
        if (params.p === 1) delete params.p;
        setActivityLoading(true);
        router.get("/super-admin", params, {
            only: ["activityLog"],
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onFinish: () => setActivityLoading(false),
        });
    };

    // Switching the insights range refetches only the insights prop; the old charts stay up, dimmed.
    const changeRange = (range) => {
        setInsightsLoading(true);
        router.get(
            "/super-admin",
            { section: "insights", range },
            { only: ["insights"], preserveState: true, preserveScroll: true, replace: true, onFinish: () => setInsightsLoading(false) },
        );
    };

    const draftPages = pages.filter((p) => p.has_draft);

    // Same headings, order and look as the RAVU admin console's sidebar.
    const groups = [
        {
            label: "Operations",
            items: [
                { id: "overview", label: "Overview", icon: BarChart3 },
                { id: "partners", label: "Partners", icon: Building2 },
                { id: "offerings", label: "Offering reviews", icon: Package, badge: partnerSummary?.offerings_to_review || null },
                { id: "business-types", label: "Business categories", icon: Tags },
                { id: "activity", label: "Activity log", icon: ScrollText },
            ],
        },
        {
            label: "Ecosystem",
            items: [
                { id: "offers", label: "Offers & codes", icon: TicketPercent },
                { id: "plans", label: "Memberships", icon: Layers },
                { id: "revenue", label: "Revenue", icon: CircleDollarSign },
                { id: "mobile", label: "Mobile app", icon: Smartphone },
            ],
        },
        {
            label: "Management",
            items: [
                { id: "content", label: "Website content", icon: FileText, badge: draftPages.length || null },
                { id: "account", label: "Account & security", icon: UserCog },
            ],
        },
    ]
        .map((group) => ({ ...group, items: group.items.filter((item) => !mustChangePassword || item.id === "account") }))
        .filter((group) => group.items.length);

    const allItems = groups.flatMap((g) => g.items);
    const current = allItems.find((n) => n.id === section);
    const currentGroup = groups.find((g) => g.items.some((i) => i.id === section))?.label;

    return (
        <div className="flex min-h-screen bg-[#f5f7fb] text-slate-800 antialiased">
            <Head title={`${current?.label || "Admin"} — RAVU Admin`} />
            <SessionTimeout />

            {/* ------------------------------ Sidebar ------------------------------ */}
            <aside
                className={`fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col bg-[#040D35] text-white transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${mobileNav ? "translate-x-0" : "-translate-x-full"}`}
            >
                <div className="flex items-center justify-between px-6 pb-5 pt-6">
                    <Link href="/" className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                        <span className="text-[30px] font-bold leading-none tracking-[-0.02em] text-white">Ravu</span>
                        <span className="rounded-full bg-white px-3 py-1 text-[11px] font-bold tracking-wide text-[#040D35]">ADMIN</span>
                    </Link>
                    <button type="button" onClick={() => setMobileNav(false)} className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white lg:hidden" aria-label="Close menu">
                        <X size={18} />
                    </button>
                </div>

                {!mustChangePassword && (
                    <div className="px-4 pb-1">
                        <button
                            type="button"
                            onClick={() => setPaletteOpen(true)}
                            className="flex w-full items-center gap-2.5 rounded-xl bg-white/[0.07] px-3.5 py-2.5 text-[13.5px] text-white/70 transition hover:bg-white/[0.11] hover:text-white"
                        >
                            <Search size={16} />
                            <span className="flex-1 text-left">Jump to…</span>
                            <Kbd dark>⌘K</Kbd>
                        </button>
                    </div>
                )}

                <nav className="flex-1 overflow-y-auto px-4 pb-4" aria-label="Admin">
                    {groups.map((group) => (
                        <div key={group.label} className="mt-5 first:mt-4">
                            <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-[0.04em] text-[#5B8CFF]">{group.label}</p>
                            <div className="space-y-1">
                                {group.items.map((item) => {
                                    const Icon = item.icon;
                                    const active = section === item.id;
                                    return (
                                        <div key={item.id}>
                                            <button
                                                type="button"
                                                onClick={() => go(item.id)}
                                                aria-current={active ? "page" : undefined}
                                                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-[15px] transition ${active ? "bg-white font-semibold text-[#040D35]" : "font-medium text-white/90 hover:bg-white/[0.07] hover:text-white"}`}
                                            >
                                                <span className="flex items-center gap-3.5">
                                                    <Icon size={19} strokeWidth={1.8} className={active ? "text-[#040D35]" : "text-white/85"} />
                                                    {item.label}
                                                </span>
                                                {item.badge && (
                                                    <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-[#2F6BFF] px-1.5 text-[12px] font-bold text-white" title="Pages with unpublished changes">
                                                        {item.badge}
                                                    </span>
                                                )}
                                            </button>

                                            {item.id === "content" && active && (
                                                <div className="mb-1 ml-[25px] mt-1.5 border-l border-white/15 pl-3">
                                                    {pages.map((page) => (
                                                        <button
                                                            key={page.key}
                                                            type="button"
                                                            onClick={() => go("content", page.key)}
                                                            aria-current={selectedKey === page.key ? "page" : undefined}
                                                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[13px] transition ${selectedKey === page.key ? "bg-white/[0.1] font-semibold text-white" : "text-white/65 hover:text-white"}`}
                                                        >
                                                            <span className="truncate">{page.label}</span>
                                                            {page.has_draft && <span className="ml-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" title="Unpublished changes" />}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </nav>

                <div className="px-4 pb-5 pt-2">
                    <button
                        type="button"
                        onClick={() => go("account")}
                        className="flex w-full items-center gap-3 rounded-2xl bg-white/[0.07] p-3 text-left transition hover:bg-white/[0.11]"
                    >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[15px] font-bold text-[#040D35]">
                            {(auth?.user?.name || "A").trim().charAt(0).toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14px] font-semibold text-white">{auth?.user?.name}</span>
                            <span className="block truncate text-[12px] text-[#8FA9FF]">{auth?.user?.email}</span>
                        </span>
                        <ChevronRight size={16} className="shrink-0 text-white/60" />
                    </button>

                    <a href="/" target="_blank" rel="noreferrer" className="mt-3 flex items-center gap-3.5 rounded-xl px-3.5 py-2 text-[14.5px] font-medium text-white/90 transition hover:bg-white/[0.07] hover:text-white">
                        <Globe2 size={18} strokeWidth={1.8} className="text-white/85" /> View live website
                        <ArrowUpRight size={14} className="ml-auto text-white/50" />
                    </a>
                    <Link href="/logout" method="post" as="button" className="flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2 text-[14.5px] font-medium text-white/90 transition hover:bg-white/[0.07] hover:text-white">
                        <LogOut size={18} strokeWidth={1.8} className="text-white/85" /> Sign out
                    </Link>
                    <p className="mt-3 px-3.5 text-[11px] font-bold uppercase tracking-[0.04em] text-[#5B8CFF]">RAVU website console</p>
                </div>
            </aside>

            {mobileNav && <div className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] lg:hidden" onClick={() => setMobileNav(false)} aria-hidden="true" />}

            {/* ------------------------------- Main -------------------------------- */}
            <div className="min-w-0 flex-1">
                <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/80 px-4 backdrop-blur-xl sm:px-8">
                    <button type="button" onClick={() => setMobileNav(true)} className="-ml-1 rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open menu">
                        <Menu size={20} />
                    </button>
                    <div className="min-w-0 flex-1">
                        <nav className="flex items-center gap-1.5 text-[12.5px] text-slate-500" aria-label="Breadcrumb">
                            <span className="hidden sm:inline">Admin</span>
                            {currentGroup && (
                                <>
                                    <ChevronRight size={13} className="hidden text-slate-300 sm:inline" />
                                    <span className="hidden sm:inline">{currentGroup}</span>
                                </>
                            )}
                        </nav>
                        <h1 className="truncate text-[15px] font-semibold tracking-tight text-slate-900 sm:text-base">{current?.label}</h1>
                    </div>

                    {!mustChangePassword && (
                        <button
                            type="button"
                            onClick={() => setPaletteOpen(true)}
                            className="hidden w-64 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-[13px] text-slate-400 transition hover:border-slate-300 hover:bg-white md:flex"
                        >
                            <Search size={15} />
                            <span className="flex-1 text-left">Search pages & sections</span>
                            <Kbd>⌘K</Kbd>
                        </button>
                    )}
                    {!mustChangePassword && (
                        <button type="button" onClick={() => setPaletteOpen(true)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden" aria-label="Search">
                            <Search size={18} />
                        </button>
                    )}
                    <span className="hidden sm:block">
                        <a href="/" target="_blank" rel="noreferrer" className={`${btn.secondary} !py-1.5`}>
                            <ExternalLink size={14} /> View site
                        </a>
                    </span>
                    <button type="button" onClick={() => go("account")} className="rounded-full focus:outline-none focus-visible:ring-4 focus-visible:ring-[#111D38]/20" aria-label="My account" title={auth?.user?.email}>
                        <Avatar name={auth?.user?.name} />
                    </button>
                </header>

                <main key={section} className="w-full px-4 py-5 motion-safe:animate-rise sm:px-8 sm:py-6">
                    {section === "overview" && (
                        <Overview user={auth?.user} pages={pages} partnerSummary={partnerSummary} activity={activity} go={go} />
                    )}
                    {section === "content" &&
                        (editor && editor.key === selectedKey && !loadingKey ? (
                            <ContentWorkspace
                                key={selectedKey}
                                page={pages.find((p) => p.key === selectedKey)}
                                pages={pages}
                                draft={editor.draft}
                                media={[]}
                                mediaMaxKb={0}
                                onDirtyChange={setDirty}
                                onSwitchPage={(key) => go("content", key)}
                            />
                        ) : (
                            <EditorSkeleton label={pages.find((p) => p.key === selectedKey)?.label} />
                        ))}
                    {section === "business-types" && <BusinessTypes data={businessTypes} />}
                    {section === "offerings" && <OfferingReviews data={offeringReviews} loading={offeringsLoading} onChange={changeOfferings} />}
                    {section === "offers" && <OfferTracking data={offers} loading={offersLoading} onChange={changeOffers} />}
                    {section === "revenue" && <MembershipRevenue revenue={revenue} loading={revenueLoading} onRangeChange={changeRevenueRange} />}
                    {section === "plans" && <MembershipPlans data={plans} onViewRevenue={() => go("revenue")} />}
                    {section === "mobile" && <MobileApp mobile={mobile} />}
                    {section === "partners" && <PartnersPanel summary={partnerSummary} />}
                    {section === "activity" && <ActivityLog log={activityLog} loading={activityLoading} onChange={changeActivity} />}
                    {section === "account" && <AccountPanel user={auth?.user} mustChangePassword={mustChangePassword} />}
                </main>
            </div>

            {paletteOpen && <CommandPalette groups={groups} pages={pages} onClose={() => setPaletteOpen(false)} go={go} />}
        </div>
    );
}

/* ----------------------------- Command palette ---------------------------- */

function CommandPalette({ groups, pages, go, onClose }) {
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(0);
    const listRef = useRef(null);

    const items = useMemo(() => {
        const all = [
            ...groups.flatMap((g) => g.items.map((item) => ({ id: `s-${item.id}`, group: "Go to", label: item.label, icon: item.icon, run: () => go(item.id) }))),
            ...pages.map((page) => ({
                id: `p-${page.key}`,
                group: "Edit website page",
                label: page.label,
                hint: page.path,
                icon: FileText,
                run: () => go("content", page.key),
            })),
            { id: "a-site", group: "Actions", label: "View live website", icon: Globe2, run: () => window.open("/", "_blank", "noopener") },
        ];
        const q = query.trim().toLowerCase();
        return q ? all.filter((i) => `${i.label} ${i.hint || ""} ${i.group}`.toLowerCase().includes(q)) : all;
    }, [groups, pages, go, query]);

    useEffect(() => setActive(0), [query]);
    useEffect(() => {
        listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
    }, [active]);

    const onKeyDown = (event) => {
        if (event.key === "Escape") onClose();
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((i) => Math.min(i + 1, items.length - 1));
        }
        if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
        }
        if (event.key === "Enter" && items[active]) {
            event.preventDefault();
            items[active].run();
            onClose();
        }
    };

    let lastGroup = null;
    return (
        <div className="fixed inset-0 z-[90] flex items-start justify-center bg-slate-950/40 p-4 pt-[12vh] backdrop-blur-sm" onMouseDown={onClose} role="dialog" aria-modal="true" aria-label="Quick jump">
            <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_24px_64px_-12px_rgba(15,23,42,0.35)] motion-safe:animate-pop" onMouseDown={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-3 border-b border-slate-100 px-4">
                    <Search size={18} className="text-slate-400" />
                    <input
                        autoFocus
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={onKeyDown}
                        placeholder="Search pages, sections and actions…"
                        className="h-14 flex-1 bg-transparent text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                    <Kbd>Esc</Kbd>
                </div>
                <div ref={listRef} className="max-h-[50vh] overflow-y-auto p-2">
                    {items.length === 0 && <p className="px-3 py-8 text-center text-sm text-slate-500">No matches for “{query}”.</p>}
                    {items.map((item, index) => {
                        const Icon = item.icon;
                        const header = item.group !== lastGroup ? item.group : null;
                        lastGroup = item.group;
                        return (
                            <div key={item.id}>
                                {header && <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400 first:pt-1">{header}</p>}
                                <button
                                    type="button"
                                    data-index={index}
                                    onMouseMove={() => setActive(index)}
                                    onClick={() => {
                                        item.run();
                                        onClose();
                                    }}
                                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${index === active ? "bg-[#111D38]/[0.06] text-slate-950" : "text-slate-700"}`}
                                >
                                    <span className={`flex h-8 w-8 items-center justify-center rounded-lg border ${index === active ? "border-[#111D38]/20 bg-white text-[#111D38]" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
                                        <Icon size={15} />
                                    </span>
                                    <span className="flex-1 font-medium">{item.label}</span>
                                    {item.hint && <span className="text-xs text-slate-400">{item.hint}</span>}
                                    {index === active && <CornerDownLeft size={14} className="text-slate-400" />}
                                </button>
                            </div>
                        );
                    })}
                </div>
                <div className="flex items-center gap-4 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11.5px] text-slate-500">
                    <span className="flex items-center gap-1.5">
                        <Kbd>↑</Kbd>
                        <Kbd>↓</Kbd> navigate
                    </span>
                    <span className="flex items-center gap-1.5">
                        <Kbd>↵</Kbd> open
                    </span>
                </div>
            </div>
        </div>
    );
}

/* -------------------------------- Overview -------------------------------- */

function Overview({ user, pages, partnerSummary, activity, go }) {
    const feed = activity.slice(0, 8);

    const drafts = pages.filter((p) => p.has_draft).length;
    const customised = pages.filter((p) => p.is_customised).length;
    const firstName = (user?.name || "").split(/\s+/)[0];
    const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

    const stats = [
        { label: "Partner accounts", value: partnerSummary?.total || 0, hint: "Merchant accounts in the RAVU app", icon: Building2, tone: "bg-blue-50 text-blue-600 ring-blue-600/10", action: () => go("partners") },
        { label: "Active partners", value: partnerSummary?.active || 0, hint: "Accounts that can sign in", icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-600 ring-emerald-600/10", action: () => go("partners") },
        { label: "New this month", value: partnerSummary?.new_this_month || 0, hint: "Partner sign-ups this month", icon: Users, tone: "bg-amber-50 text-amber-600 ring-amber-600/10", action: () => go("partners") },
        { label: "Unpublished pages", value: drafts, hint: "Drafts not yet live", icon: FileText, tone: "bg-violet-50 text-violet-600 ring-violet-600/10", action: () => go("content") },
    ];

    const summary = drafts === 0 ? "Everything is up to date. Nothing needs your attention right now." : `${plural(drafts, "page")} with unpublished changes.`;

    return (
        <div className="space-y-4">
            <section className="rounded-2xl bg-[#111D38] px-5 py-5 text-white sm:px-7">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="max-w-xl">
                        <p className="flex items-center gap-2 text-[12.5px] font-medium text-blue-100/80">
                            <CalendarDays size={14} /> {today}
                        </p>
                        <h2 className="mt-1 text-[22px] font-semibold leading-tight tracking-tight text-white sm:text-2xl">
                            {greeting()}
                            {firstName ? `, ${firstName}` : ""}
                        </h2>
                        <p className="mt-1 text-[13.5px] leading-relaxed text-blue-50/85">{summary}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => go("partners")} className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-[13px] font-semibold text-[#111D38] transition hover:bg-blue-50">
                            <Building2 size={15} /> Partner accounts
                        </button>
                        <button type="button" onClick={() => go("content")} className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-semibold text-white ring-1 ring-inset ring-white/30 transition hover:bg-white/10">
                            <Sparkles size={15} /> Edit website
                        </button>
                    </div>
                </div>
            </section>

            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {stats.map((stat) => {
                    const Icon = stat.icon;
                    return (
                        <button
                            key={stat.label}
                            type="button"
                            onClick={stat.action}
                            title={stat.hint}
                            className="group flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-3 text-left transition hover:border-slate-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#111D38]/15"
                        >
                            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${stat.tone}`}>
                                <Icon size={17} />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-[12px] font-medium leading-tight text-slate-500">{stat.label}</span>
                                <span className="block text-xl font-semibold leading-tight tracking-tight text-slate-950">{stat.value}</span>
                            </span>
                            <ArrowUpRight size={15} className="hidden shrink-0 text-slate-300 transition group-hover:text-slate-500 sm:block" />
                        </button>
                    );
                })}
            </div>

            <div className="grid items-start gap-4 xl:grid-cols-3">
                <div className="space-y-4 xl:col-span-2">
                    <Card
                        title="Newest partner accounts"
                        info="Merchant accounts in the RAVU app, newest first."
                        action={
                            <button type="button" onClick={() => go("partners")} className={btn.ghost}>
                                View all <ArrowRight size={14} />
                            </button>
                        }
                    >
                        <PartnerList items={(partnerSummary?.recent || []).slice(0, 6)} />
                    </Card>
                </div>

                <div className="space-y-4">
                    <Card
                        title="Website"
                        description={`${customised} of ${pages.length} pages edited in the CMS`}
                        action={
                            <button type="button" onClick={() => go("content")} className={btn.ghost}>
                                Edit <ArrowRight size={14} />
                            </button>
                        }
                    >
                        <div className="px-4 sm:px-5">
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                                <div className="h-full rounded-full bg-[#111D38]" style={{ width: `${pages.length ? (customised / pages.length) * 100 : 0}%` }} />
                            </div>
                        </div>
                        <ul className="mt-2.5 border-t border-slate-100 p-1.5">
                            {pages.map((page) => (
                                <li key={page.key}>
                                    <button type="button" onClick={() => go("content", page.key)} className="group flex w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left transition hover:bg-slate-50">
                                        <span className={`h-2 w-2 shrink-0 rounded-full ${page.has_draft ? "bg-amber-400" : page.is_customised ? "bg-emerald-500" : "bg-slate-300"}`} />
                                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-700 group-hover:text-slate-950">{page.label}</span>
                                        <span className="shrink-0 text-[11.5px] text-slate-400">
                                            {page.has_draft ? <span className="font-medium text-amber-700">Draft</span> : page.published_at ? relative(page.published_at) : "Default"}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </Card>

                    <Card
                        title="Recent activity"
                        action={
                            <button type="button" onClick={() => go("activity")} className={btn.ghost}>
                                View all <ArrowRight size={14} />
                            </button>
                        }
                    >
                        {feed.length === 0 ? (
                            <EmptyState icon={History} title="No activity yet" text="Publishing and partner events will appear here." />
                        ) : (
                            <ol className="relative px-4 pb-3 sm:px-5">
                                <span aria-hidden="true" className="absolute bottom-6 left-[27px] top-2 w-px bg-slate-200 sm:left-[31px]" />
                                {feed.map((event) => {
                                    const style = categoryStyle(event);
                                    const Icon = style.icon;
                                    return (
                                        <li key={event.id} className="relative flex gap-3 py-1.5">
                                            <span className={`relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ring-4 ring-white ${style.tone}`}>
                                                <Icon size={12} />
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-[13px] leading-snug text-slate-800">{event.description}</p>
                                                <p className="mt-0.5 text-[11.5px] text-slate-400">
                                                    {event.user?.name || "System"} · {relative(event.created_at)}
                                                </p>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ol>
                        )}
                    </Card>
                </div>
            </div>
        </div>
    );
}

/* ----------------------------- Partner accounts ---------------------------- */

const BUSINESS_TONES = {
    pending: "bg-amber-50 text-amber-700",
    approved: "bg-emerald-50 text-emerald-700",
    rejected: "bg-rose-50 text-rose-700",
    suspended: "bg-rose-50 text-rose-700",
    archived: "bg-slate-100 text-slate-600",
};

const BUSINESS_LABELS = { pending: "Awaiting review", approved: "Approved", rejected: "Changes needed", suspended: "Suspended", archived: "Archived" };

function PartnerBusiness({ business }) {
    if (!business) {
        return <p className="mt-2 text-[12px] text-slate-400">No business registered yet.</p>;
    }
    const required = business.documents.filter((doc) => doc.required);
    const uploaded = required.filter((doc) => doc.url).length;
    return (
        <div className="mt-2 rounded-lg border border-slate-200/80 bg-slate-50/60 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="min-w-0 truncate text-[13px] font-semibold text-slate-900">{business.name}</p>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${BUSINESS_TONES[business.status] || BUSINESS_TONES.archived}`}>
                    {BUSINESS_LABELS[business.status] || business.status}
                </span>
                <span className="text-[11.5px] text-slate-500">
                    Required documents {uploaded}/{required.length}
                </span>
            </div>
            <p className="mt-1 text-[12px] text-slate-500">
                {[business.category, business.tin && `TIN ${business.tin}`, business.licence && `Licence ${business.licence}`].filter(Boolean).join(" · ")}
                {business.licence_expires_on ? ` (expires ${business.licence_expires_on})` : ""}
            </p>
            {[true, false].map((isRequired) => (
            <div key={String(isRequired)} className="mt-3">
                <p className="mb-1 text-[11.5px] font-semibold text-slate-600">
                    {isRequired ? "Required for initial verification" : `Other documents — optional initially${business.supporting_documents_due_at ? `, due ${business.supporting_documents_due_at}` : ", upload within 7 days"}`}
                </p>
                <div className="flex flex-wrap gap-1.5">
                {business.documents.filter((doc) => doc.required === isRequired).map((doc) =>
                    doc.url ? (
                        <div key={doc.type} className="inline-flex flex-wrap items-center gap-1">
                            <a
                                href={doc.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11.5px] font-medium text-slate-700 hover:border-slate-300 hover:text-slate-950"
                            >
                                <FileText className="h-3.5 w-3.5 text-slate-400" />
                                {doc.label}
                                <ExternalLink className="h-3 w-3 text-slate-400" />
                            </a>
                            <DeletePartnerDocument key={doc.deletion?.version} document={doc.deletion} label={doc.label} />
                        </div>
                    ) : (
                        <span key={doc.type} className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-200 px-2 py-1 text-[11.5px] text-slate-400">
                            {doc.label}: missing
                        </span>
                    ),
                )}
                </div>
            </div>
            ))}
            <LicenceChecks business={business} />
            {business.branch_licences?.length > 0 && (
                <div className="mt-2.5 border-t border-slate-200/80 pt-2.5">
                    <p className="text-[11.5px] font-medium text-slate-500">
                        {business.branch_licences.length} of {business.branches} locations have their own licence
                    </p>
                    <ul className="mt-1.5 space-y-1">
                        {business.branch_licences.map((branch) => (
                            <li key={branch.label} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-slate-600">
                                <span className="font-medium text-slate-800">{branch.label}</span>
                                <span>
                                    Licence {branch.licence}
                                    {branch.licence_expires_on ? ` (expires ${branch.licence_expires_on})` : ""}
                                </span>
                                {branch.url ? (
                                    <div className="inline-flex flex-wrap items-center gap-1">
                                        <a
                                            href={branch.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11.5px] font-medium text-slate-700 hover:border-slate-300 hover:text-slate-950"
                                        >
                                            <FileText className="h-3.5 w-3.5 text-slate-400" />
                                            Licence
                                            <ExternalLink className="h-3 w-3 text-slate-400" />
                                        </a>
                                        <DeletePartnerDocument key={branch.deletion?.version} document={branch.deletion} label="Branch licence" />
                                    </div>
                                ) : (
                                    <span className="rounded-md border border-dashed border-slate-200 px-2 py-0.5 text-[11.5px] text-slate-400">Licence: missing</span>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}

function DeletePartnerDocument({ document, label }) {
    const [open, setOpen] = useState(false);
    const form = useForm({ current_password: "", version: document?.version, confirmed: false });
    if (!document) return null;

    if (!open) return (
        <button type="button" onClick={() => setOpen(true)} className="px-1 text-[11.5px] font-medium text-rose-700 hover:underline" aria-label={`Delete ${label}`}>
            Delete
        </button>
    );

    return (
        <form className="flex flex-wrap items-center gap-2 p-1 text-[12px]" onSubmit={(event) => {
            event.preventDefault();
            form.delete(document.url, {
                preserveScroll: true,
                onFinish: () => form.reset("current_password"),
            });
        }}>
            <label className="flex items-center gap-1">
                Password
                <input type="password" required autoComplete="current-password" value={form.data.current_password} onChange={(event) => form.setData("current_password", event.target.value)} className="w-28 rounded border border-slate-300 px-1" />
            </label>
            <label className="flex items-center gap-1">
                <input type="checkbox" required checked={form.data.confirmed} onChange={(event) => form.setData("confirmed", event.target.checked)} />
                Permanently delete {label}
            </label>
            <button type="submit" disabled={form.processing} className="font-semibold text-rose-700 disabled:opacity-50">Confirm deletion</button>
            <button type="button" disabled={form.processing} onClick={() => { form.reset(); form.clearErrors(); setOpen(false); }}>Cancel</button>
            {(form.errors.current_password || form.errors.confirmed) && <p role="alert" className="text-rose-700">{form.errors.current_password || form.errors.confirmed}</p>}
        </form>
    );
}

const LICENCE_CHECK = {
    PENDING: ["Checking", "bg-slate-100 text-slate-600"],
    VERIFIED: ["Verified", "bg-emerald-50 text-emerald-700"],
    REJECTED: ["Rejected", "bg-rose-50 text-rose-700"],
    MANUAL_REVIEW: ["Needs review", "bg-amber-50 text-amber-800"],
    EXPIRED: ["Expired", "bg-rose-50 text-rose-700"],
};

/**
 * The automatic licence checks of one business: what was read, the outcome, and for a licence
 * a person has to finish (handwritten paper licence, account on hold) a form to record it.
 */
function LicenceChecks({ business }) {
    const account = business.licence_account;
    const checks = business.licence_checks || [];
    const [releasing, setReleasing] = useState(false);
    if (!checks.length && account?.state !== "ON_HOLD") return null;

    const release = () => {
        if (!window.confirm(`Take ${business.name} off hold? Its failed-check count starts again and waiting licences are checked automatically.`)) return;
        router.post(`/super-admin/partner-businesses/${business.id}/licence-hold/release`, {}, {
            preserveScroll: true,
            onStart: () => setReleasing(true),
            onFinish: () => setReleasing(false),
        });
    };

    return (
        <div className="mt-2.5 space-y-2 border-t border-slate-200/80 pt-2.5">
            <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11.5px] font-medium text-slate-500">Licence check</p>
                {account?.state === "ON_HOLD" ? (
                    <>
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">On hold · {account.failed_retry_count} failed</span>
                        <button
                            type="button"
                            onClick={release}
                            disabled={releasing}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11.5px] font-medium text-slate-700 hover:border-slate-300 hover:text-slate-950 disabled:opacity-60"
                        >
                            {releasing ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCcw className="h-3 w-3" />}
                            Release hold
                        </button>
                    </>
                ) : (
                    account?.failed_retry_count > 0 && <span className="text-[11.5px] text-slate-500">{account.failed_retry_count} failed, {account.attempts_left} left before hold</span>
                )}
            </div>
            {checks.map((check) => (
                <LicenceCheckRow key={check.id} business={business} check={check} />
            ))}
        </div>
    );
}

function LicenceCheckRow({ business, check }) {
    const [label, tone] = LICENCE_CHECK[check.status] || [check.status, "bg-slate-100 text-slate-600"];
    const read = [
        check.license_number && `No. ${check.license_number}`,
        check.license_tin && `TIN ${check.license_tin}${check.tin && check.license_tin !== check.tin ? ` (business: ${check.tin})` : ""}`,
        check.expiry_date && `expires ${check.expiry_date}`,
        check.layout && `${check.layout} layout`,
    ].filter(Boolean);

    return (
        <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-2 text-[12px] text-slate-600">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-medium text-slate-800">{check.label}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${tone}`}>{label}</span>
                {check.version_number > 0 && <span className="text-[11px] text-slate-400">v{check.version_number}</span>}
            </div>
            {read.length > 0 && <p className="mt-1">{read.join(" · ")}</p>}
            {check.reason && check.status !== "VERIFIED" && <p className="mt-1 text-slate-500">{check.reason}</p>}
            {check.anomalies?.length > 0 && <p className="mt-1 text-amber-700">Check: {check.anomalies.join(" ")}</p>}
            {check.last_error && check.status === "PENDING" && <p className="mt-1 text-rose-700">Reader error, will retry: {check.last_error}</p>}
            {check.status === "MANUAL_REVIEW" && <LicenceReviewForm business={business} check={check} />}
        </div>
    );
}

function LicenceReviewForm({ business, check }) {
    const form = useForm({
        license_number: check.license_number || "",
        license_tin: check.license_tin || "",
        issue_date: check.issue_date || "",
        expiry_date: check.expiry_date || "",
    });
    const base = `/super-admin/partner-businesses/${business.id}/licences/${check.id}`;
    const input = "mt-0.5 w-full rounded-md border border-slate-200 px-2 py-1 text-[12px] text-slate-900 focus:border-[#111D38] focus:outline-none";
    const reject = () => {
        const note = window.prompt("Why can't this licence be accepted? The partner sees this note.", "");
        if (note === null) return;
        router.post(`${base}/reject`, { note }, { preserveScroll: true });
    };

    return (
        <form
            className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 sm:grid-cols-4"
            onSubmit={(e) => {
                e.preventDefault();
                form.post(`${base}/verify`, { preserveScroll: true });
            }}
        >
            <p className="col-span-full flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-600">
                Verify by hand
                <InfoTip label="About verifying by hand">Open the licence, type what it shows, and verify. The same TIN and date checks apply.</InfoTip>
            </p>
            {[
                ["license_number", "Licence number", "text"],
                ["license_tin", "TIN on licence", "text"],
                ["issue_date", "Issue date", "date"],
                ["expiry_date", "Expiry date", "date"],
            ].map(([field, text, type]) => (
                <label key={field} className="block text-[11px] font-medium text-slate-500">
                    {text}
                    <input type={type} value={form.data[field]} onChange={(e) => form.setData(field, e.target.value)} className={input} />
                    {form.errors[field] && <span className="mt-0.5 block text-rose-700">{form.errors[field]}</span>}
                </label>
            ))}
            <div className="col-span-full flex flex-wrap gap-1.5">
                <button type="submit" disabled={form.processing} className="inline-flex items-center gap-1 rounded-md bg-[#111D38] px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-[#0b1322] disabled:opacity-60">
                    {form.processing ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldCheck className="h-3 w-3" />}
                    Verify licence
                </button>
                <button type="button" onClick={reject} className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] font-medium text-rose-700 hover:border-rose-200">
                    <X className="h-3 w-3" />
                    Reject
                </button>
            </div>
        </form>
    );
}

function PartnerList({ items, detailed = false }) {
    if (!items.length) {
        return <EmptyState icon={Building2} title="No partner accounts yet" text="Businesses that sign up as partners appear here." />;
    }
    return (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {items.map((partner) => (
                <li key={partner.id} className={`flex gap-3 px-4 py-2.5 sm:px-5 ${detailed ? "items-start py-3.5" : "items-center"}`}>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[12px] font-semibold text-slate-600">
                        {(partner.name || "?")[0].toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-3">
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-[13.5px] font-semibold text-slate-900">{partner.name}</p>
                                <p className="truncate text-[12px] text-slate-500">
                                    {detailed
                                        ? [partner.email, partner.phone].filter(Boolean).join(" · ")
                                        : partner.business?.name || [partner.email, partner.phone].filter(Boolean).join(" · ")}
                                </p>
                            </div>
                            <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-medium capitalize ${partner.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                                {partner.status}
                            </span>
                            <span className="hidden w-24 text-right text-[12px] text-slate-400 sm:block">{relative(partner.created_at)}</span>
                        </div>
                        {detailed && <PartnerBusiness business={partner.business} />}
                    </div>
                </li>
            ))}
        </ul>
    );
}

function PartnersPanel({ summary }) {
    return (
        <div className="space-y-4">
            <SectionHeading
                eyebrow="Partners"
                title="Partner accounts"
                info="A partner is a RAVU app account with the merchant role. Partners register their business and upload documents from their dashboard; review the business in the RAVU Admin console. Documents open here and each opening is logged."
            />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                    ["Accounts", summary?.total || 0],
                    ["Active", summary?.active || 0],
                    ["New this month", summary?.new_this_month || 0],
                    ["Businesses awaiting review", summary?.businesses_pending || 0],
                    ["Licences needing a person", summary?.licences_to_review || 0],
                ].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
                        <span className="text-[12px] font-medium text-slate-500">{label}</span>
                        <span className="mt-0.5 block text-xl font-semibold tracking-tight text-slate-950 tabular-nums">{value}</span>
                    </div>
                ))}
            </div>
            <Card title="Newest accounts" info="Partners whose licence needs a person first, then the 12 most recent sign-ups, with their business and documents.">
                <PartnerList items={summary?.recent || []} detailed />
            </Card>
        </div>
    );
}

/* ---------------------------- Content workspace --------------------------- */

function EditorSkeleton({ label }) {
    return (
        <div className="space-y-3" aria-busy="true">
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
                <Loader2 size={18} className="animate-spin text-[#111D38]" />
                <p className="text-sm font-medium text-slate-600">Loading {label || "page"}…</p>
            </div>
            {[0, 1, 2].map((i) => (
                <div key={i} className="animate-pulse rounded-2xl border border-slate-200/80 bg-white p-4">
                    <div className="h-3.5 w-48 rounded-full bg-slate-200" />
                    {i === 0 && (
                        <div className="mt-6 space-y-4">
                            <div className="h-9 rounded-lg bg-slate-100" />
                            <div className="h-20 rounded-lg bg-slate-100" />
                            <div className="h-9 w-1/2 rounded-lg bg-slate-100" />
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}

function ContentWorkspace({ page, pages, draft, media, mediaMaxKb, onDirtyChange, onSwitchPage }) {
    const { errors = {} } = usePage().props;
    const serverDraft = useMemo(() => JSON.stringify(draft), [draft]);
    const [working, setWorking] = useState(() => clone(draft));
    const [busy, setBusy] = useState(false);

    // Re-sync when the server's draft changes (after save/publish/discard/restore).
    useEffect(() => {
        setWorking(clone(draft));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [serverDraft]);

    const dirty = useMemo(() => JSON.stringify(working) !== serverDraft, [working, serverDraft]);
    useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

    const differsFromLive = page.has_draft;
    // Stable identity so memoised editor fields only re-render when errors really change.
    const contentErrors = useMemo(() => Object.fromEntries(Object.entries(errors).filter(([k]) => k.startsWith("content"))), [errors]);

    const visit = (method, url, data, message) => {
        setBusy(true);
        router[method](url, data, {
            preserveScroll: true,
            preserveState: true,
            onError: () => toast.error("Some fields need attention."),
            onFinish: () => setBusy(false),
            ...(message ? { onSuccess: () => toast.success(message) } : {}),
        });
    };

    const save = () => visit("put", `/super-admin/content/${page.key}`, { content: working });

    // Ctrl/⌘ + S saves the draft.
    useEffect(() => {
        const onKey = (event) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
                event.preventDefault();
                if (dirty && !busy) save();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const publish = () => {
        if (!window.confirm(`Publish ${page.label}? Visitors will see these changes immediately.`)) return;
        visit("post", `/super-admin/content/${page.key}/publish`, { content: working });
    };
    const discard = () => {
        if (!window.confirm("Discard all unpublished changes to this page? The live version stays as it is.")) return;
        visit("delete", `/super-admin/content/${page.key}/draft`, {});
    };
    const resetToDefaults = () => {
        if (!window.confirm("Load the original website copy into the editor? Nothing changes until you save or publish.")) return;
        setWorking(clone(CONTENT_DEFAULTS[page.key]));
    };

    const state = dirty
        ? { label: "Unsaved changes", cls: "bg-rose-50 text-rose-700 ring-rose-600/15", dot: "bg-rose-500" }
        : differsFromLive
          ? { label: "Draft · not published", cls: "bg-amber-50 text-amber-800 ring-amber-600/20", dot: "bg-amber-500" }
          : { label: "Live", cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/15", dot: "bg-emerald-500" };

    return (
        <div className="space-y-4">
            <div className="sticky top-16 z-20 -mx-4 border-b border-slate-200/70 bg-[#f5f7fb]/90 px-4 py-3 backdrop-blur-xl sm:-mx-8 sm:px-8">
                <label className="mb-3 block lg:hidden">
                    <span className="sr-only">Page to edit</span>
                    <select
                        value={page.key}
                        onChange={(e) => onSwitchPage(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-[0_1px_2px_rgba(16,24,40,0.05)]"
                    >
                        {pages.map((p) => (
                            <option key={p.key} value={p.key}>
                                {p.label}
                                {p.has_draft ? " • draft" : ""}
                            </option>
                        ))}
                    </select>
                </label>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <h2 className="text-lg font-semibold tracking-tight text-slate-950">{page.label}</h2>
                            <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${state.cls}`}>
                                <span className={`h-1.5 w-1.5 rounded-full ${state.dot} ${dirty ? "motion-safe:animate-pulse" : ""}`} />
                                {state.label}
                            </span>
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[12.5px] text-slate-500">
                            <code className="rounded bg-white px-1.5 py-0.5 text-[11.5px] text-slate-600 ring-1 ring-slate-200">{page.path}</code>
                            <span>
                                {page.published_at ? `Published ${formatDate(page.published_at)} by ${page.published_by || "RAVU"}` : "Showing the original website copy"}
                                {page.has_draft && page.draft_updated_at && ` · draft saved ${relative(page.draft_updated_at)}`}
                            </span>
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={save} disabled={busy || !dirty} title="Save draft (Ctrl/⌘ + S)" className={btn.secondary}>
                            {busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save draft
                            <span className="hidden sm:inline-flex">
                                <Kbd>⌘S</Kbd>
                            </span>
                        </button>
                        <a
                            href={dirty ? undefined : `/super-admin/preview/${page.key}`}
                            target="_blank"
                            rel="noreferrer"
                            aria-disabled={dirty}
                            onClick={(e) => {
                                if (dirty) {
                                    e.preventDefault();
                                    toast("Save your draft first, then preview it.");
                                }
                            }}
                            className={`${btn.secondary} ${dirty ? "cursor-not-allowed opacity-45" : ""}`}
                        >
                            <Eye size={15} /> Preview
                        </a>
                        <button type="button" onClick={publish} disabled={busy || (!dirty && !differsFromLive)} className={btn.primary}>
                            <Send size={15} /> Publish
                        </button>
                    </div>
                </div>
            </div>

            {Object.keys(contentErrors).length > 0 && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800" role="alert">
                    <p className="font-semibold">Fix these fields before saving:</p>
                    <ul className="mt-1 list-disc pl-5">
                        {Object.values(contentErrors)
                            .slice(0, 6)
                            .map((message) => (
                                <li key={message}>{message}</li>
                            ))}
                    </ul>
                </div>
            )}

            <ContentEditor value={working} schema={CONTENT_DEFAULTS[page.key]} onChange={setWorking} errors={contentErrors} media={media} mediaMaxKb={mediaMaxKb} />

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
                {differsFromLive && (
                    <button type="button" onClick={discard} disabled={busy} className={`${btn.ghost} !text-rose-700 hover:!bg-rose-50`}>
                        <Undo2 size={14} /> Discard unpublished changes
                    </button>
                )}
                <button type="button" onClick={resetToDefaults} className={btn.ghost}>
                    <RotateCcw size={14} /> Load original website copy
                </button>
            </div>
        </div>
    );
}

/* ---------------------------- Media & history ----------------------------- */

const inputClass =
    "mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-[0_1px_2px_rgba(16,24,40,0.05)] placeholder:text-slate-400 focus:border-[#111D38] focus:outline-none focus:ring-4 focus:ring-[#111D38]/10";

function Field({ label, error, hint, ...props }) {
    return (
        <label className="block">
            <span className="flex items-center gap-1.5 text-[13px] font-medium text-slate-700">
                {label}
                {hint && <InfoTip label={`About ${label}`}>{hint}</InfoTip>}
            </span>
            <input className={`${inputClass} ${error ? "!border-rose-400 focus:!ring-rose-500/10" : ""}`} {...props} />
            {error && <span className="mt-1.5 block text-[12px] font-medium text-rose-600">{error}</span>}
        </label>
    );
}

function AccountPanel({ user, mustChangePassword }) {
    const profile = useForm({ name: user?.name || "", email: user?.email || "", current_password: "" });
    const password = useForm({ current_password: "", password: "", password_confirmation: "" });
    const emailChanged = profile.data.email.trim().toLowerCase() !== (user?.email || "").toLowerCase();

    const saveProfile = (event) => {
        event.preventDefault();
        profile.patch("/super-admin/account", {
            preserveScroll: true,
            onSuccess: () => profile.setData("current_password", ""),
        });
    };

    const savePassword = (event) => {
        event.preventDefault();
        password.put("/super-admin/account/password", {
            preserveScroll: true,
            onSuccess: () => password.reset(),
            onError: () => password.reset("password", "password_confirmation"),
        });
    };

    return (
        <div className="space-y-4">
            <SectionHeading eyebrow="Account" title="My account" info="Manage how you sign in to the RAVU admin console." />

            {mustChangePassword && (
                <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-amber-600 ring-1 ring-amber-200">
                        <ShieldCheck size={18} />
                    </span>
                    <div>
                        <p className="text-sm font-semibold">Set your own password to continue</p>
                        <p className="mt-0.5 text-[13px] text-amber-800/90">You signed in with a one-time password. Choose a new one below to open the rest of the admin console.</p>
                    </div>
                </div>
            )}

            <div className="grid items-start gap-4 lg:grid-cols-3">
                <Card bodyClassName="p-5">
                    <div className="flex flex-col items-center text-center">
                        <Avatar name={user?.name} size="lg" />
                        <p className="mt-4 text-base font-semibold text-slate-900">{user?.name}</p>
                        <p className="text-[13px] text-slate-500">{user?.email}</p>
                        <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#111D38]/[0.06] px-2.5 py-1 text-[11.5px] font-semibold text-[#111D38] ring-1 ring-inset ring-[#111D38]/15">
                            <ShieldCheck size={13} /> Super admin
                        </span>
                    </div>
                    <div className="mt-6 space-y-2 border-t border-slate-100 pt-5 text-[12.5px] text-slate-500">
                        <p className="flex items-center gap-2">
                            <KeyRound size={14} className="text-slate-400" /> Passwords need 12+ characters with letters and numbers.
                        </p>
                        <p className="flex items-center gap-2">
                            <Users size={14} className="text-slate-400" /> Your name appears on content you publish.
                        </p>
                    </div>
                </Card>

                <div className="space-y-4 lg:col-span-2">
                    <Card title="Password" info={mustChangePassword ? "Replace your one-time password." : "Change the password you sign in with."}>
                        <form onSubmit={savePassword} className="border-t border-slate-100 px-4 py-4 sm:px-5">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="sm:col-span-2">
                                    <Field
                                        label={mustChangePassword ? "One-time password" : "Current password"}
                                        type="password"
                                        autoComplete="current-password"
                                        value={password.data.current_password}
                                        onChange={(e) => password.setData("current_password", e.target.value)}
                                        error={password.errors.current_password}
                                        required
                                    />
                                </div>
                                <Field
                                    label="New password"
                                    type="password"
                                    autoComplete="new-password"
                                    value={password.data.password}
                                    onChange={(e) => password.setData("password", e.target.value)}
                                    error={password.errors.password}
                                    required
                                />
                                <Field
                                    label="Confirm new password"
                                    type="password"
                                    autoComplete="new-password"
                                    value={password.data.password_confirmation}
                                    onChange={(e) => password.setData("password_confirmation", e.target.value)}
                                    required
                                />
                            </div>
                            <div className="mt-4 flex justify-end">
                                <button type="submit" disabled={password.processing} className={btn.primary}>
                                    {password.processing ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />}
                                    {password.processing ? "Saving…" : "Change password"}
                                </button>
                            </div>
                        </form>
                    </Card>

                    {!mustChangePassword && (
                        <Card title="Sign-in details" info="Your email is what you sign in with.">
                            <form onSubmit={saveProfile} className="border-t border-slate-100 px-4 py-4 sm:px-5">
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field label="Name" autoComplete="name" value={profile.data.name} onChange={(e) => profile.setData("name", e.target.value)} error={profile.errors.name} required />
                                    <Field
                                        label="Email"
                                        type="email"
                                        autoComplete="email"
                                        value={profile.data.email}
                                        onChange={(e) => profile.setData("email", e.target.value)}
                                        error={profile.errors.email}
                                        hint={emailChanged ? "You'll sign in with this address from now on." : undefined}
                                        required
                                    />
                                    {emailChanged && (
                                        <div className="sm:col-span-2">
                                            <Field
                                                label="Current password"
                                                type="password"
                                                autoComplete="current-password"
                                                value={profile.data.current_password}
                                                onChange={(e) => profile.setData("current_password", e.target.value)}
                                                error={profile.errors.current_password}
                                                hint="Required to change your sign-in email."
                                                required
                                            />
                                        </div>
                                    )}
                                </div>
                                <div className="mt-4 flex justify-end">
                                    <button type="submit" disabled={profile.processing || !profile.isDirty} className={btn.primary}>
                                        {profile.processing ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                                        {profile.processing ? "Saving…" : "Save details"}
                                    </button>
                                </div>
                            </form>
                        </Card>
                    )}
                </div>
            </div>
        </div>
    );
}
