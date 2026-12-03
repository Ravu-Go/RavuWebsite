import { Link, router, useForm } from "@inertiajs/react";
import {
    ArrowRight,
    BadgeCheck,
    Bell,
    Building2,
    CheckCircle2,
    CircleAlert,
    ExternalLink,
    LayoutDashboard,
    LogOut,
    MapPin,
    Menu,
    MessageCircle,
    QrCode,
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
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import logoImg from "../../../imgs/Logo.png";
import { useSiteContent } from "../../content";
import { BranchesPanel, BUSINESS_STATUS, BusinessPanel, registrationProgress } from "../../Components/partner/BusinessRegistration";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const formatDate = (iso) => (iso ? dateFormat.format(new Date(iso)) : "");
const formatTime = (iso) => (iso ? timeFormat.format(new Date(iso)) : "");

const inputClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-[#00289a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00289a]/15";
const card = "rounded-2xl border border-slate-200 bg-white p-6 shadow-xs";
const primaryButton =
    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#00289a] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#001f78] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] disabled:cursor-not-allowed disabled:opacity-60";

// What a Member ID check can say about a member.
const RESULTS = {
    active: { label: "Active member", tone: "emerald", icon: CheckCircle2, advice: "Membership is active. Apply the member price." },
    expired: { label: "Membership ended", tone: "amber", icon: CircleAlert, advice: "This membership is not active. Charge the normal price; the member can renew in the RAVU app." },
    no_membership: { label: "No membership", tone: "amber", icon: CircleAlert, advice: "This RAVU account has no membership. Charge the normal price; they can join in the RAVU app." },
    not_found: { label: "Not found", tone: "rose", icon: XCircle, advice: "No RAVU member has this ID. Check the number in the member's RAVU app and try again." },
};
const TONES = {
    emerald: { box: "border-emerald-200 bg-emerald-50/50", icon: "bg-emerald-600", pill: "bg-emerald-100 text-emerald-800", text: "text-emerald-700" },
    amber: { box: "border-amber-200 bg-amber-50/50", icon: "bg-amber-500", pill: "bg-amber-100 text-amber-800", text: "text-amber-700" },
    rose: { box: "border-rose-200 bg-rose-50/50", icon: "bg-rose-600", pill: "bg-rose-100 text-rose-800", text: "text-rose-700" },
};

/**
 * Partner portal: a RAVU app account with the partner (merchant) role.
 * Member ID checks, business registration (details, documents, branches), contact details and
 * updates are live; member offers are agreed with the RAVU team and show here once that exists.
 */
export default function PartnerDashboard({
    account,
    notifications = [],
    checks = [],
    checks_last_30_days = 0,
    business = null,
    documents = [],
    categories = [],
    areas = [],
    document_limit_kb: documentLimitKb = 5120,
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

    useEffect(() => setRecentChecks(checks), [checks]);
    // Each response's flash, so the same message (e.g. two uploads) still shows twice.
    useEffect(() => {
        if (flash?.success) toast.success(flash.success);
    }, [flash]);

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
        { label: `Documents uploaded (${registration.uploaded}/${registration.requiredCount})`, done: registration.documentsDone, tab: "business", cta: "Upload your documents" },
        { label: "Phone number added", done: Boolean(account.phone), tab: "settings", cta: "Add your phone number" },
        { label: "Business approved by RAVU", done: registration.status === "approved" },
        { label: "Member offers agreed with RAVU", done: false },
    ];
    const nextStep = setupSteps.find((step) => !step.done && step.tab);

    const verifyMember = async (e) => {
        e?.preventDefault();
        const code = memberCode.trim();
        if (!code || checking) return;
        setActiveTab("verify");
        setChecking(true);
        try {
            const { data } = await window.axios.post("/partner/members/verify", { code });
            setCheckResult(data);
            setRecentChecks((list) => [
                { id: `new-${Date.now()}`, code: data.code, name: data.name ?? null, result: data.result, checked_at: new Date().toISOString() },
                ...list,
            ].slice(0, 12));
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

    const saveAccount = (e) => {
        e.preventDefault();
        form.patch("/partner/account", { preserveScroll: true });
    };

    const NAV_ITEMS = [
        { id: "overview", label: "Partner Overview", icon: LayoutDashboard },
        { id: "business", label: "Business Registration", icon: Building2, badge: businessStatus.short },
        { id: "verify", label: "Verify Member ID", icon: QrCode, badge: "Live" },
        { id: "offers", label: "Member Benefits & Offers", icon: Tag },
        { id: "branches", label: "Branches & Stations", icon: MapPin },
        { id: "settings", label: "Partner Profile", icon: Settings, badge: unread || undefined },
    ];
    const current = NAV_ITEMS.find((item) => item.id === activeTab);

    return (
        <div className="flex min-h-screen w-full bg-[#F8FAFC] font-sans text-slate-800">
            {mobileMenuOpen && (
                <button
                    type="button"
                    aria-label="Close menu"
                    onClick={() => setMobileMenuOpen(false)}
                    className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
                />
            )}

            {/* Sidebar */}
            <aside
                className={`fixed inset-y-0 left-0 z-50 flex w-72 shrink-0 flex-col bg-[#050B17] text-slate-300 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
                    mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
                }`}
            >
                <div className="flex h-18 items-center justify-between border-b border-white/10 px-6">
                    <Link href="/" className="flex items-center gap-3">
                        <img src={logoImg} alt="RAVU" className="h-9 w-9 rounded-full object-cover ring-2 ring-white/15" />
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="text-lg font-black tracking-tight text-white">Ravu</span>
                                <span className="rounded-md border border-emerald-400/30 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                                    Partner
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400">Business Partner Portal</p>
                        </div>
                    </Link>
                    <button
                        type="button"
                        aria-label="Close menu"
                        onClick={() => setMobileMenuOpen(false)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="mx-4 mt-4 rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#00289a] text-sm font-black text-white">
                            {account.name?.charAt(0)?.toUpperCase() || "R"}
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-white">{account.name}</p>
                            <p className="flex items-center gap-1 truncate text-[11px] text-emerald-400">
                                <BadgeCheck size={12} />
                                <span className="capitalize">{account.status} partner account</span>
                            </p>
                        </div>
                    </div>
                </div>

                <nav className="mt-5 flex-1 space-y-1 overflow-y-auto px-3" aria-label="Partner portal">
                    <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Partner Operations</p>
                    {NAV_ITEMS.map((item) => {
                        const Icon = item.icon;
                        const active = activeTab === item.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                aria-current={active ? "page" : undefined}
                                onClick={() => {
                                    setActiveTab(item.id);
                                    setMobileMenuOpen(false);
                                }}
                                className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all ${
                                    active ? "bg-[#00289a] text-white shadow-sm" : "text-slate-400 hover:bg-white/5 hover:text-white"
                                }`}
                            >
                                <span className="flex items-center gap-3">
                                    <Icon size={17} />
                                    <span>{item.label}</span>
                                </span>
                                {item.badge !== undefined && (
                                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${active ? "bg-white/20 text-white" : "bg-white/10 text-slate-300"}`}>
                                        {item.badge}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </nav>

                <div className="space-y-2.5 border-t border-white/10 p-4">
                    <Link
                        href="/"
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                    >
                        <ExternalLink size={14} />
                        <span>Back to RAVU Website</span>
                    </Link>
                    <div className="flex items-center justify-between gap-2 px-2 pt-1 text-[11px] text-slate-400">
                        <span className="min-w-0 truncate">{account.email}</span>
                        <Link
                            href="/logout"
                            method="post"
                            as="button"
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-semibold text-rose-400 hover:text-rose-300"
                        >
                            <LogOut size={13} />
                            <span>Sign out</span>
                        </Link>
                    </div>
                </div>
            </aside>

            {/* Main workspace */}
            <div className="flex w-full min-w-0 flex-1 flex-col">
                <header className="sticky top-0 z-30 flex h-18 w-full items-center justify-between gap-4 border-b border-slate-200/80 bg-white px-4 sm:px-8 lg:px-10">
                    <div className="flex min-w-0 items-center gap-3">
                        <button
                            type="button"
                            aria-label="Open menu"
                            onClick={() => setMobileMenuOpen(true)}
                            className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
                        >
                            <Menu size={18} />
                        </button>
                        <div className="min-w-0">
                            <h1 className="truncate text-lg font-black tracking-tight text-slate-950 sm:text-xl">{current?.label}</h1>
                            <p className="truncate text-xs text-slate-500">
                                {account.name} • {account.email}
                            </p>
                        </div>
                    </div>
                    <button type="button" onClick={() => setActiveTab("verify")} className={`${primaryButton} shrink-0`}>
                        <QrCode size={15} />
                        <span className="hidden sm:inline">Verify Member ID</span>
                        <span className="sm:hidden">Verify</span>
                    </button>
                </header>

                <main className="w-full flex-1 space-y-6 p-4 sm:p-8 lg:px-10 lg:py-8">
                    {activeTab === "overview" && (
                        <>
                            <div className="flex flex-col gap-5 rounded-2xl bg-[#050B17] p-6 text-white sm:p-8 lg:flex-row lg:items-end lg:justify-between">
                                <div>
                                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">Welcome{firstName ? `, ${firstName}` : ""}</p>
                                    <h2 className="mt-2 max-w-2xl text-2xl font-black tracking-tight text-white sm:text-3xl">
                                        {registration.detailsDone ? "Check RAVU members at your counter." : "Register your business to join the partner network."}
                                    </h2>
                                    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                                        {registration.detailsDone
                                            ? `${business.name}: ${businessStatus.label.toLowerCase()}. Enter a member's RAVU ID to see if their membership is active.`
                                            : "Add your business details, TIN and licence, then upload your documents. RAVU reviews them before agreeing your member offers."}
                                    </p>
                                </div>
                                {nextStep && (
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab(nextStep.tab)}
                                        className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 self-start rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#00289a] transition-colors hover:bg-sky-50 lg:self-auto"
                                    >
                                        {nextStep.cta}
                                        <ArrowRight size={15} />
                                    </button>
                                )}
                            </div>

                            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                                {[
                                    { label: "Member ID checks", value: checks_last_30_days.toLocaleString(), note: "In the last 30 days", icon: ShieldCheck },
                                    { label: "Active member offers", value: "0", note: "Agreed with the RAVU team", icon: Tag },
                                    { label: "Unread updates", value: String(unread), note: unread ? "Open Partner Profile to read" : "You're up to date", icon: Bell },
                                    {
                                        label: "Business review",
                                        value: businessStatus.short,
                                        note: registration.detailsDone ? `Documents ${registration.uploaded}/${registration.requiredCount}` : "Not registered yet",
                                        icon: Building2,
                                    },
                                ].map((kpi) => {
                                    const Icon = kpi.icon;
                                    return (
                                        <div key={kpi.label} className={`${card} flex flex-col justify-between`}>
                                            <div className="flex items-center justify-between gap-3">
                                                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">{kpi.label}</span>
                                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#00289a]/10 text-[#00289a]">
                                                    <Icon size={19} />
                                                </span>
                                            </div>
                                            <div className="mt-4">
                                                <p className="text-3xl font-black tracking-tight text-slate-950 tabular-nums">{kpi.value}</p>
                                                <p className="mt-1 text-xs font-semibold text-slate-500">{kpi.note}</p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="grid gap-6 xl:grid-cols-12">
                                <div className={`${card} flex min-w-0 flex-col xl:col-span-8`}>
                                    <div className="border-b border-slate-100 pb-5">
                                        <h2 className="text-base font-black text-slate-950">Recent Member ID Checks</h2>
                                        <p className="text-xs text-slate-500">Members you have checked from this account.</p>
                                    </div>
                                    <ChecksTable checks={recentChecks} onStart={() => setActiveTab("verify")} />
                                </div>

                                <div className="space-y-6 xl:col-span-4">
                                    <div className={card}>
                                        <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-[11px] font-bold text-[#00289a]">
                                            <Sparkles size={13} />
                                            <span>Instant counter check</span>
                                        </div>
                                        <h3 className="mt-3 text-base font-black text-slate-950">Quick Member ID Check</h3>
                                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                                            Enter the RAVU ID shown in the member&apos;s app to confirm their membership before applying a member price.
                                        </p>
                                        <MemberCodeForm code={memberCode} setCode={setMemberCode} onSubmit={verifyMember} checking={checking} compact />
                                    </div>

                                    <div className={card}>
                                        <h3 className="text-sm font-black text-slate-950">Getting started</h3>
                                        <ul className="mt-4 space-y-3">
                                            {setupSteps.map((step) => (
                                                <li key={step.label} className="flex items-center gap-2.5 text-xs font-semibold">
                                                    {step.done ? (
                                                        <CheckCircle2 size={17} className="shrink-0 text-emerald-600" />
                                                    ) : (
                                                        <span className="h-[17px] w-[17px] shrink-0 rounded-full border-2 border-slate-300" />
                                                    )}
                                                    {!step.done && step.tab ? (
                                                        <button type="button" onClick={() => setActiveTab(step.tab)} className="cursor-pointer text-left text-[#00289a] hover:underline">
                                                            {step.label} →
                                                        </button>
                                                    ) : (
                                                        <span className={step.done ? "text-slate-500 line-through decoration-slate-300" : "text-slate-800"}>{step.label}</span>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        </>
                    )}

                    {activeTab === "verify" && (
                        <div className="grid gap-6 xl:grid-cols-12">
                            <div className={`${card} min-w-0 sm:p-8 xl:col-span-7`}>
                                <div className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
                                    <div>
                                        <h2 className="text-lg font-black text-slate-950">RAVU Member ID Terminal</h2>
                                        <p className="mt-0.5 text-xs text-slate-500">
                                            Check a member&apos;s RAVU ID before applying a member price on fuel, spare parts, garage work or insurance.
                                        </p>
                                    </div>
                                    <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 sm:self-auto">
                                        <ShieldCheck size={14} />
                                        <span>Live check</span>
                                    </span>
                                </div>

                                <MemberCodeForm code={memberCode} setCode={setMemberCode} onSubmit={verifyMember} checking={checking} />

                                {checkResult ? (
                                    <MemberResult result={checkResult} />
                                ) : (
                                    <div className="mt-6 rounded-2xl border border-dashed border-slate-200 p-6 text-center">
                                        <QrCode size={28} className="mx-auto text-slate-300" />
                                        <p className="mt-2 text-sm font-semibold text-slate-700">Enter a RAVU ID to check a member</p>
                                        <p className="mt-1 text-xs text-slate-500">Member IDs look like RAVU-00042.</p>
                                    </div>
                                )}
                            </div>

                            <div className={`${card} flex min-w-0 flex-col justify-between sm:p-8 xl:col-span-5`}>
                                <div>
                                    <h3 className="text-base font-black text-slate-950">Recent checks</h3>
                                    <p className="mt-1 text-xs text-slate-500">The last members checked from this account.</p>
                                    {recentChecks.length === 0 ? (
                                        <p className="mt-5 rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-xs text-slate-500">No checks yet.</p>
                                    ) : (
                                        <ul className="mt-5 space-y-3">
                                            {recentChecks.slice(0, 6).map((check) => {
                                                const meta = RESULTS[check.result] || RESULTS.not_found;
                                                return (
                                                    <li key={check.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-mono text-xs font-bold text-[#00289a]">{check.code}</span>
                                                                {check.name && <span className="truncate text-xs font-bold text-slate-900">{check.name}</span>}
                                                            </div>
                                                            <p className="mt-0.5 text-[11px] text-slate-500">{formatTime(check.checked_at)}</p>
                                                        </div>
                                                        <span className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${TONES[meta.tone].pill}`}>{meta.label}</span>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </div>
                                <div className="mt-6 rounded-xl border border-sky-100 bg-sky-50/60 p-4">
                                    <p className="text-xs font-bold text-slate-900">Counter tip</p>
                                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                                        Ask the member to open the RAVU app and show their Member ID. Match the name and vehicle before you apply a member price.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === "offers" && (
                        <ComingSoon
                            icon={Tag}
                            title="No member offers yet"
                            text="Member offers are agreed with the RAVU team: what members pay less on, by how much, and at which branches. Once they are agreed they appear here and in the RAVU app."
                            whatsappHref={whatsappHref}
                            ask="Talk to RAVU about offers"
                        />
                    )}

                    {activeTab === "business" && (
                        <BusinessPanel
                            business={business}
                            documents={documents}
                            categories={categories}
                            areas={areas}
                            documentLimitKb={documentLimitKb}
                            goToBranches={() => setActiveTab("branches")}
                        />
                    )}

                    {activeTab === "branches" && <BranchesPanel business={business} areas={areas} goToBusiness={() => setActiveTab("business")} />}

                    {activeTab === "settings" && (
                        <div className="grid gap-6 xl:grid-cols-12">
                            <form onSubmit={saveAccount} noValidate className={`${card} min-w-0 space-y-5 sm:p-8 xl:col-span-7`}>
                                <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                                    <div>
                                        <h2 className="text-lg font-black text-slate-950">Partner Profile</h2>
                                        <p className="text-xs text-slate-500">How RAVU reaches you about your partner account.</p>
                                    </div>
                                    <button type="submit" disabled={form.processing || !form.isDirty} className={`${primaryButton} self-start sm:self-auto`}>
                                        <Save size={14} />
                                        <span>{form.processing ? "Saving…" : "Save changes"}</span>
                                    </button>
                                </div>

                                <dl className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/60 px-4 text-xs">
                                    <Row label="Email">
                                        <span className="truncate">{account.email}</span>
                                        <Verified ok={account.email_verified} />
                                    </Row>
                                    <Row label="Phone">
                                        {account.phone || "Not set"}
                                        <Verified ok={account.phone_verified} />
                                    </Row>
                                    <Row label="Status">
                                        <span className="capitalize">{account.status}</span>
                                    </Row>
                                </dl>
                                {!account.email_verified && (
                                    <p className="text-xs text-slate-600">
                                        Confirm your email to receive RAVU updates there.{" "}
                                        <Link as="button" method="post" href="/email/verification-notification" className="cursor-pointer font-bold text-[#00289a] hover:underline">
                                            Send the link
                                        </Link>
                                    </p>
                                )}

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field id="name" label="Full name" error={form.errors.name}>
                                        <input id="name" type="text" autoComplete="name" value={form.data.name} onChange={(e) => form.setData("name", e.target.value)} className={inputClass} />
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
                                            className={inputClass}
                                        />
                                    </Field>
                                </div>
                                <fieldset>
                                    <legend className="text-xs font-bold text-slate-700">Contact me by</legend>
                                    <div className="mt-2 flex gap-6 text-sm text-slate-700">
                                        {[
                                            ["whatsapp", "WhatsApp"],
                                            ["email", "Email"],
                                        ].map(([value, label]) => (
                                            <label key={value} className="flex cursor-pointer items-center gap-2.5">
                                                <input
                                                    type="radio"
                                                    name="preferred_communication"
                                                    value={value}
                                                    checked={form.data.preferred_communication === value}
                                                    onChange={() => form.setData("preferred_communication", value)}
                                                    className="h-4 w-4 border-slate-300 text-[#00289a]"
                                                />
                                                {label}
                                            </label>
                                        ))}
                                    </div>
                                </fieldset>
                            </form>

                            <div className={`${card} h-fit min-w-0 sm:p-7 xl:col-span-5`}>
                                <h3 className="flex items-center gap-2 text-base font-black text-slate-950">
                                    <Bell size={18} className="text-[#00289a]" />
                                    Updates
                                    {unread > 0 && <span className="rounded-full bg-[#00289a] px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">{unread}</span>}
                                </h3>
                                {notifications.length === 0 ? (
                                    <p className="mt-4 text-xs text-slate-500">No updates yet.</p>
                                ) : (
                                    <ul className="mt-4 divide-y divide-slate-100">
                                        {notifications.map((n) => (
                                            <li key={n.id} className="py-3.5">
                                                <div className="flex items-start justify-between gap-3">
                                                    <p className={`text-sm ${n.read_at ? "text-slate-700" : "font-bold text-slate-950"}`}>{n.data.subject}</p>
                                                    <span className="shrink-0 text-[11px] text-slate-400">{formatDate(n.created_at)}</span>
                                                </div>
                                                <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.data.message}</p>
                                                {!n.read_at && (
                                                    <button
                                                        type="button"
                                                        onClick={() => router.post(`/partner/notifications/${n.id}/read`, {}, { preserveScroll: true })}
                                                        className="mt-2 cursor-pointer text-xs font-bold text-[#00289a] hover:underline"
                                                    >
                                                        Mark as read
                                                    </button>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                {whatsappHref && (
                                    <a
                                        href={whatsappHref}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="mt-5 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50"
                                    >
                                        <MessageCircle size={15} />
                                        Talk to RAVU on WhatsApp
                                    </a>
                                )}
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}

function MemberCodeForm({ code, setCode, onSubmit, checking, compact = false }) {
    return (
        <form onSubmit={onSubmit} className={compact ? "mt-4 space-y-3" : "mt-5 flex flex-col gap-3 sm:flex-row"}>
            <label htmlFor={compact ? "member-code-quick" : "member-code"} className="sr-only">
                RAVU Member ID
            </label>
            <div className="relative flex-1">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                    id={compact ? "member-code-quick" : "member-code"}
                    type="text"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="RAVU ID, e.g. RAVU-00042"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-3 pl-10 pr-4 font-mono text-sm font-bold text-slate-900 placeholder:font-sans placeholder:font-normal focus:border-[#00289a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00289a]/15"
                />
            </div>
            <button type="submit" disabled={checking || !code.trim()} className={`${primaryButton} py-3 ${compact ? "w-full" : "px-6"}`}>
                {checking ? "Checking…" : compact ? "Check member →" : "Verify Member ID"}
            </button>
        </form>
    );
}

function MemberResult({ result }) {
    const meta = RESULTS[result.result] || RESULTS.not_found;
    const tone = TONES[meta.tone];
    const Icon = meta.icon;
    const details = [
        ["Plan", result.plan],
        [result.result === "active" ? "Valid until" : "Ended", result.valid_until ? formatDate(result.valid_until) : null],
        ["Vehicle", [result.vehicle, result.plate].filter(Boolean).join(" • ") || null],
    ].filter(([, value]) => value);

    return (
        <div className={`mt-6 space-y-5 rounded-2xl border p-6 ${tone.box}`} role="status" aria-live="polite">
            <div className="flex items-center gap-3.5">
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-xs ${tone.icon}`}>
                    <Icon size={24} />
                </div>
                <div className="min-w-0">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${tone.pill}`}>{meta.label}</span>
                    <h3 className="mt-1 flex items-center gap-2 text-lg font-black text-slate-950">
                        {result.name ? (
                            <>
                                <UserRound size={18} className="shrink-0 text-slate-400" />
                                {result.name}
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
                <dl className="grid gap-3 rounded-xl border border-white bg-white/80 p-3.5 sm:grid-cols-3">
                    {details.map(([label, value]) => (
                        <div key={label}>
                            <dt className="text-[10px] font-bold uppercase text-slate-400">{label}</dt>
                            <dd className="mt-0.5 text-xs font-bold text-slate-900">{value}</dd>
                        </div>
                    ))}
                </dl>
            )}

            <p className={`text-xs font-semibold ${tone.text}`}>{meta.advice}</p>
        </div>
    );
}

function ChecksTable({ checks, onStart }) {
    if (checks.length === 0) {
        return (
            <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <ShieldCheck size={28} className="text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-700">No member checks yet</p>
                <p className="mt-1 max-w-sm text-xs text-slate-500">When a member shows you their RAVU ID, check it here before you apply a member price.</p>
                <button type="button" onClick={onStart} className={`${primaryButton} mt-4`}>
                    <QrCode size={15} />
                    Check a Member ID
                </button>
            </div>
        );
    }

    return (
        <div className="mt-4 flex-1 overflow-x-auto">
            <table className="w-full text-left text-xs">
                <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        <th className="pb-3 pr-4">Member ID</th>
                        <th className="pb-3 pr-4">Member</th>
                        <th className="pb-3 pr-4">Checked</th>
                        <th className="pb-3 text-right">Result</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {checks.map((check) => {
                        const meta = RESULTS[check.result] || RESULTS.not_found;
                        return (
                            <tr key={check.id} className="transition-colors hover:bg-slate-50/70">
                                <td className="py-3.5 pr-4 font-mono font-bold text-[#00289a]">{check.code}</td>
                                <td className="py-3.5 pr-4 font-bold text-slate-900">{check.name || "—"}</td>
                                <td className="py-3.5 pr-4 whitespace-nowrap text-slate-500">{formatTime(check.checked_at)}</td>
                                <td className="py-3.5 text-right">
                                    <span className={`inline-flex whitespace-nowrap rounded-lg px-2.5 py-1 font-bold ${TONES[meta.tone].pill}`}>{meta.label}</span>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

function ComingSoon({ icon: Icon, title, text, whatsappHref, ask }) {
    return (
        <div className={`${card} flex flex-col items-center px-6 py-14 text-center sm:py-20`}>
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#00289a]/10 text-[#00289a]">
                <Icon size={26} />
            </span>
            <h2 className="mt-4 text-lg font-black text-slate-950">{title}</h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-500">{text}</p>
            {whatsappHref && (
                <a href={whatsappHref} target="_blank" rel="noreferrer" className={`${primaryButton} mt-6`}>
                    <MessageCircle size={15} />
                    {ask}
                </a>
            )}
        </div>
    );
}

function Row({ label, children }) {
    return (
        <div className="flex items-center justify-between gap-4 py-3">
            <dt className="shrink-0 font-semibold text-slate-500">{label}</dt>
            <dd className="flex min-w-0 items-center gap-2 text-right font-bold text-slate-900">{children}</dd>
        </div>
    );
}

function Verified({ ok }) {
    return ok ? (
        <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-700">
            <CheckCircle2 size={14} />
            Confirmed
        </span>
    ) : (
        <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-amber-700">
            <CircleAlert size={14} />
            Not confirmed
        </span>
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
                <p role="alert" className="mt-1.5 text-xs text-rose-700">
                    {error}
                </p>
            )}
        </div>
    );
}
