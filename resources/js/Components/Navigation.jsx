import { Link, usePage } from "@inertiajs/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
    ArrowRight,
    BadgeCheck,
    Bike,
    Building2,
    Handshake,
    IdCard,
    Info,
    LifeBuoy,
    ListChecks,
    Menu,
    Network,
    UserRound,
    X,
} from "lucide-react";
import { useEffect, useState } from "react";
import RAVULogo from "./RAVULogo";
import { WhatsAppMark } from "./FloatingActions";
import LanguagePicker from "./LanguagePicker";
import { useUiText } from "../content/uiText";
import { keyFor, useSiteContent } from "../content";

export default function Navigation({
    transparent = false,
    onDark = false,
}) {
    const { url } = usePage();
    const { navigation } = useSiteContent("global");
    const t = useUiText();
    const reduceMotion = useReducedMotion();
    const [isOpen, setIsOpen] = useState(false);
    const [isScrolled, setIsScrolled] = useState(false);
    const currentPath = url.split("?")[0];

    useEffect(() => {
        let ticking = false;
        let previousScrolled = null;
        const updateScrollState = () => {
            if (ticking) return;
            ticking = true;
            window.requestAnimationFrame(() => {
                const nextScrolled = window.scrollY > 8;
                if (nextScrolled !== previousScrolled) {
                    previousScrolled = nextScrolled;
                    setIsScrolled(nextScrolled);
                }
                ticking = false;
            });
        };
        updateScrollState();
        window.addEventListener("scroll", updateScrollState, { passive: true });
        return () => window.removeEventListener("scroll", updateScrollState);
    }, []);

    useEffect(() => {
        const closeOnEscape = (event) =>
            event.key === "Escape" && setIsOpen(false);
        document.addEventListener("keydown", closeOnEscape);
        return () => document.removeEventListener("keydown", closeOnEscape);
    }, []);

    useEffect(() => {
        // Prevent background scrolling on mobile only to avoid desktop scrollbar layout shift
        if (isOpen && typeof window !== "undefined" && window.innerWidth < 768) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "";
        }
        return () => {
            document.body.style.overflow = "";
        };
    }, [isOpen]);

    useEffect(() => setIsOpen(false), [currentPath]);

    const ecosystemLink = navigation.links.find((link) => link.href === "/");
    const menuGroups = buildMenuGroups(navigation, t);

    const isActive = (href) =>
        href === "/" ? currentPath === "/" : currentPath.startsWith(href);

    const overMedia = transparent && !isScrolled && onDark && !isOpen;
    const headerClass = isOpen
        ? "border-slate-200 bg-white shadow-md"
        : overMedia
          ? "border-transparent bg-transparent"
          : "border-slate-100 bg-white/95 shadow-xs";

    const toggleButton = (
        <button
            type="button"
            onClick={() => setIsOpen((open) => !open)}
            aria-expanded={isOpen}
            aria-controls="ravu-navigation-menu"
            aria-label={
                isOpen ? "Close navigation menu" : "Open navigation menu"
            }
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                overMedia
                    ? "text-white hover:bg-white/10"
                    : "text-slate-800 hover:bg-slate-100"
            }`}
        >
            {isOpen ? (
                <X size={20} aria-hidden="true" />
            ) : (
                <Menu size={20} aria-hidden="true" />
            )}
        </button>
    );

    return (
        <header
            className={`sticky top-0 z-50 border-b transition-colors duration-150 ${headerClass}`}
        >
            <nav
                className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:gap-6 sm:px-8 lg:h-18 lg:px-10"
                aria-label="Primary navigation"
            >
                {/* Brand Logo */}
                <Link
                    href="/"
                    prefetch="click"
                    aria-label="RAVU home"
                    onClick={() => setIsOpen(false)}
                    className="shrink-0 rounded-md transition-opacity hover:opacity-90"
                >
                    {/* On phones the emblem alone, so Ecosystem and the menu button fit beside it */}
                    <RAVULogo variant={overMedia ? "light" : "dark"} wordmarkClassName="hidden sm:inline" />
                </Link>

                {/* The landing page, right after the logo. Below 390px it stays in the menu
                    (and the logo goes home), so the menu button always fits on screen. */}
                {ecosystemLink && (
                    <Link
                        href={ecosystemLink.href}
                        prefetch="click"
                        aria-current={isActive(ecosystemLink.href) ? "page" : undefined}
                        className={`relative mr-auto hidden whitespace-nowrap py-1 text-sm font-semibold transition-colors min-[390px]:inline-block sm:ml-3 lg:ml-8 ${
                            isActive(ecosystemLink.href)
                                ? overMedia ? "text-white font-semibold" : "text-[#040D35] font-semibold"
                                : overMedia
                                  ? "text-white/80 hover:text-white"
                                  : "text-slate-600 hover:text-slate-950"
                        }`}
                    >
                        {ecosystemLink.label}
                        {isActive(ecosystemLink.href) && (
                            <span
                                className={`absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${overMedia ? "bg-white" : "bg-[#040D35]"}`}
                                aria-hidden="true"
                            />
                        )}
                    </Link>
                )}

                {/* Right: language, Become a partner, menu. Every page link lives in the menu. */}
                <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-3">
                    <LanguagePicker onDark={overMedia} />

                    <Link
                        href={navigation.secondaryCta.href}
                        prefetch="click"
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#040D35] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#1A2563] active:scale-[0.98] sm:px-4"
                    >
                        <span>{navigation.secondaryCta.label}</span>
                        <ArrowRight size={13} className="hidden sm:block" aria-hidden="true" />
                    </Link>

                    {toggleButton}
                </div>
            </nav>

            {/* Background Backdrop Overlay (closes menu on outside click) */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        key="nav-backdrop"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                        onClick={() => setIsOpen(false)}
                        className="fixed inset-0 top-16 lg:top-18 z-40 bg-slate-950/30"
                        aria-hidden="true"
                    />
                )}
            </AnimatePresence>

            {/* Fast GPU-composited Overlay Menu (no page layout reflow) */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        id="ravu-navigation-menu"
                        key="nav-menu"
                        initial={
                            reduceMotion ? false : { opacity: 0, y: -8 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                            reduceMotion
                                ? { opacity: 0 }
                                : { opacity: 0, y: -6 }
                        }
                        transition={{
                            duration: reduceMotion ? 0 : 0.16,
                            ease: [0.16, 1, 0.3, 1],
                        }}
                        className="absolute top-full left-0 right-0 z-50 w-full border-b border-slate-200 bg-white shadow-[0_12px_24px_rgba(15,23,42,0.08)] will-change-transform"
                    >
                        <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain px-5 pb-6 pt-6 sm:px-8 sm:pb-8 lg:max-h-[calc(100dvh-4.5rem)] lg:pt-8">
                            <div className="mx-auto max-w-7xl">
                                <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
                                    <div className="grid gap-7 sm:grid-cols-2 sm:gap-x-8 lg:col-span-9 lg:grid-cols-4">
                                        {menuGroups.map((group, groupIndex) => (
                                            <motion.div
                                                key={group.id}
                                                initial={reduceMotion ? false : { opacity: 0, transform: "translateY(6px)" }}
                                                animate={{ opacity: 1, transform: "translateY(0px)" }}
                                                transition={{ duration: reduceMotion ? 0 : 0.22, delay: reduceMotion ? 0 : 0.03 * groupIndex, ease: [0.16, 1, 0.3, 1] }}
                                            >
                                                <p className="px-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                                                    {group.title}
                                                </p>
                                                <ul className="mt-2.5 space-y-1">
                                                    {group.items.map((item) => {
                                                        const active = isActive(item.href);
                                                        const Icon = item.icon;
                                                        return (
                                                            <li key={`${group.id}-${item.href}`}>
                                                                <Link
                                                                    href={item.href}
                                                                    prefetch="click"
                                                                    aria-current={active ? "page" : undefined}
                                                                    onClick={() => setIsOpen(false)}
                                                                    className={`group flex min-h-12 items-center gap-3 rounded-xl px-2 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] ${
                                                                        active ? "bg-[#EBF3FE]" : "hover:bg-slate-50"
                                                                    }`}
                                                                >
                                                                    <span
                                                                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition-colors ${
                                                                            active
                                                                                ? "bg-[#040D35] text-white"
                                                                                : "bg-[#EBF3FE] text-[#040D35] group-hover:bg-[#040D35] group-hover:text-white"
                                                                        }`}
                                                                        aria-hidden="true"
                                                                    >
                                                                        <Icon size={17} strokeWidth={2} />
                                                                    </span>
                                                                    <span className={`flex-1 text-[15px] font-semibold ${active ? "text-[#040D35]" : "text-slate-800 group-hover:text-slate-950"}`}>
                                                                        {item.label}
                                                                    </span>
                                                                    {active && (
                                                                        <span className="mr-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#040D35]" aria-hidden="true" />
                                                                    )}
                                                                </Link>
                                                            </li>
                                                        );
                                                    })}
                                                </ul>
                                            </motion.div>
                                        ))}
                                    </div>

                                    {/* Partner card (computer only, the button is already in the bar on phones) */}
                                    <div className="relative hidden overflow-hidden rounded-2xl bg-[#040D35] p-6 text-white lg:col-span-3 lg:flex lg:flex-col lg:justify-between">
                                        <span className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#1864E8]/25 blur-2xl" aria-hidden="true" />
                                        <div className="relative">
                                            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10" aria-hidden="true">
                                                <Handshake size={19} />
                                            </span>
                                            <p className="mt-5 text-lg font-semibold leading-snug tracking-[-0.01em] text-balance">
                                                {t.partnerCardTitle}
                                            </p>
                                        </div>
                                        <Link
                                            href={navigation.secondaryCta.href}
                                            onClick={() => setIsOpen(false)}
                                            className="relative mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-[#040D35] transition-colors hover:bg-[#EBF3FE]"
                                        >
                                            {navigation.secondaryCta.label}
                                            <ArrowRight size={15} aria-hidden="true" />
                                        </Link>
                                    </div>
                                </div>

                                {/* Sign in, app and chat */}
                                <div className="mt-8 flex flex-col-reverse gap-4 border-t border-slate-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
                                    <Link
                                        href="/login"
                                        prefetch="click"
                                        onClick={() => setIsOpen(false)}
                                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 text-sm font-semibold text-slate-700 transition-colors hover:text-slate-950 sm:justify-start"
                                    >
                                        <UserRound size={17} aria-hidden="true" />
                                        {navigation.signInLabel}
                                    </Link>
                                    <div className="flex flex-col-reverse gap-3 sm:flex-row">
                                        <a
                                            href="/join"
                                            onClick={() => setIsOpen(false)}
                                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-300 hover:bg-slate-50"
                                        >
                                            <WhatsAppMark className="h-[18px] w-[18px] text-[#128C4A]" />
                                            {t.registerInterest}
                                        </a>
                                        <Link
                                            href={navigation.primaryCta.href}
                                            onClick={() => setIsOpen(false)}
                                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#040D35] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1A2563]"
                                        >
                                            {navigation.primaryCta.label}
                                            <ArrowRight size={15} aria-hidden="true" />
                                        </Link>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </header>
    );
}

/** Icons for the menu, by page. */
const MENU_ICONS = {
    "/": Network,
    "/how-it-works": ListChecks,
    "/for-riders": Bike,
    "/membership": IdCard,
    "/benefits": BadgeCheck,
    "/partners": Building2,
    "/about-ravu": Info,
    "/support": LifeBuoy,
};

/**
 * The menu's four groups. Labels come from the editable links (global.navigation.links);
 * a link added in the editor that no group names is shown under Company.
 */
function buildMenuGroups(navigation, t) {
    const links = navigation.links;
    const pick = (href) => links.find((link) => link.href === href);
    const groups = [
        { id: "explore", title: t.menuExplore, hrefs: ["/", "/how-it-works"] },
        { id: "members", title: t.menuMembers, hrefs: ["/for-riders", "/membership", "/benefits"] },
        { id: "business", title: t.menuBusiness, hrefs: ["/partners"] },
        { id: "company", title: t.menuCompany, hrefs: ["/about-ravu", "/support"] },
    ];
    const used = new Set(groups.flatMap((group) => group.hrefs));
    const extra = links.filter((link) => !used.has(link.href));

    return groups.map((group) => {
        const items = group.hrefs
            .map(pick)
            .filter(Boolean)
            .map((link) => ({ ...link, icon: MENU_ICONS[link.href] || ArrowRight }));
        if (group.id === "business" && navigation.secondaryCta?.label) {
            items.push({ label: navigation.secondaryCta.label, href: "/register", icon: Handshake });
        }
        if (group.id === "company") {
            items.push(...extra.map((link) => ({ ...link, icon: ArrowRight })));
        }
        return { ...group, items };
    });
}
