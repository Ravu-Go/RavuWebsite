import { Check, Plus, Share, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocale } from "../../content/uiText";
import InfoTip from "../InfoTip";
import { primaryButton, secondaryButton } from "./portalUi";

/*
 * RAVU Partner: the partner portal as an installable app (PWA).
 *
 * Only the portal is the app: its manifest (public/partner-app/manifest.webmanifest)
 * and service worker (public/partner-sw.js) are scoped to /partner, and they are
 * added to the page only while the portal is open, so the public site never offers
 * an install. The worker stores no partner data (see the file for what it keeps).
 *
 * Signed-in partners are offered the install by a toast, once per sign-in, a few
 * seconds after the portal opens, and by a card at the foot of the sidebar on
 * computers that is always there. Chrome and Edge install it from their own prompt;
 * Safari has none, so it shows short steps instead: Add to Home Screen on iPhone and
 * iPad, File > Add to Dock on a Mac. "Not now" hides both for two weeks; once the app
 * is installed it is not offered again.
 */

const DISMISS_KEY = "ravu-partner-app-dismissed";
const DISMISS_DAYS = 14;
const TOAST_SHOWN_KEY = "ravu-partner-app-toast-shown";
const SCOPE = "/partner";

const TEXT = {
    en: {
        title: "Install RAVU Partner",
        info: "Open your portal from your home screen, in its own window. You sign in as you do here.",
        sidebarTitle: "Get the RAVU Partner app",
        sidebarInfo: "Open the portal from your Dock, taskbar or Start menu, in its own window.",
        notNow: "Not now",
        install: "Install app",
        iosTitle: "Add RAVU Partner to your iPhone",
        steps: ["Tap Share in Safari's bar", "Choose “Add to Home Screen”", "Tap “Add”. The icon appears on your home screen"],
        gotIt: "Got it",
        close: "Close",
        howTo: "How to install",
        macSteps: ["In the menu bar, click File", "Choose “Add to Dock”", "Click “Add”. RAVU Partner appears in your Dock"],
        toastTitle: "Install the RAVU Partner app",
        toastPhone: "Open your portal from your home screen",
        toastComputer: "Open your portal from your Dock or taskbar",
        installShort: "Install",
    },
    sw: {
        title: "Sakinisha RAVU Partner",
        info: "Fungua lango lako kutoka skrini ya mwanzo, kwenye dirisha lake. Unaingia kama unavyoingia hapa.",
        sidebarTitle: "Pata programu ya RAVU Partner",
        sidebarInfo: "Fungua lango kutoka Dock, taskbar au menyu ya Start, kwenye dirisha lake.",
        notNow: "Si sasa",
        install: "Sakinisha",
        iosTitle: "Ongeza RAVU Partner kwenye iPhone yako",
        steps: ["Gusa Share kwenye upau wa Safari", "Chagua “Add to Home Screen”", "Gusa “Add”. Aikoni itaonekana kwenye skrini ya mwanzo"],
        gotIt: "Nimeelewa",
        close: "Funga",
        howTo: "Jinsi ya kusakinisha",
        macSteps: ["Kwenye upau wa menyu, bofya File", "Chagua “Add to Dock”", "Bofya “Add”. RAVU Partner itaonekana kwenye Dock yako"],
        toastTitle: "Sakinisha programu ya RAVU Partner",
        toastPhone: "Fungua lango lako kutoka skrini ya mwanzo",
        toastComputer: "Fungua lango lako kutoka Dock au taskbar",
        installShort: "Sakinisha",
    },
};

const HEAD_TAGS = [
    ["link", { rel: "manifest", href: "/partner-app/manifest.webmanifest" }],
    ["link", { rel: "apple-touch-icon", href: "/partner-app/apple-touch-icon.png" }],
    ["meta", { name: "apple-mobile-web-app-capable", content: "yes" }],
    ["meta", { name: "mobile-web-app-capable", content: "yes" }],
    ["meta", { name: "apple-mobile-web-app-title", content: "RAVU Partner" }],
    ["meta", { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" }],
    // iPhone launch screens: navy with the icon, one per screen size.
    ...[
        [375, 667, 2, 750, 1334],
        [414, 896, 2, 828, 1792],
        [390, 844, 3, 1170, 2532],
        [393, 852, 3, 1179, 2556],
        [428, 926, 3, 1284, 2778],
        [430, 932, 3, 1290, 2796],
    ].map(([w, h, r, pw, ph]) => [
        "link",
        {
            rel: "apple-touch-startup-image",
            href: `/partner-app/splash-${pw}x${ph}.png`,
            media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
        },
    ]),
];

// The install prompt can come before the portal has drawn; keep it until it has.
let savedPrompt = null;
const listeners = new Set();
if (typeof window !== "undefined") {
    window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        savedPrompt = event;
        listeners.forEach((fn) => fn(event));
    });
    window.addEventListener("appinstalled", () => {
        savedPrompt = null;
        listeners.forEach((fn) => fn(null));
    });
}

const installed = () =>
    typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true);

const isAppleMobileSafari = () => {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent;
    const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    // Other browsers on iPhone can add to the home screen too, but only Safari reliably.
    return apple && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
};

// Safari 17 and later on a Mac can add a site to the Dock (File > Add to Dock), with no prompt.
const isMacSafari = () => {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent;
    if (!/Macintosh/.test(ua) || navigator.maxTouchPoints > 1) return false;
    if (!/Safari/.test(ua) || /Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/.test(ua)) return false;
    const version = Number((ua.match(/Version\/(\d+)/) || [])[1] || 0);
    return version >= 17;
};

const dismissed = () => {
    try {
        return Number(window.localStorage.getItem(DISMISS_KEY) || 0) > Date.now();
    } catch {
        return false;
    }
};

/** Makes the portal installable while it is open, and says what can be offered. */
export function usePartnerApp() {
    const [prompt, setPrompt] = useState(() => savedPrompt);
    const [hidden, setHidden] = useState(() => typeof window === "undefined" || installed() || dismissed());
    const [ios] = useState(isAppleMobileSafari);
    const [mac] = useState(isMacSafari);
    // Safari's install steps are open (the iPhone sheet, or the sidebar card on a Mac).
    const [steps, setSteps] = useState(false);

    useEffect(() => {
        const added = HEAD_TAGS.map(([tag, attrs]) => {
            const selector = `${tag}[${attrs.rel ? `rel="${attrs.rel}"` : `name="${attrs.name}"`}]${attrs.media ? `[media="${attrs.media}"]` : ""}`;
            if (document.head.querySelector(selector)) return null;
            const el = document.createElement(tag);
            Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
            el.dataset.partnerApp = "";
            document.head.appendChild(el);
            return el;
        });
        if ("serviceWorker" in navigator && window.isSecureContext) {
            navigator.serviceWorker.register("/partner-sw.js", { scope: SCOPE }).catch(() => {});
        }
        listeners.add(setPrompt);
        return () => {
            added.forEach((el) => el?.remove());
            listeners.delete(setPrompt);
        };
    }, []);

    const dismiss = () => {
        try {
            window.localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_DAYS * 864e5));
        } catch {
            /* private browsing: hide it for this visit */
        }
        setHidden(true);
        setSteps(false);
    };

    const install = async () => {
        const event = prompt || savedPrompt;
        if (!event) return;
        event.prompt();
        const { outcome } = await event.userChoice.catch(() => ({ outcome: "dismissed" }));
        savedPrompt = null;
        setPrompt(null);
        if (outcome === "accepted") setHidden(true);
    };

    const mode = hidden ? null : prompt ? "prompt" : ios ? "ios" : mac ? "mac" : null;
    return { mode, install, dismiss, steps, setSteps };
}

function AppIcon({ size = 44 }) {
    return (
        <img
            src="/partner-app/icon-192.png"
            alt=""
            width={size}
            height={size}
            className="shrink-0 rounded-xl border border-slate-200 bg-white"
            style={{ width: size, height: size }}
        />
    );
}

/**
 * The invitation: a toast a few seconds after the portal opens, once per sign-in.
 * Bottom right on computers, across the foot of the screen on phones.
 */
export function PartnerAppToast({ app }) {
    const t = TEXT[useLocale()];
    const [open, setOpen] = useState(false);
    useEffect(() => {
        if (!app.mode) return undefined;
        let shown = false;
        try {
            shown = window.sessionStorage.getItem(TOAST_SHOWN_KEY) === "1";
        } catch {
            /* no storage: show it */
        }
        if (shown) return undefined;
        const timer = setTimeout(() => {
            setOpen(true);
            try {
                window.sessionStorage.setItem(TOAST_SHOWN_KEY, "1");
            } catch {
                /* ignore */
            }
        }, 3000);
        return () => clearTimeout(timer);
    }, [app.mode]);
    if (!open || !app.mode || app.steps) return null;

    const phone = app.mode === "ios" || (typeof window !== "undefined" && window.matchMedia?.("(max-width: 1023.98px)").matches);
    const safari = app.mode === "ios" || app.mode === "mac";
    const act = () => {
        setOpen(false);
        if (safari) app.setSteps(true);
        else app.install();
    };
    const later = () => {
        setOpen(false);
        app.dismiss();
    };

    return (
        <div
            role="status"
            aria-live="polite"
            className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[60] rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_18px_50px_-12px_rgba(11,16,41,0.35)] motion-safe:animate-[partner-app-in_0.45s_cubic-bezier(0.22,1,0.36,1)_both] sm:left-auto sm:right-5 sm:bottom-5 sm:w-[360px]"
        >
            <style>{"@keyframes partner-app-in{from{transform:translateY(16px);opacity:0}}"}</style>
            <div className="flex items-start gap-3">
                <AppIcon />
                <div className="min-w-0 flex-1 pt-0.5">
                    <p className="text-[14.5px] leading-snug font-semibold text-slate-950">{t.toastTitle}</p>
                    <p className="mt-0.5 text-[13px] leading-snug text-slate-500">{phone ? t.toastPhone : t.toastComputer}</p>
                </div>
                <button
                    type="button"
                    onClick={later}
                    aria-label={t.close}
                    className="-mt-1 -mr-1 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-[#040D35]"
                >
                    <X size={18} />
                </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={later} className={secondaryButton}>
                    {t.notNow}
                </button>
                <button type="button" onClick={act} className={primaryButton}>
                    {safari ? t.howTo : t.installShort}
                </button>
            </div>
        </div>
    );
}

/** iPhone and iPad Safari: the Add to Home Screen steps, opened from the toast. */
export function PartnerAppSheet({ app }) {
    const t = TEXT[useLocale()];
    if (app.mode !== "ios" || !app.steps) return null;

    return (
        <div
            role="dialog"
            aria-labelledby="partner-app-title"
            className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[60] rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_-10px_40px_rgba(11,16,41,0.2)] motion-safe:animate-[partner-app-up_0.5s_ease-out_both] sm:left-auto sm:right-5 sm:bottom-5 sm:w-[380px]"
        >
            <style>{"@keyframes partner-app-up{from{transform:translateY(24px);opacity:0}}"}</style>
            <div className="flex items-center gap-3">
                <AppIcon />
                <p id="partner-app-title" className="min-w-0 flex-1 text-[15px] font-semibold text-slate-950">
                    {t.iosTitle}
                </p>
                <button
                    type="button"
                    onClick={app.dismiss}
                    aria-label={t.close}
                    className="-mr-1 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                    <X size={18} />
                </button>
            </div>
            <ol className="mt-3 grid gap-2">
                {t.steps.map((step, i) => {
                    const Icon = [Share, Plus, Check][i];
                    return (
                        <li key={step} className="flex items-center gap-2.5 rounded-xl bg-slate-100 px-2.5 py-2 text-[13px] text-slate-700">
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white text-[#1d4ed8]">
                                <Icon size={15} aria-hidden="true" />
                            </span>
                            {step}
                        </li>
                    );
                })}
            </ol>
            <button type="button" onClick={app.dismiss} className={`${secondaryButton} mt-3 w-full`}>
                {t.gotIt}
            </button>
        </div>
    );
}

/** The offer on computers: a card at the foot of the sidebar. */
export function PartnerAppSidebarCard({ app }) {
    const t = TEXT[useLocale()];
    const steps = app.steps;
    const setSteps = app.setSteps;
    if (app.mode !== "prompt" && app.mode !== "mac") return null;
    const mac = app.mode === "mac";
    return (
        <div className="mx-3 mb-3 hidden rounded-xl border border-white/10 bg-white/[0.06] p-3 lg:block">
            <div className="flex items-start gap-2.5">
                <AppIcon size={32} />
                <p className="flex min-w-0 flex-1 items-center gap-1 text-[12.5px] leading-snug font-semibold text-white">
                    {t.sidebarTitle}
                    <InfoTip label={t.sidebarTitle} tone="dark" size={13}>
                        {t.sidebarInfo}
                    </InfoTip>
                </p>
            </div>
            {mac && steps && (
                <ol className="mt-2.5 grid gap-1.5" aria-label={t.howTo}>
                    {t.macSteps.map((step, i) => (
                        <li key={step} className="flex gap-2 text-[12px] leading-snug text-slate-200">
                            <span className="grid h-4.5 w-4.5 shrink-0 place-items-center rounded-full bg-white/15 text-[10.5px] font-semibold text-white">
                                {i + 1}
                            </span>
                            {step}
                        </li>
                    ))}
                </ol>
            )}
            <div className="mt-2.5 flex gap-1.5">
                <button
                    type="button"
                    onClick={mac ? (steps ? app.dismiss : () => setSteps(true)) : app.install}
                    className="inline-flex min-h-[34px] flex-1 cursor-pointer items-center justify-center rounded-lg bg-white px-3 text-[12.5px] font-semibold text-[#040D35] hover:bg-slate-100"
                >
                    {mac ? (steps ? t.gotIt : t.howTo) : t.install}
                </button>
                <button
                    type="button"
                    onClick={app.dismiss}
                    className="inline-flex min-h-[34px] cursor-pointer items-center justify-center rounded-lg px-2.5 text-[12.5px] font-medium text-slate-300 hover:bg-white/10 hover:text-white"
                >
                    {t.notNow}
                </button>
            </div>
        </div>
    );
}
