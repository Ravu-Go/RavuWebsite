import { useLocale } from "../content/uiText";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronDown, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** Must match App\Services\SiteContentService::LOCALE_COOKIE. */
const COOKIE = "ravu_lang";

/**
 * Where RAVU works and the languages offered there. RAVU is only in Tanzania
 * today; add a region here (with its flag) when that changes.
 */
const REGIONS = [
    {
        id: "tz",
        name: { en: "Tanzania", sw: "Tanzania" },
        Flag: TanzaniaFlag,
        languages: [
            { code: "sw", label: "Kiswahili" },
            { code: "en", label: "English" },
        ],
    },
];

const TEXT = {
    en: { open: "Change language", title: "Choose your language", close: "Close" },
    sw: { open: "Badilisha lugha", title: "Chagua lugha yako", close: "Funga" },
};


function chooseLocale(code) {
    document.cookie = `${COOKIE}=${code}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    // A full reload, so every page (and anything cached for quick navigation) comes back in the new language.
    window.location.reload();
}

/**
 * Flag + language code button that opens a small window to pick the language.
 * `variant="menu"` is the full-width row used in the phone menu.
 */
export default function LanguagePicker({ variant = "bar", onDark = false, onPicked, alwaysShowCode = false }) {
    const locale = useLocale();
    const t = TEXT[locale];
    const [open, setOpen] = useState(false);
    const current = REGIONS[0];
    const CurrentFlag = current.Flag;
    const currentLabel = current.languages.find((l) => l.code === locale)?.label;

    const button =
        variant === "menu" ? (
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-haspopup="dialog"
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50"
            >
                <span className="flex items-center gap-3">
                    <CurrentFlag className="h-4 w-6 rounded-[3px]" />
                    {currentLabel}
                </span>
                <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
                    {t.open}
                    <ChevronDown size={14} aria-hidden="true" />
                </span>
            </button>
        ) : (
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-haspopup="dialog"
                aria-label={`${t.open}: ${currentLabel}`}
                className={`inline-flex h-9 items-center gap-2 rounded-full px-2.5 text-xs font-semibold transition-colors ${
                    onDark
                        ? "text-white hover:bg-white/10"
                        : "text-slate-800 hover:bg-slate-100"
                }`}
            >
                <CurrentFlag className="h-3.5 w-5 rounded-[3px]" />
                <span className={alwaysShowCode ? "" : "hidden min-[400px]:inline"}>{locale.toUpperCase()}</span>
            </button>
        );

    return (
        <>
            {button}
            <LanguageDialog
                open={open}
                locale={locale}
                onClose={() => setOpen(false)}
                onChoose={(code) => {
                    setOpen(false);
                    onPicked?.();
                    if (code !== locale) chooseLocale(code);
                }}
            />
        </>
    );
}

function LanguageDialog({ open, locale, onClose, onChoose }) {
    const reduceMotion = useReducedMotion();
    const t = TEXT[locale];
    const firstRef = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (event) => event.key === "Escape" && onClose();
        document.addEventListener("keydown", onKey);
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        firstRef.current?.focus();
        return () => {
            document.removeEventListener("keydown", onKey);
            document.body.style.overflow = previous;
        };
    }, [open, onClose]);

    if (typeof document === "undefined") return null;

    return createPortal(
        <AnimatePresence>
            {open && (
                <motion.div
                    key="language-dialog"
                    className="fixed inset-0 z-[70] flex items-start justify-center bg-slate-950/40 px-4 pt-24 sm:items-center sm:pt-0"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reduceMotion ? 0 : 0.15 }}
                    onClick={onClose}
                >
                    <motion.div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="language-dialog-title"
                        onClick={(event) => event.stopPropagation()}
                        initial={reduceMotion ? false : { opacity: 0, transform: "translateY(8px) scale(0.98)" }}
                        animate={{ opacity: 1, transform: "translateY(0px) scale(1)" }}
                        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, transform: "translateY(6px) scale(0.98)" }}
                        transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-[0_24px_60px_-12px_rgba(4,13,53,0.35)] sm:p-6"
                    >
                        <div className="flex items-center justify-between gap-4">
                            <h2 id="language-dialog-title" className="text-lg font-semibold tracking-tight text-slate-950">
                                {t.title}
                            </h2>
                            <button
                                type="button"
                                onClick={onClose}
                                aria-label={t.close}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                            >
                                <X size={18} aria-hidden="true" />
                            </button>
                        </div>

                        <ul className="mt-4 space-y-2">
                            {REGIONS.map((region, regionIndex) => {
                                const Flag = region.Flag;
                                return (
                                    <li
                                        key={region.id}
                                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F6F8FB] px-4 py-3"
                                    >
                                        <span className="flex items-center gap-3 text-[15px] font-semibold text-slate-950">
                                            <Flag className="h-5 w-7 rounded-[4px] shadow-[0_0_0_1px_rgba(15,23,42,0.08)]" />
                                            {region.name[locale]}
                                        </span>
                                        <span className="flex items-center gap-2">
                                            {region.languages.map((language, languageIndex) => {
                                                const active = language.code === locale;
                                                return (
                                                    <button
                                                        key={language.code}
                                                        ref={regionIndex === 0 && languageIndex === 0 ? firstRef : undefined}
                                                        type="button"
                                                        lang={language.code}
                                                        aria-pressed={active}
                                                        onClick={() => onChoose(language.code)}
                                                        className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors ${
                                                            active
                                                                ? "bg-[#040D35] text-white"
                                                                : "text-slate-700 hover:bg-white hover:text-slate-950"
                                                        }`}
                                                    >
                                                        {active && <Check size={14} aria-hidden="true" />}
                                                        {language.label}
                                                    </button>
                                                );
                                            })}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body,
    );
}

/** Flag of Tanzania: green and blue split by a black band edged in yellow. */
function TanzaniaFlag({ className = "" }) {
    const clip = `tz-flag-${useId().replace(/:/g, "")}`;
    return (
        <svg viewBox="0 0 30 20" className={className} aria-hidden="true" preserveAspectRatio="none">
            <clipPath id={clip}>
                <rect width="30" height="20" rx="2" />
            </clipPath>
            <g clipPath={`url(#${clip})`}>
                <path d="M0 0h30v20H0z" fill="#1EB53A" />
                <path d="M30 0v20H0z" fill="#00A3DD" />
                <path d="M0 20 30 0" stroke="#FCD116" strokeWidth="8.5" />
                <path d="M0 20 30 0" stroke="#000" strokeWidth="5.5" />
            </g>
        </svg>
    );
}
