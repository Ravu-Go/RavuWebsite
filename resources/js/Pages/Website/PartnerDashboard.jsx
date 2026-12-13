import { Head, Link, router, useForm } from "@inertiajs/react";
import {
    ArrowRight,
    ArrowUpRight,
    BadgeCheck,
    Bell,
    Building2,
    CalendarDays,
    CheckCircle2,
    CircleAlert,
    Clock,
    LayoutDashboard,
    Loader2,
    LogOut,
    Mail,
    MapPin,
    Menu,
    Package,
    MessageCircle,
    Phone,
    QrCode,
    RotateCcw,
    Save,
    Search,
    Settings,
    ShieldCheck,
    Sparkles,
    Tag,
    UserRound,
    X,
    XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import logoImg from "../../../imgs/Logo.png";
import { useSiteContent } from "../../content";
import { BranchesPanel, BUSINESS_STATUS, BusinessPanel, RegistrationUnavailable, registrationProgress } from "../../Components/partner/BusinessRegistration";
import MemberOffers from "../../Components/partner/MemberOffers";
import MyOfferings from "../../Components/partner/MyOfferings";
import PortalSearch from "../../Components/partner/PortalSearch";
import SessionTimeout from "../../Components/SessionTimeout";
import InfoTip from "../../Components/InfoTip";

/* --------------------------------- Helpers -------------------------------- */

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const formatDate = (iso) => (iso ? dateFormat.format(new Date(iso)) : "");
const formatTime = (iso) => (iso ? timeFormat.format(new Date(iso)) : "");

const greeting = () => {
    const hour = new Date().getHours();
    return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};

const getInitials = (name = "") =>
    name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join("") || "R";

const inputClass =
    "min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-base font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 transition focus:border-[#111D38] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#111D38]/10 sm:text-sm";
const cardClass = "rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]";
const primaryButton =
    "inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#111D38] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_1px_2px_rgba(17,29,56,0.25),inset_0_1px_0_rgba(255,255,255,0.14)] transition hover:bg-[#1c2d57] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111D38] disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButton =
    "inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111D38] disabled:cursor-not-allowed disabled:opacity-50";

// What a Member ID check can say about a member.
const RESULTS = {
    active: {
        label: "Active member",
        verdict: "Apply member price",
        tone: "emerald",
        icon: CheckCircle2,
        advice: "Membership is active. Apply the agreed RAVU member price.",
    },
    expired: {
        label: "Membership ended",
        verdict: "Charge standard price",
        tone: "amber",
        icon: CircleAlert,
        advice: "This membership is not active. Charge the normal price; the member can renew in the RAVU app.",
    },
    no_membership: {
        label: "No membership",
        verdict: "Charge standard price",
        tone: "amber",
        icon: CircleAlert,
        advice: "This RAVU account has no membership. Charge the normal price; they can join in the RAVU app.",
    },
    not_found: {
        label: "Not found",
        verdict: "ID not recognised",
        tone: "rose",
        icon: XCircle,
        advice: "No RAVU member has this ID. Check the number in the member's RAVU app and try again.",
    },
};

const TONES = {
    emerald: {
        box: "border-emerald-200/90 bg-emerald-50/55",
        header: "border-emerald-200/70 bg-emerald-100/60",
        icon: "bg-emerald-600 text-white",
        pill: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20",
        dot: "bg-emerald-500",
        text: "text-emerald-800",
    },
    amber: {
        box: "border-amber-200/90 bg-amber-50/55",
        header: "border-amber-200/70 bg-amber-100/60",
        icon: "bg-amber-500 text-white",
        pill: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20",
        dot: "bg-amber-500",
        text: "text-amber-800",
    },
    rose: {
        box: "border-rose-200/90 bg-rose-50/55",
        header: "border-rose-200/70 bg-rose-100/60",
        icon: "bg-rose-600 text-white",
        pill: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20",
        dot: "bg-rose-500",
        text: "text-rose-800",
    },
};

/**
 * Partner portal: a RAVU app account with the partner (merchant) role.
 * Member ID checks, business registration (details, documents, branches), contact details and
 * updates are live, and partner offers are proposed here with their discount codes and tracked to redemption.
 */
/** Stable empty default, so the sync effect below does not loop when the prop is missing. */
const NO_DAYS = [];

export default function PartnerDashboard({
    account,
    notifications = [],
    checks = [],
    checks_last_30_days = 0,
    checks_last_7_days: checksByDay = NO_DAYS,
    business = null,
    business_available: businessAvailable = true,
    branches_available: branchesAvailable = true,
    documents = [],
    categories = [],
    areas = [],
    document_limit_kb: documentLimitKb = 5120,
    offers = [],
    offer_plans: offerPlans = [],
    offer_audiences: offerAudiences = [],
    offer_vehicle_types: offerVehicleTypes = [],
    can_propose_offers: canProposeOffers = false,
    offer_targeting_available: offerTargeting = false,
    offers_available: offersAvailable = true,
    offerings = [],
    offering_categories: offeringCategories = [],
    offerings_available: offeringsAvailable = true,
    can_manage_offerings: canManageOfferings = false,
    recent_activity: recentActivity = [],
    flash,
}) {
    const global = useSiteContent("global");
    const whatsapp = String(global?.chat?.whatsappNumber || "").replace(/\D/g, "");
    const whatsappHref = whatsapp
        ? `https://wa.me/${whatsapp}?text=${encodeURIComponent("Hello RAVU, I am a partner and have a question.")}`
        : null;

    const [activeTab, setActiveTab] = useState("overview");
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [memberCode, setMemberCode] = useState("");
    const [checking, setChecking] = useState(false);
    const [checkResult, setCheckResult] = useState(null);
    const [recentChecks, setRecentChecks] = useState(checks);
    const [checksFilter, setChecksFilter] = useState("all");
    const terminalInputRef = useRef(null);

    useEffect(() => setRecentChecks(checks), [checks]);
    const [weekChecks, setWeekChecks] = useState(checksByDay);
    useEffect(() => setWeekChecks(checksByDay), [checksByDay]);

    // Each response's flash, so the same message (e.g. two uploads) still shows twice.
    useEffect(() => {
        if (flash?.success) toast.success(flash.success);
        if (flash?.error) toast.error(flash.error);
    }, [flash]);

    // Close mobile drawer on Escape
    useEffect(() => {
        if (!mobileMenuOpen) return undefined;
        const onKeyDown = (e) => {
            if (e.key === "Escape") setMobileMenuOpen(false);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [mobileMenuOpen]);

    const form = useForm({
        name: account.name || "",
        phone: account.phone || "",
        preferred_communication: account.preferred_communication || "whatsapp",
    });

    const unread = notifications.filter((n) => !n.read_at).length;
    const firstName = (account.name || "").split(/\s+/)[0];
    const registration = registrationProgress(business, documents);
    const businessStatus = BUSINESS_STATUS[registration.status] || BUSINESS_STATUS.pending;

    const setupSteps = [
        { label: "Email confirmed", done: account.email_verified },
        { label: "Business details registered", done: registration.detailsDone, tab: "business", cta: "Register your business" },
        { label: `Documents uploaded (${registration.uploaded}/${registration.requiredCount})`, done: registration.businessDocumentsDone, tab: "business", cta: "Upload your documents" },
        ...(registration.branchLicencesNeeded
            ? [{
                  label: `Branch licences attached (${registration.branchLicencesNeeded - registration.branchLicencesMissing}/${registration.branchLicencesNeeded})`,
                  done: registration.branchLicencesMissing === 0,
                  tab: "branches",
                  cta: "Attach branch licences",
              }]
            : []),
        { label: "Phone number added", done: Boolean(account.phone), tab: "settings", cta: "Add your phone number" },
        { label: "Business approved by RAVU", done: registration.status === "approved" },
        { label: "First member discount live", done: offers.some((o) => o.state === "live"), tab: "offers", cta: "Create a member discount" },
    ];
    const completedSteps = setupSteps.filter((s) => s.done).length;
    const nextStep = setupSteps.find((step) => !step.done && step.tab);

    // What the top-bar search opened, so Products & Services can show that one offering.
    const [offeringQuery, setOfferingQuery] = useState("");
    const go = (tab, { query = "" } = {}) => {
        setOfferingQuery(tab === "offerings" ? query : "");
        setActiveTab(tab);
        setMobileMenuOpen(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const verifyMember = async (e, { codeOverride, stayOnTab = false } = {}) => {
        e?.preventDefault();
        const code = (codeOverride ?? memberCode).trim();
        if (!code || checking) return;
        if (codeOverride !== undefined) setMemberCode(code);
        if (!stayOnTab) setActiveTab("verify");
        setChecking(true);
        try {
            const { data } = await window.axios.post("/partner/members/verify", { code });
            setCheckResult(data);
            setRecentChecks((list) =>
                [{ id: `new-${Date.now()}`, code: data.code, name: data.name ?? null, result: data.result, checked_at: new Date().toISOString() }, ...list].slice(0, 12),
            );
            // The last day is today: count the new check in the 7-day chart too.
            setWeekChecks((days) =>
                days.map((day, i) =>
                    i === days.length - 1 ? { ...day, total: day.total + 1, active: day.active + (data.result === "active" ? 1 : 0) } : day,
                ),
            );
        } catch (error) {
            toast.error(
                error?.response?.status === 429
                    ? "Too many checks in a minute. Wait a moment and try again."
                    : "The check could not be completed. Please try again.",
            );
        } finally {
            setChecking(false);
        }
    };

    const resetCheck = () => {
        setMemberCode("");
        setCheckResult(null);
        terminalInputRef.current?.focus();
    };

    const saveAccount = (e) => {
        e.preventDefault();
        form.patch("/partner/account", { preserveScroll: true });
    };

    const navGroups = [
        {
            label: "Operations",
            items: [
                { id: "overview", label: "Partner Overview", icon: LayoutDashboard },
                { id: "verify", label: "Verify Member ID", icon: QrCode, pill: "Live", pillTone: "emerald" },
            ],
        },
        {
            label: "Business",
            items: [
                { id: "business", label: "Business Registration", icon: Building2, pill: businessStatus.short, pillTone: registration.status === "approved" ? "emerald" : registration.status === "rejected" ? "rose" : "blue" },
                { id: "branches", label: "Branches & Stations", icon: MapPin, pill: registration.branches > 0 ? String(registration.branches) : undefined },
                { id: "offerings", label: "Products & Services", icon: Package, pill: offerings.some((o) => o.status === "active") ? String(offerings.filter((o) => o.status === "active").length) : undefined },
                { id: "offers", label: "Discounts & Offers", icon: Tag, pill: offers.some((o) => o.state === "live") ? `${offers.filter((o) => o.state === "live").length} live` : undefined, pillTone: "emerald" },
            ],
        },
        {
            label: "Account",
            items: [
                { id: "settings", label: "Partner Profile", icon: Settings, pill: unread > 0 ? String(unread) : undefined, pillTone: "amber" },
            ],
        },
    ];

    const allNavItems = navGroups.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label })));
    const current = allNavItems.find((item) => item.id === activeTab);

    const searchItems = useMemo(
        () => [
            ...allNavItems.map((item) => ({ key: `tab-${item.id}`, label: item.label, detail: item.group, group: "Go to", icon: item.icon, onSelect: () => go(item.id) })),
            ...offerings.map((o) => ({
                key: `offering-${o.id}`,
                label: o.name,
                detail: [o.kind === "service" ? "Service" : "Product", o.category, o.status === "archived" ? "Archived" : null].filter(Boolean).join(" · "),
                group: "Products & Services",
                icon: Package,
                onSelect: () => go("offerings", { query: o.name }),
            })),
            ...offers.map((o) => ({
                key: `offer-${o.id}`,
                label: o.title?.en || o.discount_code || "Discount",
                detail: [o.discount_code, o.title?.sw].filter(Boolean).join(" · "),
                group: "Discounts & Offers",
                icon: Tag,
                onSelect: () => go("offers"),
            })),
        ],
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [offerings, offers, business?.status, unread],
    );

    const filteredChecks = useMemo(() => {
        if (checksFilter === "active") return recentChecks.filter((c) => c.result === "active");
        if (checksFilter === "issues") return recentChecks.filter((c) => c.result !== "active");
        return recentChecks;
    }, [recentChecks, checksFilter]);

    const todayLabel = useMemo(
        () => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date()),
        [],
    );

    // Partner Overview figures, from the offerings and discounts the dashboard already loaded.
    const activeOfferings = offerings.filter((o) => o.status === "active");
    const offeringCounts = {
        approved: activeOfferings.filter((o) => o.review_status === "approved").length,
        pending: activeOfferings.filter((o) => o.review_status === "pending").length,
        rejected: activeOfferings.filter((o) => o.review_status === "rejected").length,
    };
    const liveDiscounts = offers.filter((o) => o.state === "live").length;
    const waitingDiscounts = offers.filter((o) => o.state === "submitted" || o.state === "in_review").length;

    // Checks per day for the last 7 days (counted on the server, Tanzania time), oldest first.
    const activity7 = weekChecks.map((day) => ({
        ...day,
        label: new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(`${day.date}T12:00:00Z`)),
    }));
    const activityMax = Math.max(1, ...activity7.map((d) => d.total));
    const weekTotal = activity7.reduce((sum, d) => sum + d.total, 0);
    const weekActive = activity7.reduce((sum, d) => sum + d.active, 0);
    const successRate = weekTotal ? Math.round((weekActive / weekTotal) * 100) : null;

    return (
        <div className="flex min-h-screen w-full bg-[#f5f7fb] font-sans text-slate-800 antialiased">
            <Head title={`${current?.label || "Partner Portal"} — RAVU Partner`} />
            <SessionTimeout />

            {mobileMenuOpen && (
                <button
                    type="button"
                    aria-label="Close navigation menu"
                    onClick={() => setMobileMenuOpen(false)}
                    className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] transition-opacity lg:hidden"
                />
            )}

            {/* -------------------------------- Sidebar ------------------------------- */}
            <aside
                id="partner-sidebar"
                className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[276px] shrink-0 flex-col overflow-hidden bg-[#111D38] text-slate-300 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
                    mobileMenuOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
                }`}
            >
                {/* Brand Header */}
                <div className="relative flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
                    <div className="flex items-center gap-3">
                        <img src={logoImg} alt="RAVU" className="h-9 w-9 rounded-xl object-cover ring-1 ring-white/15" />
                        <div className="leading-tight">
                            <div className="flex items-center gap-2">
                                <span className="text-[15px] font-bold tracking-tight text-white">RAVU</span>
                                <span className="rounded-md border border-[#4f7bff]/30 bg-[#4f7bff]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a9beff]">
                                    Partner
                                </span>
                            </div>
                            <p className="text-[11px] font-medium text-slate-400">Merchant Portal</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        aria-label="Close navigation menu"
                        onClick={() => setMobileMenuOpen(false)}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white lg:hidden"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Business quick-status pill in sidebar */}
                <div className="relative mx-3 mt-3.5 rounded-xl border border-white/10 p-3">
                    <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[12px] font-semibold text-white">
                            {business?.name || account.name}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-semibold text-emerald-400">
                            <BadgeCheck size={12} />
                            <span className="capitalize">{account.status}</span>
                        </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>{business ? businessStatus.label : "Business not registered"}</span>
                        <span className="font-semibold text-slate-300 tabular-nums">
                            {completedSteps}/{setupSteps.length}
                        </span>
                    </div>
                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                            className="h-full rounded-full bg-[#4f7bff] transition-all duration-500"
                            style={{ width: `${Math.round((completedSteps / setupSteps.length) * 100)}%` }}
                        />
                    </div>
                </div>

                {/* Grouped Navigation */}
                <nav className="relative mt-2 flex-1 overflow-y-auto overscroll-contain px-3 pb-4" aria-label="Partner portal">
                    {navGroups.map((group) => (
                        <div key={group.label} className="mt-4 first:mt-2">
                            <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                                {group.label}
                            </p>
                            <div className="space-y-0.5">
                                {group.items.map((item) => {
                                    const Icon = item.icon;
                                    const active = activeTab === item.id;
                                    const pillStyles = {
                                        emerald: "bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-400/25",
                                        amber: "bg-amber-500/20 text-amber-300 ring-1 ring-inset ring-amber-400/30",
                                        rose: "bg-rose-500/20 text-rose-300 ring-1 ring-inset ring-rose-400/30",
                                        blue: "bg-[#4f7bff]/15 text-[#a9beff] ring-1 ring-inset ring-[#4f7bff]/30",
                                    };
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            aria-current={active ? "page" : undefined}
                                            onClick={() => go(item.id)}
                                            className={`group relative flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-medium transition ${
                                                active
                                                    ? "bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                                                    : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                                            }`}
                                        >
                                            {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-[#4f7bff]" />}
                                            <span className="flex min-w-0 items-center gap-3">
                                                <Icon
                                                    size={17}
                                                    className={`shrink-0 transition ${active ? "text-[#7d9dff]" : "text-slate-400 group-hover:text-slate-200"}`}
                                                />
                                                <span className="truncate">{item.label}</span>
                                            </span>
                                            {item.pill !== undefined && (
                                                <span
                                                    className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                                                        item.pillTone
                                                            ? pillStyles[item.pillTone]
                                                            : active
                                                              ? "bg-white/15 text-white"
                                                              : "bg-white/[0.07] text-slate-300"
                                                    }`}
                                                >
                                                    {item.pill}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </nav>

                {/* Sidebar Footer */}
                <div className="relative shrink-0 border-t border-white/10 p-3">
                    <div className="flex items-center gap-2 rounded-xl border border-white/10 p-2">
                        <button
                            type="button"
                            onClick={() => go("settings")}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg p-1 text-left transition hover:bg-white/[0.06]"
                        >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xs font-bold text-white ring-1 ring-white/15">
                                {getInitials(account.name)}
                            </span>
                            <span className="min-w-0">
                                <span className="block truncate text-[12.5px] font-semibold text-white">{account.name}</span>
                                <span className="block truncate text-[11px] text-slate-400">{account.email}</span>
                            </span>
                        </button>
                        <Link
                            href="/logout"
                            method="post"
                            as="button"
                            className="cursor-pointer rounded-lg p-2 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300"
                            aria-label="Sign out"
                            title="Sign out"
                        >
                            <LogOut size={15} />
                        </Link>
                    </div>
                </div>
            </aside>

            {/* ---------------------------- Main Workspace ---------------------------- */}
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/70 bg-white/85 px-4 backdrop-blur-xl sm:px-8">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                        <button
                            type="button"
                            aria-label="Open menu"
                            aria-expanded={mobileMenuOpen}
                            aria-controls="partner-sidebar"
                            onClick={() => setMobileMenuOpen(true)}
                            className="-ml-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 text-slate-700 transition hover:bg-slate-100 lg:hidden"
                        >
                            <Menu size={18} />
                        </button>
                        <h1 className="sr-only">{current?.label}</h1>
                        <PortalSearch items={searchItems} placeholder="Search products, services, discounts" />
                    </div>

                    <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
                        {business && (
                            <button
                                type="button"
                                onClick={() => go("business")}
                                className={`hidden cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold ring-1 ring-inset transition hover:opacity-85 md:inline-flex ${businessStatus.pill}`}
                            >
                                <span className={`h-1.5 w-1.5 rounded-full ${registration.status === "approved" ? "bg-emerald-500" : registration.status === "rejected" ? "bg-rose-500" : "bg-amber-500"}`} />
                                {businessStatus.label}
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => go("settings")}
                            className="relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                            aria-label={unread > 0 ? `${unread} unread updates` : "Updates and profile"}
                            title="Updates & profile"
                        >
                            <Bell size={17} />
                            {unread > 0 && (
                                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#111D38] px-1 text-[10px] font-bold text-white ring-2 ring-white tabular-nums">
                                    {unread}
                                </span>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => go("verify")}
                            className={activeTab === "verify" ? `${secondaryButton}` : `${primaryButton}`}
                        >
                            <QrCode size={15} />
                            <span className="hidden sm:inline">Verify Member ID</span>
                            <span className="sm:hidden">Verify</span>
                        </button>
                    </div>
                </header>

                {/* Quick tab switcher */}
                <div className="sticky top-16 z-20 border-b border-slate-200/60 bg-[#f5f7fb]/90 backdrop-blur-md">
                    <div className="flex gap-1.5 overflow-x-auto px-4 py-2.5 sm:px-8">
                        {allNavItems.map((item) => {
                            const active = activeTab === item.id;
                            const Icon = item.icon;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => go(item.id)}
                                    aria-current={active ? "page" : undefined}
                                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                                        active
                                            ? "border-[#00289a] bg-[#00289a] text-white shadow-sm"
                                            : "border-slate-200/80 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                                    }`}
                                >
                                    <Icon size={13} className={active ? "text-sky-200" : "text-slate-400"} />
                                    {item.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <main key={activeTab} className="w-full flex-1 space-y-6 px-4 py-5 motion-safe:animate-rise sm:px-8 sm:py-7">
                    {/* ============================== OVERVIEW ============================== */}
                    {activeTab === "overview" && (
                        <>
                            {/* Hero Banner */}
                            <section className="relative overflow-hidden rounded-2xl bg-[#111D38] p-6 text-white shadow-[0_12px_32px_-12px_rgba(17,29,56,0.45)] sm:p-8">
                                <div aria-hidden="true" className="ravu-pattern-dark pointer-events-none absolute inset-0 opacity-80" />
                                <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl" />

                                <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                                    <div className="max-w-2xl">
                                        <div className="flex flex-wrap items-center gap-2.5 text-[12px] font-medium text-blue-100/85">
                                            <span className="inline-flex items-center gap-1.5">
                                                <CalendarDays size={13} />
                                                {todayLabel}
                                            </span>
                                            <span className="text-white/30">•</span>
                                            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                                                {business ? `${business.name} · ${businessStatus.short}` : "Partner Onboarding"}
                                            </span>
                                        </div>

                                        <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-[28px]">
                                            {greeting()}
                                            {firstName ? `, ${firstName}` : ""}.{" "}
                                            <span className="text-blue-200">
                                                {registration.detailsDone
                                                    ? "Check RAVU members at your counter."
                                                    : "Register your business to join the network."}
                                            </span>{" "}
                                            <InfoTip tone="dark" label="What to do next" className="align-middle">
                                                {registration.detailsDone
                                                    ? "Verify any member's RAVU ID in seconds before applying your member discount, or manage your branches and documents."
                                                    : "Add your business details, TIN and licence, then upload your documents. RAVU reviews them before agreeing your partner offers."}
                                            </InfoTip>
                                        </h2>

                                        {/* Inline readiness meter */}
                                        <div className="mt-5 max-w-md">
                                            <div className="flex items-center justify-between text-[11.5px] font-semibold text-blue-100">
                                                <span>Partner readiness</span>
                                                <span className="tabular-nums">
                                                    {completedSteps} of {setupSteps.length} milestones
                                                </span>
                                            </div>
                                            <div className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${setupSteps.length}, minmax(0, 1fr))` }} aria-hidden="true">
                                                {setupSteps.map((step) => (
                                                    <span
                                                        key={step.label}
                                                        className={`h-1.5 rounded-full transition-colors ${
                                                            step.done ? "bg-[#4f7bff]" : "bg-white/20"
                                                        }`}
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-3 self-start lg:self-end">
                                        {nextStep ? (
                                            <button
                                                type="button"
                                                onClick={() => go(nextStep.tab)}
                                                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[13px] font-bold text-[#111D38] shadow-sm transition hover:bg-sky-50"
                                            >
                                                {nextStep.cta}
                                                <ArrowRight size={15} />
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => go("verify")}
                                                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[13px] font-bold text-[#111D38] shadow-sm transition hover:bg-sky-50"
                                            >
                                                <QrCode size={15} />
                                                Open Counter Terminal
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </section>

                            {/* Review feedback or unread alert */}
                            {business?.status === "rejected" && (
                                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 p-4 sm:flex-row sm:items-center sm:px-5">
                                    <div className="flex items-start gap-3">
                                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
                                            <CircleAlert size={16} />
                                        </span>
                                        <div>
                                            <p className="text-sm font-bold text-rose-950">Changes requested on your business registration</p>
                                            <p className="mt-0.5 text-xs text-rose-800">
                                                {business.review_reason || "Review RAVU's feedback and update your details or documents to resubmit."}
                                            </p>
                                        </div>
                                    </div>
                                    <button type="button" onClick={() => go("business")} className={`${secondaryButton} shrink-0 border-rose-200 text-rose-800 hover:bg-rose-100/70`}>
                                        Review registration
                                        <ArrowRight size={14} />
                                    </button>
                                </div>
                            )}

                            {/* 4-Card KPI Strip */}
                            <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                                {[
                                    {
                                        label: "Business registration",
                                        value: businessStatus.short,
                                        note: registration.detailsDone
                                            ? `Documents ${registration.uploaded}/${registration.requiredCount} · ${registration.branches} ${registration.branches === 1 ? "branch" : "branches"}`
                                            : "Not registered yet",
                                        icon: Building2,
                                        tone:
                                            registration.status === "approved"
                                                ? "bg-blue-50 text-[#111D38] ring-[#111D38]/10"
                                                : registration.status === "rejected"
                                                  ? "bg-rose-50 text-rose-700 ring-rose-600/15"
                                                  : "bg-amber-50 text-amber-700 ring-amber-600/15",
                                        tab: "business",
                                    },
                                    {
                                        label: "Products & services",
                                        value: String(activeOfferings.length),
                                        note: !offeringsAvailable
                                            ? "Coming soon"
                                            : activeOfferings.length === 0
                                              ? "Add what you sell to members"
                                              : `${offeringCounts.approved} approved · ${offeringCounts.pending} pending review${offeringCounts.rejected ? ` · ${offeringCounts.rejected} to fix` : ""}`,
                                        icon: Package,
                                        tone: offeringCounts.rejected ? "bg-rose-50 text-rose-700 ring-rose-600/15" : "bg-indigo-50 text-indigo-700 ring-indigo-600/10",
                                        tab: "offerings",
                                    },
                                    {
                                        label: "Active discounts",
                                        value: String(liveDiscounts),
                                        note: !offersAvailable
                                            ? "Coming soon"
                                            : waitingDiscounts > 0
                                              ? `${waitingDiscounts} waiting for RAVU approval`
                                              : offers.length === 0
                                                ? "Create your first member discount"
                                                : "None waiting for approval",
                                        icon: Tag,
                                        tone: waitingDiscounts > 0 ? "bg-amber-50 text-amber-700 ring-amber-600/15" : "bg-blue-50 text-[#111D38] ring-[#111D38]/10",
                                        tab: "offers",
                                    },
                                    {
                                        label: "Member ID checks",
                                        value: checks_last_30_days.toLocaleString(),
                                        note: "Verified in the last 30 days",
                                        icon: ShieldCheck,
                                        tone: "bg-blue-50 text-[#111D38] ring-[#111D38]/10",
                                        tab: "verify",
                                    },
                                ].map((kpi) => {
                                    const Icon = kpi.icon;
                                    return (
                                        <button
                                            key={kpi.label}
                                            type="button"
                                            onClick={() => go(kpi.tab)}
                                            className={`${cardClass} group flex cursor-pointer flex-col justify-between p-5 text-left transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md`}
                                        >
                                            <div className="flex items-center justify-between gap-3">
                                                <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">
                                                    {kpi.label}
                                                </span>
                                                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${kpi.tone}`}>
                                                    <Icon size={17} />
                                                </span>
                                            </div>
                                            <div className="mt-4 flex items-end justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="text-2xl font-bold tracking-tight text-slate-950 tabular-nums sm:text-[26px]">
                                                        {kpi.value}
                                                    </p>
                                                    <p className="mt-1 truncate text-xs font-medium text-slate-500">{kpi.note}</p>
                                                </div>
                                                <ArrowUpRight
                                                    size={15}
                                                    className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#111D38]"
                                                />
                                            </div>
                                        </button>
                                    );
                                })}
                            </section>

                            {/* Workspace Grid */}
                            <div className="grid gap-6 xl:grid-cols-12">
                                <div className="min-w-0 space-y-6 xl:col-span-7">
                                    {/* Recent Checks Table */}
                                    <section className={`${cardClass} flex min-w-0 flex-col p-5 sm:p-6`}>
                                        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                                            <div>
                                                <h2 className="flex items-center gap-1.5 text-[15px] font-bold tracking-tight text-slate-950">
                                                    Recent Member ID Checks
                                                    <InfoTip label="About recent member ID checks">Counter verifications recorded from this partner account.</InfoTip>
                                                </h2>
                                            </div>
                                            {recentChecks.length > 0 && (
                                                <div className="inline-flex self-start rounded-xl border border-slate-200/80 bg-slate-50 p-0.5 text-xs sm:self-auto" role="group" aria-label="Filter recent checks">
                                                    {[
                                                        ["all", "All"],
                                                        ["active", "Active"],
                                                        ["issues", "Other"],
                                                    ].map(([key, label]) => (
                                                        <button
                                                            key={key}
                                                            type="button"
                                                            onClick={() => setChecksFilter(key)}
                                                            className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition ${
                                                                checksFilter === key
                                                                    ? "bg-white text-slate-950 shadow-xs"
                                                                    : "text-slate-500 hover:text-slate-800"
                                                            }`}
                                                        >
                                                            {label}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                        <ChecksTable
                                            checks={filteredChecks}
                                            totalCount={recentChecks.length}
                                            onStart={() => go("verify")}
                                            onRecheck={(code) => verifyMember(null, { codeOverride: code })}
                                            onClearFilter={() => setChecksFilter("all")}
                                        />
                                    </section>

                                    {/* 7-day activity */}
                                    {activity7.length > 0 && (
                                        <section className={`${cardClass} flex min-w-0 flex-col p-5 sm:p-6`}>
                                            <div className="flex flex-wrap items-center justify-between gap-3">
                                                <div>
                                                    <h2 className="flex items-center gap-1.5 text-[15px] font-bold tracking-tight text-slate-950">
                                                        Check activity · last 7 days
                                                        <InfoTip label="About check activity">Counter verifications per day from this account.</InfoTip>
                                                    </h2>
                                                </div>
                                                {successRate !== null && (
                                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11.5px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 tabular-nums">
                                                        <ShieldCheck size={13} />
                                                        {successRate}% active results
                                                    </span>
                                                )}
                                            </div>
                                            <p className="sr-only">
                                                {activity7.map((day) => `${day.label}: ${day.total} ${day.total === 1 ? "check" : "checks"}`).join(", ")}.
                                            </p>
                                            <div className="mt-5 flex flex-1 items-end justify-between gap-2.5 sm:gap-4" aria-hidden="true">
                                                {activity7.map((day) => (
                                                    <div key={day.date} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                                                        <span className="text-[11px] font-bold text-slate-700 tabular-nums">{day.total || ""}</span>
                                                        <div
                                                            className={`w-full max-w-[42px] rounded-t-lg transition-all duration-500 ${
                                                                day.total ? "bg-gradient-to-t from-[#00289a] to-[#4f7bff]" : "bg-slate-200/70"
                                                            }`}
                                                            style={{ height: `${Math.max(6, Math.round((day.total / activityMax) * 110))}px` }}
                                                        />
                                                        <span className="text-[11px] font-semibold text-slate-400">{day.label}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </section>
                                    )}
                                </div>

                                {/* Right Rail: Quick Check + Setup Checklist */}
                                <div className="space-y-6 xl:col-span-5">
                                    <section className={`${cardClass} overflow-hidden`}>
                                        <div className="border-b border-slate-100 bg-[#111D38]/[0.04] px-5 py-4 sm:px-6">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#111D38]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#111D38]">
                                                    <Sparkles size={12} />
                                                    Instant counter check
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => go("verify")}
                                                    className="cursor-pointer text-xs font-semibold text-[#111D38] hover:underline"
                                                >
                                                    Full terminal →
                                                </button>
                                            </div>
                                            <h3 className="mt-2.5 flex items-center gap-1.5 text-[15px] font-bold text-slate-950">
                                                Quick Member ID Check
                                                <InfoTip label="About the quick member ID check">Enter the RAVU ID shown in the member&apos;s app before applying a member price.</InfoTip>
                                            </h3>
                                        </div>
                                        <div className="p-5 sm:px-6">
                                            <MemberCodeForm
                                                code={memberCode}
                                                setCode={setMemberCode}
                                                onSubmit={(e) => verifyMember(e, { stayOnTab: true })}
                                                checking={checking}
                                                compact
                                            />
                                            {checkResult && <MemberResult result={checkResult} compact onReset={resetCheck} />}
                                        </div>
                                    </section>

                                    <RecentActivity items={recentActivity} />

                                    <section className={`${cardClass} p-5 sm:p-6`}>
                                        <div className="flex items-center justify-between gap-3">
                                            <div>
                                                <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-slate-950">
                                                    Getting started
                                                    <InfoTip label="About getting started">Steps to launch your RAVU partner listing.</InfoTip>
                                                </h3>
                                            </div>
                                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
                                                {completedSteps}/{setupSteps.length}
                                            </span>
                                        </div>
                                        <ul className="mt-4 space-y-2">
                                            {setupSteps.map((step) => (
                                                <li
                                                    key={step.label}
                                                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
                                                        step.done
                                                            ? "border-emerald-200/60 bg-emerald-50/40 text-slate-500"
                                                            : "border-slate-200/80 bg-slate-50/50 text-slate-800"
                                                    }`}
                                                >
                                                    <span className="flex min-w-0 items-center gap-2.5">
                                                        {step.done ? (
                                                            <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
                                                        ) : (
                                                            <span className="h-4 w-4 shrink-0 rounded-full border-2 border-slate-300 bg-white" />
                                                        )}
                                                        <span className={step.done ? "line-through decoration-slate-300" : ""}>{step.label}</span>
                                                    </span>
                                                    {!step.done && step.tab && (
                                                        <button
                                                            type="button"
                                                            onClick={() => go(step.tab)}
                                                            className="shrink-0 cursor-pointer rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#111D38] ring-1 ring-slate-200 transition hover:bg-[#111D38] hover:text-white hover:ring-[#111D38]"
                                                        >
                                                            Complete
                                                        </button>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                </div>
                            </div>
                        </>
                    )}

                    {/* ============================= VERIFY TERMINAL ============================ */}
                    {activeTab === "verify" && (
                        <div className="grid gap-6 xl:grid-cols-12">
                            <section className={`${cardClass} min-w-0 p-5 sm:p-8 xl:col-span-7`}>
                                <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h2 className="text-lg font-bold tracking-tight text-slate-950">RAVU Member ID Terminal</h2>
                                            <InfoTip label="About the member ID terminal">
                                                Check a member&apos;s RAVU ID before applying a member price on fuel, spare parts, garage work or insurance.
                                            </InfoTip>
                                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                                Live lookup
                                            </span>
                                        </div>
                                        {activity7.length > 0 && (
                                            <dl className="mt-4 grid grid-cols-3 gap-3">
                                                <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3">
                                                    <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Checks · 7 days</dt>
                                                    <dd className="mt-1 text-xl font-bold text-slate-950 tabular-nums">{weekTotal}</dd>
                                                </div>
                                                <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3">
                                                    <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Active results</dt>
                                                    <dd className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">{weekActive}</dd>
                                                </div>
                                                <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3">
                                                    <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Needs attention</dt>
                                                    <dd className={`mt-1 text-xl font-bold tabular-nums ${weekTotal - weekActive > 0 ? "text-amber-700" : "text-slate-950"}`}>
                                                        {weekTotal - weekActive}
                                                    </dd>
                                                </div>
                                            </dl>
                                        )}
                                    </div>
                                </div>

                                <MemberCodeForm
                                    inputRef={terminalInputRef}
                                    code={memberCode}
                                    setCode={setMemberCode}
                                    onSubmit={(e) => verifyMember(e)}
                                    checking={checking}
                                />

                                {checkResult ? (
                                    <MemberResult result={checkResult} onReset={resetCheck} />
                                ) : (
                                    <div className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-10 text-center">
                                        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-400 shadow-xs">
                                            <QrCode size={24} />
                                        </span>
                                        <p className="mt-3 text-sm font-bold text-slate-800">Ready for counter check</p>
                                        <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                                            Type or paste a member&apos;s ID (for example <span className="font-mono font-semibold text-slate-700">RAVU-00042</span>) to confirm their membership status and vehicle plate.
                                        </p>
                                    </div>
                                )}
                            </section>

                            <aside className={`${cardClass} flex min-w-0 flex-col justify-between p-5 sm:p-7 xl:col-span-5`}>
                                <div>
                                    <div className="flex items-center justify-between gap-2">
                                        <div>
                                            <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-slate-950">
                                                Recent checks
                                                <InfoTip label="About recent checks">Tap any ID to re-verify it instantly.</InfoTip>
                                            </h3>
                                        </div>
                                        {recentChecks.length > 0 && (
                                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 tabular-nums">
                                                {recentChecks.length}
                                            </span>
                                        )}
                                    </div>

                                    {recentChecks.length === 0 ? (
                                        <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-5 text-center text-xs text-slate-500">
                                            No checks recorded yet from this account.
                                        </div>
                                    ) : (
                                        <ul className="mt-4 space-y-2.5">
                                            {recentChecks.slice(0, 7).map((check) => {
                                                const meta = RESULTS[check.result] || RESULTS.not_found;
                                                const tone = TONES[meta.tone];
                                                return (
                                                    <li key={check.id}>
                                                        <button
                                                            type="button"
                                                            onClick={() => verifyMember(null, { codeOverride: check.code })}
                                                            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-slate-50/60 p-3 text-left transition hover:border-[#111D38]/30 hover:bg-white hover:shadow-xs"
                                                        >
                                                            <div className="min-w-0">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-mono text-xs font-bold text-[#111D38]">{check.code}</span>
                                                                    {check.name && <span className="truncate text-xs font-semibold text-slate-900">{check.name}</span>}
                                                                </div>
                                                                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                                                                    <Clock size={11} />
                                                                    {formatTime(check.checked_at)}
                                                                </p>
                                                            </div>
                                                            <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tone.pill}`}>
                                                                <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                                                                {meta.label}
                                                            </span>
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </div>

                                <p className="mt-6 flex items-center gap-1.5 border-t border-slate-100 pt-4 text-xs font-bold text-slate-900">
                                    <ShieldCheck size={14} className="text-[#111D38]" />
                                    Counter verification tip
                                    <InfoTip label="Counter verification tip">
                                        Ask the member to open the RAVU app and show their Member ID. Match the short name and vehicle plate ending before applying a member price.
                                    </InfoTip>
                                </p>
                            </aside>
                        </div>
                    )}

                    {/* ============================ PARTNER OFFERS =========================== */}
                    {activeTab === "offers" && (
                        <MemberOffers
                            offers={offers}
                            plans={offerPlans}
                            audiences={offerAudiences}
                            vehicleTypes={offerVehicleTypes}
                            canPropose={canProposeOffers}
                            available={offersAvailable}
                            businessStatus={business?.status}
                            goToBusiness={() => go("business")}
                            offerings={offerings}
                            branches={(business?.locations || []).map((l) => ({ id: l.id, label: l.label }))}
                            targeting={offerTargeting}
                            goToOfferings={() => go("offerings")}
                        />
                    )}

                    {/* ============================ MY OFFERINGS ============================ */}
                    {activeTab === "offerings" && (
                        <MyOfferings
                            offerings={offerings}
                            categories={offeringCategories}
                            available={offeringsAvailable}
                            canManage={canManageOfferings}
                            hasBusiness={Boolean(business)}
                            businessStatus={business?.status}
                            offerTypes={business?.offer_types || []}
                            businessType={business?.business_type}
                            initialQuery={offeringQuery}
                            goToBusiness={() => go("business")}
                        />
                    )}

                    {/* ======================== BUSINESS REGISTRATION ======================= */}
                    {activeTab === "business" && (
                        <BusinessPanel
                            business={business}
                            documents={documents}
                            categories={categories}
                            areas={areas}
                            documentLimitKb={documentLimitKb}
                            goToBranches={() => go("branches")}
                            goToOfferings={() => go("offerings")}
                        />
                    )}

                    {/* ============================= BRANCHES =============================== */}
                    {activeTab === "branches" && (
                        businessAvailable && branchesAvailable ? <BranchesPanel business={business} areas={areas} documentLimitKb={documentLimitKb} goToBusiness={() => go("business")} /> : <RegistrationUnavailable />
                    )}

                    {/* ============================= SETTINGS =============================== */}
                    {activeTab === "settings" && (
                        <div className="grid gap-6 xl:grid-cols-12">
                            <form onSubmit={saveAccount} noValidate className={`${cardClass} min-w-0 space-y-6 p-5 sm:p-8 xl:col-span-7`}>
                                <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
                                    <div className="flex items-center gap-3.5">
                                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#111D38] text-sm font-bold text-white shadow-xs">
                                            {getInitials(account.name)}
                                        </span>
                                        <div>
                                            <h2 className="flex items-center gap-1.5 text-lg font-bold tracking-tight text-slate-950">
                                                Partner Profile
                                                <InfoTip label="About the partner profile">How RAVU reaches you about your partner account.</InfoTip>
                                            </h2>
                                        </div>
                                    </div>
                                    <button type="submit" disabled={form.processing || !form.isDirty} className={`${primaryButton} self-start sm:self-auto`}>
                                        {form.processing ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                                        <span>{form.processing ? "Saving…" : "Save changes"}</span>
                                    </button>
                                </div>

                                <dl className="grid gap-3 sm:grid-cols-3">
                                    <StatusTile label="Email" value={account.email} ok={account.email_verified} />
                                    <StatusTile label="Phone" value={account.phone || "Not set"} ok={account.phone_verified} />
                                    <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5">
                                        <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Account status</dt>
                                        <dd className="mt-1 flex items-center gap-1.5 text-xs font-bold capitalize text-slate-900">
                                            <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                            {account.status}
                                        </dd>
                                        {account.member_since && (
                                            <p className="mt-1 text-[11px] text-slate-500">Since {formatDate(account.member_since)}</p>
                                        )}
                                    </div>
                                </dl>

                                {!account.email_verified && (
                                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
                                        <span>Confirm your email address to receive RAVU account updates there.</span>
                                        <Link
                                            as="button"
                                            method="post"
                                            href="/email/verification-notification"
                                            className="cursor-pointer font-bold text-[#111D38] hover:underline"
                                        >
                                            Send verification link →
                                        </Link>
                                    </div>
                                )}

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field id="name" label="Full name" error={form.errors.name}>
                                        <input
                                            id="name"
                                            type="text"
                                            autoComplete="name"
                                            value={form.data.name}
                                            onChange={(e) => form.setData("name", e.target.value)}
                                            aria-invalid={Boolean(form.errors.name)}
                                            aria-describedby={form.errors.name ? "name-error" : undefined}
                                            className={inputClass}
                                        />
                                    </Field>
                                    <Field id="phone" label="Phone number" error={form.errors.phone}>
                                        <input
                                            id="phone"
                                            type="tel"
                                            inputMode="tel"
                                            autoComplete="tel"
                                            placeholder="0712 345 678"
                                            value={form.data.phone}
                                            onChange={(e) => form.setData("phone", e.target.value)}
                                            aria-invalid={Boolean(form.errors.phone)}
                                            aria-describedby={form.errors.phone ? "phone-error" : undefined}
                                            className={inputClass}
                                        />
                                    </Field>
                                </div>

                                <fieldset>
                                    <legend className="text-xs font-bold text-slate-700">Preferred contact channel</legend>
                                    <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                                        {[
                                            { value: "whatsapp", label: "WhatsApp", desc: "Fast updates & partner support", icon: Phone },
                                            { value: "email", label: "Email", desc: "Formal notices & review updates", icon: Mail },
                                        ].map(({ value, label, desc, icon: ChannelIcon }) => {
                                            const selected = form.data.preferred_communication === value;
                                            return (
                                                <label
                                                    key={value}
                                                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                                                        selected
                                                            ? "border-[#111D38] bg-[#111D38]/[0.04] ring-1 ring-[#111D38]/20"
                                                            : "border-slate-200 bg-white hover:border-slate-300"
                                                    }`}
                                                >
                                                    <input
                                                        type="radio"
                                                        name="preferred_communication"
                                                        aria-label={label}
                                                        value={value}
                                                        checked={selected}
                                                        onChange={() => form.setData("preferred_communication", value)}
                                                        className="mt-1 h-4 w-4 accent-[#111D38]"
                                                    />
                                                    <div className="min-w-0">
                                                        <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                                                            <ChannelIcon size={13} className={selected ? "text-[#111D38]" : "text-slate-400"} />
                                                            {label}
                                                            <InfoTip label={`About ${label}`}>{desc}.</InfoTip>
                                                        </p>
                                                    </div>
                                                </label>
                                            );
                                        })}
                                    </div>
                                </fieldset>
                            </form>

                            <aside className={`${cardClass} h-fit min-w-0 p-5 sm:p-7 xl:col-span-5`}>
                                <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                                    <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-950">
                                        <Bell size={17} className="text-[#111D38]" />
                                        Updates
                                    </h3>
                                    {unread > 0 && (
                                        <span className="rounded-full bg-[#111D38] px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                                            {unread} new
                                        </span>
                                    )}
                                </div>

                                {notifications.length === 0 ? (
                                    <div className="py-8 text-center">
                                        <Bell size={22} className="mx-auto text-slate-300" />
                                        <p className="mt-2 text-xs font-semibold text-slate-600">No updates yet</p>
                                        <p className="mt-0.5 text-[11px] text-slate-400">Messages from the RAVU team will show up here.</p>
                                    </div>
                                ) : (
                                    <ul className="divide-y divide-slate-100">
                                        {notifications.map((n) => (
                                            <li key={n.id} className="py-3.5">
                                                <div className="flex items-start justify-between gap-3">
                                                    <p className={`flex items-center gap-2 text-sm ${n.read_at ? "font-medium text-slate-700" : "font-bold text-slate-950"}`}>
                                                        {!n.read_at && <span className="h-2 w-2 shrink-0 rounded-full bg-[#111D38]" />}
                                                        <span>{n.data.subject}</span>
                                                    </p>
                                                    <span className="shrink-0 text-[11px] text-slate-400">{formatDate(n.created_at)}</span>
                                                </div>
                                                <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.data.message}</p>
                                                {!n.read_at && (
                                                    <button
                                                        type="button"
                                                        onClick={() => router.post(`/partner/notifications/${n.id}/read`, {}, { preserveScroll: true })}
                                                        className="mt-2 cursor-pointer text-xs font-semibold text-[#111D38] hover:underline"
                                                    >
                                                        Mark as read
                                                    </button>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                )}

                                {whatsappHref && (
                                    <div className="mt-4 border-t border-slate-100 pt-4">
                                        <a href={whatsappHref} target="_blank" rel="noreferrer" className={`${secondaryButton} w-full`}>
                                            <MessageCircle size={15} className="text-emerald-600" />
                                            Talk to RAVU on WhatsApp
                                        </a>
                                    </div>
                                )}
                            </aside>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}

/* ------------------------------- Subcomponents ------------------------------ */

function MemberCodeForm({ code, setCode, onSubmit, checking, compact = false, inputRef }) {
    const inputId = compact ? "member-code-quick" : "member-code";
    return (
        <form onSubmit={onSubmit} className={compact ? "space-y-3" : "mt-5 flex flex-col gap-3 sm:flex-row"}>
            <label htmlFor={inputId} className="sr-only">
                RAVU Member ID
            </label>
            <div className="relative flex-1">
                <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                    ref={inputRef}
                    id={inputId}
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    enterKeyHint="search"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="RAVU ID, e.g. RAVU-00042"
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-9 font-mono text-base font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 transition focus:border-[#111D38] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#111D38]/10 sm:text-sm"
                />
                {code && (
                    <button
                        type="button"
                        onClick={() => setCode("")}
                        aria-label="Clear Member ID"
                        className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                    >
                        <X size={14} />
                    </button>
                )}
            </div>
            <button type="submit" disabled={checking || !code.trim()} className={`${primaryButton} min-h-[46px] ${compact ? "w-full" : "px-6"}`}>
                {checking ? (
                    <>
                        <Loader2 size={15} className="animate-spin" />
                        <span>Checking…</span>
                    </>
                ) : compact ? (
                    "Check member →"
                ) : (
                    "Verify Member ID"
                )}
            </button>
        </form>
    );
}

function MemberResult({ result, compact = false, onReset }) {
    const meta = RESULTS[result.result] || RESULTS.not_found;
    const tone = TONES[meta.tone];
    const Icon = meta.icon;
    const details = [
        ["Plan", result.plan],
        [result.result === "active" ? "Valid until" : "Ended", result.valid_until ? formatDate(result.valid_until) : null],
        ["Vehicle", [result.vehicle, result.plate].filter(Boolean).join(" • ") || null],
    ].filter(([, value]) => value);

    return (
        <div className={`mt-5 overflow-hidden rounded-2xl border ${tone.box}`} role="status" aria-live="polite">
            <div className={`flex items-center justify-between gap-3 border-b px-4 py-2.5 ${tone.header}`}>
                <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-900">
                    <span className={`h-2 w-2 rounded-full ${tone.dot}`} />
                    {meta.verdict}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${tone.pill}`}>{meta.label}</span>
            </div>

            <div className={compact ? "space-y-3.5 p-4" : "space-y-5 p-5 sm:p-6"}>
                <div className="flex items-center gap-3.5">
                    <div className={`flex shrink-0 items-center justify-center rounded-2xl shadow-xs ${compact ? "h-10 w-10" : "h-12 w-12"} ${tone.icon}`}>
                        <Icon size={compact ? 20 : 24} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h3 className={`flex items-center gap-1.5 font-bold text-slate-950 ${compact ? "text-base" : "text-lg"}`}>
                            {result.name ? (
                                <>
                                    <UserRound size={16} className="shrink-0 text-slate-400" />
                                    <span className="truncate">{result.name}</span>
                                </>
                            ) : (
                                "Unknown Member ID"
                            )}
                        </h3>
                        <p className="text-xs text-slate-600">
                            ID: <strong className="font-mono text-slate-900">{result.code}</strong>
                        </p>
                    </div>
                </div>

                {details.length > 0 && (
                    <dl className={`grid gap-3 rounded-xl border border-white/90 bg-white/85 p-3.5 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
                        {details.map(([label, value]) => (
                            <div key={label} className="min-w-0">
                                <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
                                <dd className="mt-0.5 truncate text-xs font-bold text-slate-900">{value}</dd>
                            </div>
                        ))}
                    </dl>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className={`text-xs font-semibold ${tone.text}`}>{meta.advice}</p>
                    {onReset && !compact && (
                        <button type="button" onClick={onReset} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50">
                            <RotateCcw size={12} />
                            Check another
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

function ChecksTable({ checks, totalCount = 0, onStart, onRecheck, onClearFilter }) {
    if (totalCount === 0) {
        return (
            <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-400">
                    <ShieldCheck size={20} />
                </span>
                <p className="mt-3 text-sm font-bold text-slate-800">No member checks yet</p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                    When a member shows you their RAVU ID, check it here before applying a member price.
                </p>
                <button type="button" onClick={onStart} className={`${primaryButton} mt-4`}>
                    <QrCode size={15} />
                    Check a Member ID
                </button>
            </div>
        );
    }

    if (checks.length === 0) {
        return (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
                <p className="text-xs font-semibold text-slate-600">No checks match this filter.</p>
                <button type="button" onClick={onClearFilter} className="mt-2 cursor-pointer text-xs font-bold text-[#111D38] hover:underline">
                    Show all checks
                </button>
            </div>
        );
    }

    return (
        <div className="mt-4 flex-1">
            {/* Mobile stacked cards */}
            <ul className="space-y-2.5 sm:hidden">
                {checks.map((check) => {
                    const meta = RESULTS[check.result] || RESULTS.not_found;
                    const tone = TONES[meta.tone];
                    return (
                        <li key={check.id} className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs font-bold text-[#111D38]">{check.code}</span>
                                <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone.pill}`}>
                                    <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                                    {meta.label}
                                </span>
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-slate-900">{check.name || "—"}</span>
                                <span className="text-[11px] text-slate-500">{formatTime(check.checked_at)}</span>
                            </div>
                            {check.code && onRecheck && (
                                <button
                                    type="button"
                                    onClick={() => onRecheck(check.code)}
                                    className="mt-2.5 inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#111D38] hover:underline"
                                >
                                    <RotateCcw size={11} />
                                    Re-check ID
                                </button>
                            )}
                        </li>
                    );
                })}
            </ul>

            {/* Desktop semantic table */}
            <div tabIndex={0} role="region" aria-label="Recent Member ID checks" className="hidden overflow-x-auto sm:block">
                <table className="w-full text-left text-xs">
                    <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            <th className="pb-3 pr-4">Member ID</th>
                            <th className="pb-3 pr-4">Member</th>
                            <th className="pb-3 pr-4">Checked</th>
                            <th className="pb-3 pr-4">Result</th>
                            <th className="pb-3 text-right">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {checks.map((check) => {
                            const meta = RESULTS[check.result] || RESULTS.not_found;
                            const tone = TONES[meta.tone];
                            return (
                                <tr key={check.id} className="group transition-colors hover:bg-slate-50/80">
                                    <td className="py-3 pr-4 font-mono font-bold text-[#111D38]">{check.code}</td>
                                    <td className="py-3 pr-4 font-semibold text-slate-900">{check.name || "—"}</td>
                                    <td className="whitespace-nowrap py-3 pr-4 text-slate-500">{formatTime(check.checked_at)}</td>
                                    <td className="py-3 pr-4">
                                        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tone.pill}`}>
                                            <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                                            {meta.label}
                                        </span>
                                    </td>
                                    <td className="py-3 text-right">
                                        {check.code && onRecheck && (
                                            <button
                                                type="button"
                                                onClick={() => onRecheck(check.code)}
                                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-[#111D38]"
                                            >
                                                <RotateCcw size={12} />
                                                Re-check
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function StatusTile({ label, value, ok }) {
    return (
        <div className="min-w-0 rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5">
            <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">{label}</dt>
            <dd className="mt-1 truncate text-xs font-bold text-slate-900">{value}</dd>
            <p className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold ${ok ? "text-emerald-700" : "text-amber-700"}`}>
                {ok ? <CheckCircle2 size={12} /> : <CircleAlert size={12} />}
                {ok ? "Confirmed" : "Not confirmed"}
            </p>
        </div>
    );
}

function Field({ id, label, error, children }) {
    return (
        <div>
            <label htmlFor={id} className="mb-1.5 block text-xs font-bold text-slate-700">
                {label}
            </label>
            {children}
            {error && (
                <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-start gap-1 text-xs font-medium text-rose-700">
                    <CircleAlert size={13} className="mt-0.5 shrink-0" />
                    <span>{error}</span>
                </p>
            )}
        </div>
    );
}

const ACTIVITY_DOT = { positive: "bg-[#4f7bff]", negative: "bg-rose-500", neutral: "bg-slate-300" };

/** The partner's own changes and RAVU's decisions on their offerings, newest first. */
function RecentActivity({ items }) {
    const when = (iso) =>
        iso
            ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(iso))
            : "";
    return (
        <section className={`${cardClass} p-5 sm:p-6`}>
            <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-slate-950">
                Recent activity
                <InfoTip label="About recent activity">Changes to your business, offerings and discounts.</InfoTip>
            </h3>
            {items.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-5 text-center text-xs text-slate-500">
                    Nothing yet. Your updates and RAVU&apos;s decisions appear here.
                </p>
            ) : (
                <ol className="mt-4 space-y-3">
                    {items.map((item) => (
                        <li key={item.id} className="flex items-start gap-3">
                            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ACTIVITY_DOT[item.tone] || ACTIVITY_DOT.neutral}`} aria-hidden="true" />
                            <span className="min-w-0 flex-1">
                                <span className="block text-[13px] font-medium text-slate-800">{item.text}</span>
                                <time dateTime={item.at} className="block text-[11.5px] text-slate-500">
                                    {when(item.at)}
                                </time>
                            </span>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
}
