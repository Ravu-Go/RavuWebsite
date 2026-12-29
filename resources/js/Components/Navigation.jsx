import { Link, usePage } from "@inertiajs/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
    Menu,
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
    const menuPages = buildMenuPages(navigation);

    // A section on this page: scroll there without reloading. Another page: open it at that section.
    const goToSection = (event, href, id) => {
        setIsOpen(false);
        if (href !== currentPath) return;
        event.preventDefault();
        window.history.replaceState(window.history.state, "", `${href}#${id}`);
        window.dispatchEvent(new CustomEvent("ravu:section", { detail: id }));
        document.getElementById(id)?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    };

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

                    {/* Become a partner always opens partner sign-up */}
                    <Link
                        href="/register"
                        prefetch="click"
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#040D35] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#1A2563] active:scale-[0.98] sm:px-4"
                    >
                        <span>{navigation.secondaryCta.label}</span>
                    </Link>

                    {toggleButton}
                </div>
            </nav>

            {/* Backdrop: a click outside closes the menu */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        key="nav-backdrop"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                        onClick={() => setIsOpen(false)}
                        className="fixed inset-0 top-16 z-40 bg-slate-950/30 lg:top-18"
                        aria-hidden="true"
                    />
                )}
            </AnimatePresence>

            {/* The menu: one column per page, its sections listed under it */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        id="ravu-navigation-menu"
                        key="nav-menu"
                        role="dialog"
                        aria-label={t.menu}
                        initial={reduceMotion ? false : { opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                        transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute top-full right-0 left-0 z-50 w-full border-b border-slate-200 bg-white shadow-[0_12px_24px_rgba(15,23,42,0.08)] will-change-transform"
                    >
                        <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain px-5 pt-6 pb-6 sm:px-8 sm:pb-8 lg:max-h-[calc(100dvh-4.5rem)] lg:pt-8">
                            <div className="mx-auto max-w-7xl">
                                <nav aria-label={t.menu} className="grid grid-cols-2 gap-x-5 gap-y-7 sm:gap-x-8 md:grid-cols-3 lg:grid-cols-5">
                                    {menuPages.map((page, index) => {
                                        const active = isActive(page.href);
                                        const sections = t.menuSections?.[page.href] || [];
                                        return (
                                            <motion.div
                                                key={page.href}
                                                initial={reduceMotion ? false : { opacity: 0, transform: "translateY(6px)" }}
                                                animate={{ opacity: 1, transform: "translateY(0px)" }}
                                                transition={{ duration: reduceMotion ? 0 : 0.22, delay: reduceMotion ? 0 : 0.03 * index, ease: [0.16, 1, 0.3, 1] }}
                                            >
                                                <Link
                                                    href={page.href}
                                                    prefetch="click"
                                                    aria-current={active ? "page" : undefined}
                                                    onClick={() => setIsOpen(false)}
                                                    className={`inline-block rounded-md text-[17px] font-semibold tracking-[-0.01em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] ${active ? "text-[#1d4ed8]" : "text-slate-950 hover:text-[#1d4ed8]"}`}
                                                >
                                                    {page.label}
                                                </Link>
                                                {sections.length > 0 && (
                                                    <ul className="mt-3 space-y-0.5">
                                                        {sections.map(([id, label]) => (
                                                            <li key={id}>
                                                                <Link
                                                                    href={`${page.href}#${id}`}
                                                                    prefetch="click"
                                                                    onClick={(event) => goToSection(event, page.href, id)}
                                                                    className="-mx-2 block rounded-lg px-2 py-1.5 pl-4 text-[15px] text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-[#1864E8]"
                                                                >
                                                                    {label}
                                                                </Link>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                )}
                                            </motion.div>
                                        );
                                    })}
                                </nav>

                                {/* Sign in, register interest and membership */}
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

/**
 * The menu's pages, in order. Labels come from the editable links
 * (global.navigation.links); a link added in the editor goes at the end.
 */
const MENU_ORDER = ["/", "/membership", "/partners", "/about-ravu", "/support"];

function buildMenuPages(navigation) {
    const links = navigation.links;
    const known = MENU_ORDER.map((href) => links.find((link) => link.href === href)).filter(Boolean);
    const extra = links.filter((link) => !MENU_ORDER.includes(link.href));
    return [...known, ...extra];
}
