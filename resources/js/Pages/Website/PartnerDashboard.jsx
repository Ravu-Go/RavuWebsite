import { Head, Link, router, useForm } from "@inertiajs/react";
import {
    ArrowRight,
    Bell,
    Building2,
    ChartColumn,
    TrendingUp,
    CheckCircle2,
    CircleAlert,
    LayoutDashboard,
    Loader2,
    LogOut,
    Mail,
    MapPin,
    Menu,
    MessageCircle,
    Package,
    Receipt,
    Phone,
    RotateCcw,
    Save,
    Settings,
    ShieldCheck,
    Star,
    Tag,
    UserCog,
    Users,
    X,
    Wallet,
    XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import useLiveAlerts from "@/Components/partner/useLiveAlerts";
import logoImg from "../../../imgs/Logo.png";
import { useSiteContent } from "../../content";
import { BranchesPanel, BUSINESS_STATUS, BusinessPanel, RegistrationUnavailable, registrationProgress } from "../../Components/partner/BusinessRegistration";
import MemberOffers from "../../Components/partner/MemberOffers";
import MyOfferings from "../../Components/partner/MyOfferings";
import Customers from "../../Components/partner/Customers";
import Returns from "../../Components/partner/Returns";
import Team from "../../Components/partner/Team";
import UpdatesMenu from "../../Components/partner/UpdatesMenu";
import Reports from "../../Components/partner/Reports";
import RevenueEarnings from "../../Components/partner/RevenueEarnings";
import SetupPending from "../../Components/partner/SetupPending";
import BusinessPerformance from "../../Components/partner/BusinessPerformance";
import PaymentMethods from "../../Components/partner/PaymentMethods";
import Reviews from "../../Components/partner/Reviews";
import Transactions from "../../Components/partner/Transactions";
import { dailyInspiration } from "../../Components/partner/dailyInspiration";
import PortalSearch from "../../Components/partner/PortalSearch";
import { DeleteAccountCard } from "../../Components/partner/DangerZone";
import { businessCapabilities } from "../../Components/partner/capabilities";
import { OverviewStats, PendingActions, pendingActions } from "../../Components/partner/OverviewSummary";
import SessionTimeout from "../../Components/SessionTimeout";
import { PartnerAppSheet, PartnerAppSidebarCard, PartnerAppToast, usePartnerApp } from "../../Components/partner/PartnerApp";
import InfoTip from "../../Components/InfoTip";
import { cardClass, Dialog, inputClass, primaryButton, secondaryButton } from "../../Components/partner/portalUi";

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

// What a Member ID check can say about a member. The verdict is the instruction the counter acts on.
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
        advice: "This membership is not active. Charge the normal price; the member can renew their membership.",
    },
    no_membership: {
        label: "No membership",
        verdict: "Charge standard price",
        tone: "amber",
        icon: CircleAlert,
        advice: "This RAVU account has no membership. Charge the normal price; they can become a RAVU member.",
    },
    inactive: {
        label: "Account not active",
        verdict: "Charge standard price",
        tone: "amber",
        icon: CircleAlert,
        advice: "This RAVU account is suspended or closed, so member benefits do not apply. The member can contact RAVU support.",
    },
    not_found: {
        label: "Not found",
        verdict: "ID not recognised",
        tone: "rose",
        icon: XCircle,
        advice: "No RAVU member has this ID. Check the Member ID with the member and try again.",
    },
};

const TONES = {
    emerald: {
        band: "border-emerald-200 bg-emerald-50",
        icon: "bg-emerald-600 text-white",
        verdict: "text-emerald-900",
        pill: "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-600/20",
        dot: "bg-emerald-500",
    },
    amber: {
        band: "border-amber-200 bg-amber-50",
        icon: "bg-amber-500 text-white",
        verdict: "text-amber-950",
        pill: "bg-amber-50 text-amber-900 ring-1 ring-inset ring-amber-600/20",
        dot: "bg-amber-500",
    },
    rose: {
        band: "border-rose-200 bg-rose-50",
        icon: "bg-rose-600 text-white",
        verdict: "text-rose-900",
        pill: "bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-600/20",
        dot: "bg-rose-500",
    },
};

// Each page's address fragment. Old bookmarks without one open the Overview.
const TAB_HASH = { overview: "", offerings: "products", transactions: "orders", team: "team", revenue: "revenue", reports: "reports", payments: "payment-methods", returns: "returns", reviews: "reviews", customers: "customers", offers: "benefits", business: "business-profile", branches: "branches", settings: "settings" };
const HASH_ALIASES = { discounts: "offers", profile: "settings", registration: "business", home: "overview" };
const tabFromHash = () => {
    if (typeof window === "undefined") return "overview";
    const hash = window.location.hash.replace(/^#/, "").toLowerCase();
    const tab = Object.keys(TAB_HASH).find((key) => TAB_HASH[key] === hash && hash !== "") || HASH_ALIASES[hash];
    return tab || "overview";
};

// Colour of the business status dot in the rail.
const STATUS_DOT = { approved: "bg-emerald-400", rejected: "bg-rose-400", none: "bg-slate-500", suspended: "bg-slate-400", archived: "bg-slate-400" };

/**
 * Partner portal: a RAVU app account with the partner (merchant) role.
 * Home is the counter: check a Member ID and read the verdict, with the next setup step beside it.
 * Business registration (details, documents, branches), products and services, member discounts,
 * contact details and updates each have their own page.
 */
export default function PartnerDashboard({
    account,
    notifications = [],
    checks = [],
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
    offering_branches: offeringBranches = [],
    offerings_available: offeringsAvailable = true,
    can_manage_offerings: canManageOfferings = false,
    recent_activity: recentActivity = [],
    checks_last_30_days: checksLast30Days = 0,
    permissions = [],
    transactions_available: transactionsAvailable = false,
    transactions_needing_action: transactionsNeedingAction = 0,
    transaction_overview: transactionOverview = null,
    returns_available: returnsAvailable = false,
    returns_open: returnsOpen = 0,
    reviews_available: reviewsAvailable = false,
    review_summary: reviewSummary = null,
    customers_available: customersAvailable = false,
    team_available: teamAvailable = false,
    reports_available: reportsAvailable = false,
    payment_methods_available: paymentMethodsAvailable = false,
    workspace_setup_pending: setupPending = [],
    workplace = null,
    flash,
}) {
    const global = useSiteContent("global");
    const whatsapp = String(global?.chat?.whatsappNumber || "").replace(/\D/g, "");
    const whatsappHref = whatsapp
        ? `https://wa.me/${whatsapp}?text=${encodeURIComponent("Hello RAVU, I am a partner and have a question.")}`
        : null;

    // The open page lives in the address (#products, #benefits…), so a page can be bookmarked, shared and reloaded.
    useLiveAlerts(notifications);
    const [activeTab, setActiveTab] = useState(() => tabFromHash());
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [memberCode, setMemberCode] = useState("");
    const [checking, setChecking] = useState(false);
    const [checkResult, setCheckResult] = useState(null);
    const [recentChecks, setRecentChecks] = useState(checks);
    const checkInputRef = useRef(null);
    const [checkOpen, setCheckOpen] = useState(false);

    useEffect(() => setRecentChecks(checks), [checks]);

    // Each response's flash, so the same message (e.g. two uploads) still shows twice.
    useEffect(() => {
        if (flash?.success) toast.success(flash.success);
        if (flash?.error) toast.error(flash.error);
    }, [flash]);

    // Back and forward move between portal pages.
    useEffect(() => {
        const onPop = () => setActiveTab(tabFromHash());
        window.addEventListener("popstate", onPop);
        return () => window.removeEventListener("popstate", onPop);
    }, []);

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
    const setupDone = completedSteps === setupSteps.length;

    // What the top-bar search opened, so Products & Services can show that one offering.
    const [offeringQuery, setOfferingQuery] = useState("");
    const go = (tab, { query = "" } = {}) => {
        setOfferingQuery(tab === "offerings" ? query : "");
        setActiveTab(tab);
        setMobileMenuOpen(false);
        const hash = TAB_HASH[tab] ? `#${TAB_HASH[tab]}` : "";
        if (window.location.hash !== hash) window.history.pushState(null, "", `${window.location.pathname}${window.location.search}${hash}`);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };
    // Check a member opens as a dialog over whatever page is showing, starting from an empty ID box.
    const goCheck = () => {
        setMemberCode("");
        setCheckResult(null);
        setCheckOpen(true);
    };

    const verifyMember = async (e, { codeOverride } = {}) => {
        e?.preventDefault();
        const code = (codeOverride ?? memberCode).trim();
        if (!code || checking) return;
        if (codeOverride !== undefined) {
            setMemberCode(code);
            setCheckResult(null);
            setCheckOpen(true);
        }
        setChecking(true);
        try {
            const { data } = await window.axios.post("/partner/members/verify", { code });
            setCheckResult(data);
            setRecentChecks((list) =>
                [{ id: `new-${Date.now()}`, code: data.code, name: data.name ?? null, result: data.result, checked_at: new Date().toISOString() }, ...list].slice(0, 12),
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
        checkInputRef.current?.focus();
    };

    const saveAccount = (e) => {
        e.preventDefault();
        form.patch("/partner/account", { preserveScroll: true });
    };

    const capabilities = businessCapabilities(business, offerings);
    // A team member works in someone else's business: registration and owner tasks are not theirs.
    const isTeamMember = Boolean(workplace);
    const canCheck = !isTeamMember || permissions.includes("benefits.redeem");
    const actions = isTeamMember ? [] : pendingActions({ business, offerings, offers, unread });
    const rejectedOfferings = offerings.filter((o) => o.status === "active" && o.review_status === "rejected").length;
    const declinedOffers = offers.filter((o) => o.state === "declined").length;
    // A page whose RAVU API tables are not in the database yet keeps its place in the sidebar and says so.
    // The owner always sees every workspace page: one the server could not open yet shows the notice.
    const ready = { transactions: transactionsAvailable, returns: returnsAvailable, reviews: reviewsAvailable, customers: customersAvailable, team: teamAvailable, revenue: reportsAvailable, reports: reportsAvailable, payments: paymentMethodsAvailable };
    const pending = (id) => setupPending.includes(id) || (!isTeamMember && Boolean(business) && id in ready && !ready[id]);

    // Grouped like the work: daily operations, members, the business itself, then configuration.
    // A count shows only when something is waiting on the partner.
    const navGroups = [
        {
            label: "Workspace",
            items: [
                { id: "overview", label: "Overview", icon: LayoutDashboard },
                (!isTeamMember || permissions.includes("products.view")) && {
                    id: "offerings",
                    label: "Products & Services",
                    icon: Package,
                    alert: rejectedOfferings && !isTeamMember ? String(rejectedOfferings) : undefined,
                },
                (transactionsAvailable || pending("transactions")) && {
                    id: "transactions",
                    label: "Orders & Transactions",
                    icon: Receipt,
                    alert: transactionsNeedingAction ? String(transactionsNeedingAction) : undefined,
                },
                (returnsAvailable || pending("returns")) && { id: "returns", label: "Returns & Refunds", icon: RotateCcw, alert: returnsOpen ? String(returnsOpen) : undefined },
                (reviewsAvailable || pending("reviews")) && {
                    id: "reviews",
                    label: "Reviews",
                    icon: Star,
                    alert: reviewSummary?.unanswered ? String(reviewSummary.unanswered) : undefined,
                },
            ].filter(Boolean),
        },
        {
            label: "Customer relationships",
            items: [
                (customersAvailable || pending("customers")) && { id: "customers", label: "Customers", icon: Users },
                !isTeamMember && { id: "offers", label: "Member Benefits", icon: Tag, alert: declinedOffers ? String(declinedOffers) : undefined },
            ].filter(Boolean),
        },
        {
            label: "Business management",
            items: [
                !isTeamMember && { id: "business", label: "Business Profile", icon: Building2, alert: registration.status === "rejected" ? "Fix" : undefined },
                !isTeamMember && { id: "branches", label: "Branches", icon: MapPin },
                (teamAvailable || pending("team")) && { id: "team", label: "Team Members", icon: UserCog },
            ].filter(Boolean),
        },
        {
            label: "Insights and configuration",
            items: [
                (reportsAvailable || pending("revenue")) && { id: "revenue", label: "Revenue & Earnings", icon: TrendingUp },
                (reportsAvailable || pending("reports")) && { id: "reports", label: "Reports", icon: ChartColumn },
                (paymentMethodsAvailable || pending("payments")) && { id: "payments", label: "Payment Methods", icon: Wallet },
                { id: "settings", label: "Settings", icon: Settings, alert: unread > 0 ? String(unread) : undefined },
            ].filter(Boolean),
        },
    ].filter((group) => group.items.length > 0);
    const navItems = navGroups.flatMap((group) => group.items);
    const current = navItems.find((item) => item.id === activeTab);

    const searchItems = useMemo(
        () => [
            ...navItems.map((item) => ({ key: `tab-${item.id}`, label: item.label, detail: "Page", group: "Go to", icon: item.icon, onSelect: () => go(item.id) })),
            ...offerings.map((o) => ({
                key: `offering-${o.id}`,
                label: o.name,
                detail: [o.kind === "service" ? "Service" : "Product", o.category, o.status === "archived" ? "Archived" : null].filter(Boolean).join(" · "),
                group: "Products & services",
                icon: Package,
                onSelect: () => go("offerings", { query: o.name }),
            })),
            ...offers.map((o) => ({
                key: `offer-${o.id}`,
                label: o.title?.en || o.discount_code || "Discount",
                detail: [o.discount_code, o.title?.sw].filter(Boolean).join(" · "),
                group: "Member benefits",
                icon: Tag,
                onSelect: () => go("offers"),
            })),
        ],
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [offerings, offers, business?.status, unread],
    );

    const partnerApp = usePartnerApp();

    return (
        <div className="flex min-h-screen w-full bg-[#F6F8FB] font-sans text-slate-800 antialiased selection:bg-[#040D35]/15">
            <Head title={`${current?.label || "Partner Portal"} — RAVU Partner`} />
            <SessionTimeout />
            <PartnerAppToast app={partnerApp} />
            <PartnerAppSheet app={partnerApp} />

            {mobileMenuOpen && (
                <button
                    type="button"
                    aria-label="Close navigation menu"
                    onClick={() => setMobileMenuOpen(false)}
                    className="fixed inset-0 z-40 bg-slate-950/50 transition-opacity lg:hidden"
                />
            )}

            {/* --------------------------------- Rail -------------------------------- */}
            <aside
                id="partner-sidebar"
                className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[240px] shrink-0 flex-col bg-[#040D35] text-slate-200 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
                    mobileMenuOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
                }`}
            >
                <div className="flex h-16 shrink-0 items-center justify-between px-5">
                    <div className="flex items-center gap-2.5">
                        <img src={logoImg} alt="" className="h-8 w-8 rounded-lg object-cover" />
                        <span className="text-[15px] font-semibold tracking-tight text-white">
                            RAVU <span className="font-medium text-slate-400">Partner</span>
                        </span>
                    </div>
                    <button
                        type="button"
                        aria-label="Close navigation menu"
                        onClick={() => setMobileMenuOpen(false)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Whose portal this is, and where the business stands */}
                {isTeamMember ? (
                    <div className="mx-3 mb-2 px-2 py-2">
                        <span className="block truncate text-[13px] font-semibold text-white">{workplace.business}</span>
                        <span className="mt-0.5 block truncate text-xs text-slate-400">{workplace.role}</span>
                    </div>
                ) : (
                <button
                    type="button"
                    onClick={() => go("business")}
                    className="mx-3 mb-2 cursor-pointer rounded-lg px-2 py-2 text-left transition-colors hover:bg-white/[0.06]"
                >
                    <span className="block truncate text-[13px] font-semibold text-white">{business?.name || "Your business"}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[registration.status] || "bg-amber-400"}`} aria-hidden="true" />
                        {businessStatus.label}
                    </span>
                </button>
                )}

                <nav className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 py-2" aria-label="Partner portal">
                    {navGroups.map((group) => (
                        <div key={group.label}>
                            <p className="px-3 pb-1.5 text-[11.5px] font-medium text-slate-400">{group.label}</p>
                            <ul className="space-y-0.5">
                    {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = activeTab === item.id;
                        return (
                            <li key={item.id}>
                            <button
                                type="button"
                                aria-current={active ? "page" : undefined}
                                onClick={() => go(item.id)}
                                className={`flex min-h-[42px] w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-[13.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/60 ${
                                    active ? "bg-white text-[#040D35] shadow-[inset_3px_0_0_#1864E8]" : "text-slate-200 hover:bg-white/10 hover:text-white"
                                }`}
                            >
                                <Icon size={17} className={`shrink-0 ${active ? "text-[#040D35]" : "text-white/70"}`} aria-hidden="true" />
                                <span className="flex-1 truncate text-left">{item.label}</span>
                                {item.alert && (
                                    <span className="shrink-0 rounded-full bg-rose-500 px-1.5 py-px text-[10.5px] font-semibold text-white tabular-nums">
                                        {item.alert}
                                    </span>
                                )}
                            </button>
                            </li>
                        );
                    })}
                            </ul>
                        </div>
                    ))}
                </nav>

                <PartnerAppSidebarCard app={partnerApp} />

                <div className="shrink-0 border-t border-white/10 p-3">
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={() => go("settings")}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-white/[0.06]"
                        >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white">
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
                            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                            aria-label="Sign out"
                            title="Sign out"
                        >
                            <LogOut size={16} />
                        </Link>
                    </div>
                </div>
            </aside>

            {/* ---------------------------- Main Workspace ---------------------------- */}
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-7">
                    <button
                        type="button"
                        aria-label="Open menu"
                        aria-expanded={mobileMenuOpen}
                        aria-controls="partner-sidebar"
                        onClick={() => setMobileMenuOpen(true)}
                        className="-ml-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35] lg:hidden"
                    >
                        <Menu size={20} />
                    </button>
                    <h1 className="hidden shrink-0 text-[15px] font-semibold text-slate-950 md:block md:w-44">{current?.label}</h1>
                    <div className="min-w-0 flex-1">
                        <PortalSearch items={searchItems} placeholder="Search products, services, benefits, pages" />
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        <UpdatesMenu
                            notifications={notifications}
                            attention={[
                                transactionsAvailable && { tab: "transactions", label: "Orders and bookings to act on", count: transactionsNeedingAction },
                                returnsAvailable && { tab: "returns", label: "Returns and refunds to decide", count: returnsOpen },
                                reviewsAvailable && { tab: "reviews", label: "Reviews to answer", count: reviewSummary?.unanswered || 0 },
                            ].filter(Boolean)}
                            onGo={(tab) => go(tab)}
                        />
                        {canCheck && (
                            <button type="button" onClick={goCheck} className={primaryButton}>
                                <ShieldCheck size={16} />
                                <span className="hidden sm:inline">Check a member</span>
                                <span className="sm:hidden">Check</span>
                            </button>
                        )}
                    </div>
                </header>

                <main key={activeTab} className={`mx-auto w-full flex-1 space-y-6 px-4 py-6 sm:px-7 sm:py-8 ${activeTab === "business" ? "max-w-none" : "max-w-[1200px]"}`}>
                    {/* ================================ HOME ================================ */}
                    {pending(activeTab) && <SetupPending page={current?.label} />}
                    {activeTab === "overview" && (
                        <>
                            <section>
                                <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">
                                    {greeting()}
                                    {firstName ? `, ${firstName}` : ""}
                                </h2>
                                <p className="mt-1 text-[15px] text-slate-600">
                                    {isTeamMember
                                        ? `${workplace.role} at ${workplace.business}.`
                                        : registration.detailsDone
                                        ? dailyInspiration(business?.business_type, business?.id ?? business?.name)
                                        : "Register your business to join the RAVU partner network."}
                                </p>
                            </section>

                            <OverviewStats
                                capabilities={capabilities}
                                offerings={offerings}
                                offers={offers}
                                checksLast30Days={checksLast30Days}
                                transactions={transactionOverview}
                                go={(tab) => (tab === "overview" ? goCheck() : go(tab))}
                            />

                            {reportsAvailable && <BusinessPerformance go={go} />}

                            {/* Phones read: next step, recent checks, activity. Desktop puts the setup column beside the checks. */}
                            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                                <div className="contents lg:col-start-2 lg:row-start-1 lg:block lg:min-w-0 lg:space-y-6">
                                    {!isTeamMember && (!setupDone || business?.status === "rejected") && (
                                        <div className="order-2 min-w-0 lg:order-none">
                                            <SetupCard
                                                steps={setupSteps}
                                                completed={completedSteps}
                                                nextStep={nextStep}
                                                business={business}
                                                go={go}
                                            />
                                        </div>
                                    )}
                                    {/* The setup card already carries a rejected registration. */}
                                    {actions.some((a) => a.key !== "registration") && (
                                        <div className="order-2 min-w-0 lg:order-none">
                                            <PendingActions actions={actions.filter((a) => a.key !== "registration")} go={go} />
                                        </div>
                                    )}
                                    <div className="order-4 min-w-0 lg:order-none">
                                        <RecentActivity items={recentActivity} />
                                    </div>
                                </div>

                                <div className="order-3 min-w-0 lg:col-start-1 lg:row-start-1">
                                    <RecentChecks
                                        checks={recentChecks}
                                        checking={checking}
                                        onRecheck={(code) => verifyMember(null, { codeOverride: code })}
                                    />
                                </div>
                            </div>
                        </>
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

                    {/* ======================== ORDERS & TRANSACTIONS ======================= */}
                    {activeTab === "transactions" && transactionsAvailable && (
                        <Transactions
                            capabilities={capabilities}
                            branches={(business?.locations || []).map((l) => ({ id: l.id, label: l.label }))}
                            offerings={offerings}
                            permissions={permissions}
                            returnsAvailable={returnsAvailable}
                            onChanged={() => router.reload({ only: ["transactions_needing_action", "transaction_overview", "returns_open"] })}
                        />
                    )}

                    {/* ============================ TEAM MEMBERS ============================ */}
                    {activeTab === "team" && teamAvailable && <Team branches={(business?.locations || []).map((l) => ({ id: l.id, label: l.label }))} />}

                    {/* ============================== CUSTOMERS ============================= */}
                    {activeTab === "customers" && customersAvailable && <Customers />}
                    {activeTab === "revenue" && reportsAvailable && <RevenueEarnings go={go} />}
                    {activeTab === "reports" && reportsAvailable && <Reports />}
                    {activeTab === "payments" && paymentMethodsAvailable && <PaymentMethods branches={(business?.locations || []).map((l) => ({ id: l.id, label: l.label }))} />}

                    {/* ========================== RETURNS & REFUNDS ========================= */}
                    {activeTab === "returns" && returnsAvailable && <Returns onChanged={() => router.reload({ only: ["returns_open", "transactions_needing_action", "transaction_overview"] })} />}

                    {/* =============================== REVIEWS ============================== */}
                    {activeTab === "reviews" && reviewsAvailable && (
                        <Reviews branches={(business?.locations || []).map((l) => ({ id: l.id, label: l.label }))} onChanged={() => router.reload({ only: ["review_summary"] })} />
                    )}

                    {/* ============================ MY OFFERINGS ============================ */}
                    {activeTab === "offerings" && (
                        <MyOfferings
                            offerings={offerings}
                            offers={offers}
                            categories={offeringCategories}
                            branches={offeringBranches}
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
                                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#040D35] text-sm font-semibold text-white">
                                            {getInitials(account.name)}
                                        </span>
                                        <div>
                                            <h2 className="flex items-center gap-1.5 text-lg font-semibold tracking-tight text-slate-950">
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
                                    <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                                        <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Account status</dt>
                                        <dd className="mt-1 flex items-center gap-1.5 text-xs font-semibold capitalize text-slate-900">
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
                                            className="cursor-pointer font-semibold text-[#040D35] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35]"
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
                                    <legend className="text-xs font-semibold text-slate-700">Preferred contact channel</legend>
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
                                                            ? "border-[#040D35] bg-[#EBF3FE] ring-1 ring-[#040D35]/20"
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
                                                        className="mt-1 h-4 w-4 accent-[#040D35]"
                                                    />
                                                    <div className="min-w-0">
                                                        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                                                            <ChannelIcon size={13} className={selected ? "text-[#040D35]" : "text-slate-400"} />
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
                                    <h3 className="flex items-center gap-2 text-[15px] font-semibold text-slate-950">
                                        <Bell size={17} className="text-[#040D35]" />
                                        Updates
                                    </h3>
                                    {unread > 0 && (
                                        <span className="rounded-full bg-[#040D35] px-2.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                                            {unread} new
                                        </span>
                                    )}
                                </div>

                                <EmailUpdates on={account.email_updates !== false} email={account.email} />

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
                                                    <p className={`flex items-center gap-2 text-sm ${n.read_at ? "font-medium text-slate-700" : "font-semibold text-slate-950"}`}>
                                                        {!n.read_at && <span className="h-2 w-2 shrink-0 rounded-full bg-[#040D35]" />}
                                                        <span>{n.data.subject}</span>
                                                    </p>
                                                    <span className="shrink-0 text-[11px] text-slate-400">{formatDate(n.created_at)}</span>
                                                </div>
                                                <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.data.message}</p>
                                                {!n.read_at && (
                                                    <button
                                                        type="button"
                                                        onClick={() => router.post(`/partner/notifications/${n.id}/read`, {}, { preserveScroll: true })}
                                                        className="mt-2 cursor-pointer text-xs font-semibold text-[#040D35] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35]"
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

                            <div className="min-w-0 xl:col-span-12">
                                <DeleteAccountCard account={account} businessName={business?.name} />
                            </div>
                        </div>
                    )}
                </main>
            </div>

            {checkOpen && canCheck && (
                <Dialog
                    title="Check a member"
                    info="Ask the member for their RAVU Member ID, for example RAVU-00042, or scan it into the box with a barcode scanner. Then match the name and vehicle plate before giving the member price."
                    onClose={() => setCheckOpen(false)}
                    size="sm"
                >
                    <MemberCodeForm inputRef={checkInputRef} code={memberCode} setCode={setMemberCode} onSubmit={(e) => verifyMember(e)} checking={checking} />
                    {checkResult && <MemberResult result={checkResult} onReset={resetCheck} />}
                </Dialog>
            )}
        </div>
    );
}

/* ------------------------------- Subcomponents ------------------------------ */

function MemberCodeForm({ code, setCode, onSubmit, checking, inputRef }) {
    return (
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
            <label htmlFor="member-code" className="sr-only">
                RAVU Member ID
            </label>
            <div className="relative flex-1">
                <input
                    ref={inputRef}
                    data-autofocus
                    id="member-code"
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    enterKeyHint="search"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Member ID, e.g. RAVU-00042"
                    className={`${inputClass} h-14 pl-4 pr-11 text-lg font-semibold tracking-wide caret-[#040D35] placeholder:text-base placeholder:font-normal placeholder:tracking-normal`}
                />
                {code && (
                    <button
                        type="button"
                        onClick={() => {
                            setCode("");
                            inputRef?.current?.focus();
                        }}
                        aria-label="Clear Member ID"
                        className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35]"
                    >
                        <X size={16} />
                    </button>
                )}
            </div>
            <button type="submit" disabled={checking || !code.trim()} className={`${primaryButton} h-14 rounded-lg px-7 text-[15px]`}>
                {checking ? (
                    <>
                        <Loader2 size={17} className="animate-spin" />
                        Checking…
                    </>
                ) : (
                    "Check"
                )}
            </button>
        </form>
    );
}

/** The answer to a check: the instruction first, in large type, then who it is. */
function MemberResult({ result, onReset }) {
    const meta = RESULTS[result.result] || RESULTS.not_found;
    const tone = TONES[meta.tone];
    const Icon = meta.icon;
    const details = [
        ["Plan", result.plan],
        [result.result === "active" ? "Valid until" : "Ended", result.valid_until ? formatDate(result.valid_until) : null],
        ["Vehicle", [result.vehicle, result.plate].filter(Boolean).join(" · ") || null],
    ].filter(([, value]) => value);

    return (
        <div className={`mt-5 rounded-lg border p-5 motion-safe:animate-rise sm:p-6 ${tone.band}`} role="status" aria-live="polite">
            <div className="flex items-start gap-4">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${tone.icon}`} aria-hidden="true">
                    <Icon size={22} />
                </span>
                <div className="min-w-0 flex-1">
                    <p className={`flex items-center gap-1.5 text-xl font-semibold tracking-tight sm:text-2xl ${tone.verdict}`}>
                        {meta.verdict}
                        <InfoTip label={`About “${meta.label}”`}>{meta.advice}</InfoTip>
                    </p>
                    <p className="mt-1 text-sm text-slate-700">
                        <span className="font-semibold text-slate-950">{result.name || "Unknown member"}</span>
                        <span className="mx-1.5 text-slate-400">·</span>
                        <span className="whitespace-nowrap font-mono">{result.code}</span>
                        <span className="mx-1.5 text-slate-400">·</span>
                        {meta.label}
                    </p>
                </div>
            </div>

            {details.length > 0 && (
                <dl className="mt-5 grid gap-x-6 gap-y-3 border-t border-dashed border-slate-900/15 pt-4 sm:grid-cols-2">
                    {details.map(([label, value]) => (
                        <div key={label} className="min-w-0">
                            <dt className="text-xs text-slate-600">{label}</dt>
                            <dd className="mt-0.5 truncate text-sm font-semibold text-slate-950">{value}</dd>
                        </div>
                    ))}
                </dl>
            )}

            <button type="button" onClick={onReset} className={`${secondaryButton} mt-5 border-slate-900/10`}>
                <RotateCcw size={15} />
                Check another member
            </button>
        </div>
    );
}

/** Each check stays on the list, stamped with what it said. */
function RecentChecks({ checks, checking, onRecheck }) {
    return (
        <section aria-labelledby="recent-checks-heading" className={cardClass}>
            <h2 id="recent-checks-heading" className="px-5 pt-5 text-[15px] font-semibold text-slate-950 sm:px-7 sm:pt-6">
                Recent checks
            </h2>
            {checks.length === 0 ? (
                <p className="px-5 pb-6 pt-2 text-sm text-slate-500 sm:px-7">No checks yet. Each Member ID you check shows up here.</p>
            ) : (
                <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
                    {checks.slice(0, 8).map((check) => {
                        const meta = RESULTS[check.result] || RESULTS.not_found;
                        const tone = TONES[meta.tone];
                        return (
                            <li key={check.id} className="flex items-center gap-3 px-5 py-3 sm:px-7">
                                <div className="min-w-0 flex-1">
                                    <p className="flex min-w-0 items-baseline gap-2">
                                        <span className="shrink-0 font-mono text-[13px] font-semibold text-slate-950">{check.code}</span>
                                        {check.name && <span className="truncate text-sm text-slate-600">{check.name}</span>}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">{formatTime(check.checked_at)}</p>
                                </div>
                                <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone.pill}`}>
                                    <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
                                    {meta.label}
                                </span>
                                {check.code && (
                                    <button
                                        type="button"
                                        disabled={checking}
                                        onClick={() => onRecheck(check.code)}
                                        aria-label={`Check ${check.code} again`}
                                        title="Check again"
                                        className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#040D35] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35] disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <RotateCcw size={15} />
                                    </button>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}

/** Setup checklist with one button: the next thing to do. */
function SetupCard({ steps, completed, nextStep, business, go }) {
    const rejected = business?.status === "rejected";
    const action = rejected ? { tab: "business", cta: "Review your registration" } : nextStep;
    return (
        <section aria-labelledby="setup-heading" className={`${cardClass} p-5 sm:p-6`}>
            <div className="flex items-baseline justify-between gap-3">
                <h2 id="setup-heading" className="text-[15px] font-semibold text-slate-950">
                    Finish setting up
                </h2>
                <span className="shrink-0 text-xs font-medium text-slate-500 tabular-nums">
                    {completed} of {steps.length} done
                </span>
            </div>

            {rejected && (
                <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3.5">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-rose-900">
                        <CircleAlert size={15} className="shrink-0" />
                        RAVU asked for changes
                    </p>
                    {business.review_reason && <p className="mt-1 text-sm text-rose-800">{business.review_reason}</p>}
                </div>
            )}

            <ol className="mt-4 space-y-2.5">
                {steps.map((step) => {
                    const isNext = !rejected && step === nextStep;
                    return (
                        <li key={step.label} className="flex items-start gap-2.5 text-sm">
                            {step.done ? (
                                <CheckCircle2 size={17} className="mt-px shrink-0 text-emerald-600" aria-label="Done" />
                            ) : (
                                <span
                                    className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 ${isNext ? "border-[#040D35]" : "border-slate-300"}`}
                                    aria-label="To do"
                                />
                            )}
                            <span className={step.done ? "text-slate-500" : isNext ? "font-semibold text-slate-950" : "text-slate-700"}>{step.label}</span>
                        </li>
                    );
                })}
            </ol>

            {action && (
                <button type="button" onClick={() => go(action.tab)} className={`${primaryButton} mt-5 w-full`}>
                    {action.cta}
                    <ArrowRight size={15} />
                </button>
            )}
        </section>
    );
}

function StatusTile({ label, value, ok }) {
    return (
        <div className="min-w-0 rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5">
            <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">{label}</dt>
            <dd className="mt-1 truncate text-xs font-semibold text-slate-900">{value}</dd>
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
            <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-slate-700">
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

const ACTIVITY_DOT = { positive: "bg-emerald-500", negative: "bg-rose-500", neutral: "bg-slate-300" };

/** The partner's own changes and RAVU's decisions on their offerings, newest first. */
function RecentActivity({ items }) {
    const when = (iso) =>
        iso
            ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(iso))
            : "";
    return (
        <section aria-labelledby="activity-heading" className={`${cardClass} p-5 sm:p-6`}>
            <h2 id="activity-heading" className="flex items-center gap-1.5 text-[15px] font-semibold text-slate-950">
                Recent activity
                <InfoTip label="About recent activity">Changes to your business, offerings and discounts, and RAVU&apos;s decisions on them.</InfoTip>
            </h2>
            {items.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">Nothing yet.</p>
            ) : (
                <ol className="mt-4 space-y-3.5">
                    {items.slice(0, 6).map((item) => (
                        <li key={item.id} className="flex items-start gap-3">
                            <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${ACTIVITY_DOT[item.tone] || ACTIVITY_DOT.neutral}`} aria-hidden="true" />
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm text-slate-800">{item.text}</span>
                                <time dateTime={item.at} className="block text-xs text-slate-500">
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

/** Email copies of portal updates: on by default; updates always show in the portal. */
function EmailUpdates({ on, email }) {
    const [saving, setSaving] = useState(false);
    const toggle = () =>
        router.put("/partner/notification-preferences", { email_updates: !on }, { preserveScroll: true, onStart: () => setSaving(true), onFinish: () => setSaving(false) });
    return (
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 py-4">
            <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    Email me a copy
                    <InfoTip label="About email copies">
                        Updates always show here. With this on, each one is also emailed to {email}.
                    </InfoTip>
                </p>
                <p className="text-xs text-slate-500">{on ? "On" : "Off"}</p>
            </div>
            <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label="Email me a copy of updates"
                disabled={saving}
                onClick={toggle}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] disabled:opacity-60 ${on ? "bg-[#040D35]" : "bg-slate-300"}`}
            >
                <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-6" : "translate-x-1"}`} />
            </button>
        </div>
    );
}
