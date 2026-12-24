import { Link } from "@inertiajs/react";
import {
    Check,
    Minus,
    Plus,
    Smartphone,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { Headline, keyFor, resolveMedia, useSiteContent } from "../content";
import { iconFor } from "../content/icons";
import { useUiText } from "../content/uiText";

/* ==========================================================================
   RAVU SHARED PAGE SECTIONS (Aligned with Home.jsx design language)
   ========================================================================== */

/**
 * The iPhone app comes later: flip this to true to bring the App Store badge
 * back (the footer reads it too).
 */
export const SHOW_APP_STORE = false;

/** A store link is live once it is a real URL, not a "#app-store" placeholder. */
function isLive(url) {
    return Boolean(url) && !url.startsWith("#");
}

function AppleLogo() {
    return (
        <svg viewBox="0 0 384 512" className="h-[22px] w-[22px] shrink-0 fill-current" aria-hidden="true">
            <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 62.3 26 139.7c15.6 44.5 44 95.3 84.7 95.7 32 .3 42.4-21.7 82.2-21.7 39.4 0 50.8 21.7 84 21.7 41.5-.4 68.9-46.7 84.2-91.2 17.6-51.1 24.8-100.8 25.1-103.3-1.2-.6-70.3-26.9-71.5-45.7zm-61.9-158.4c17.5-21.6 29.5-51.5 26.2-81.9-25.3 1.1-56.5 17.2-74.6 38.6-16 18.8-30.2 49-26.4 78.4 28.3 2.2 57.3-13.5 74.8-35.1z" />
        </svg>
    );
}

/** Google Play mark: four wedges meeting at one point, in the store's colours. */
function GooglePlayLogo() {
    return (
        <svg viewBox="0 0 28 30" className="h-[22px] w-[21px] shrink-0" aria-hidden="true">
            <path fill="#00A0FF" d="M2.4 1.1 16 15 2.4 28.9c-.5-.3-.8-.9-.8-1.6V2.7c0-.7.3-1.3.8-1.6Z" />
            <path fill="#00D27A" d="M2.4 1.1c.5-.3 1.2-.3 1.8 0L20.6 10.4 16 15Z" />
            <path fill="#FF3A44" d="M2.4 28.9 16 15l4.6 4.6L4.2 28.9c-.6.3-1.3.3-1.8 0Z" />
            <path fill="#FFC400" d="m20.6 10.4 4.9 2.8c1.4.8 1.4 2.8 0 3.6l-4.9 2.8L16 15Z" />
        </svg>
    );
}

/**
 * Store badge in the stores' own badge layout (black, thin grey border, mark
 * on the left, two lines of text). A link once the app is published; until
 * then the same badge without a link.
 */
function StoreBadge({ url, logo, smallLine, storeName }) {
    const live = isLive(url);
    const body = (
        <>
            {logo}
            <span className="flex flex-col text-left leading-none">
                <span className="text-[11px] font-medium tracking-[0.01em] text-white/85">
                    {smallLine}
                </span>
                <span className="mt-[3px] text-[17px] font-semibold tracking-[-0.01em] text-white">
                    {storeName}
                </span>
            </span>
        </>
    );
    const base =
        "inline-flex h-[46px] min-w-[150px] items-center gap-2.5 rounded-[10px] border border-[#A6A6A6] bg-black px-3.5 text-white";
    if (!live) {
        return (
            <span className={base} aria-label={`${smallLine} ${storeName}`}>
                {body}
            </span>
        );
    }
    return (
        <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${smallLine} ${storeName}`}
            className={`${base} transition-colors hover:bg-[#1a1a1a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35]`}
        >
            {body}
        </a>
    );
}

/**
 * Store badges (Google Play; App Store when SHOW_APP_STORE). Store URLs come
 * from the CMS (global.appLinks).
 */
export function StoreButtons({ className = "" }) {
    const t = useUiText();
    const { appLinks } = useSiteContent("global");
    return (
        <div className={`flex flex-wrap items-center gap-3 ${className}`}>
            {SHOW_APP_STORE && (
                <StoreBadge
                    url={appLinks.appStoreUrl}
                    logo={<AppleLogo />}
                    smallLine={t.downloadOn}
                    storeName="App Store"
                />
            )}
            <StoreBadge
                url={appLinks.googlePlayUrl}
                logo={<GooglePlayLogo />}
                smallLine={t.getItOn.toUpperCase()}
                storeName="Google Play"
            />
        </div>
    );
}

/**
 * Page hero in the home page's arrangement: a centred label, headline, lede and
 * actions, then the page's own photograph (or video) full width beneath it.
 * `stores` shows the App Store / Google Play badges instead of the buttons;
 * `note` is a short line under the actions.
 */
export function Hero({
    eyebrow,
    title,
    highlight,
    text,
    primary,
    secondary,
    media,
    mediaAlt = "",
    video,
    poster,
    stores = false,
    note,
    oneLine = false,
    belowButtons = null,
    visual = null,
}) {
    // oneLine: keep the heading on a single line from tablets up (smaller type
    // there); phones still wrap.
    const headingSize = oneLine
        ? "max-w-4xl sm:max-w-none sm:whitespace-nowrap sm:text-[2.15rem] md:text-[2.5rem] lg:text-[3.5rem] xl:text-[3.875rem]"
        : "max-w-4xl sm:text-6xl lg:text-[3.875rem]";
    return (
        <section className="relative overflow-hidden bg-white pt-14 pb-10 sm:pt-20 sm:pb-14 lg:pt-24 lg:pb-16">
            <div className="mx-auto max-w-7xl px-5 text-center sm:px-8">
                {eyebrow && (
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                        {eyebrow}
                    </p>
                )}
                <h1 className={`mx-auto mt-5 text-[2.25rem] font-semibold leading-[1.04] tracking-[-0.035em] text-slate-950 text-balance ${headingSize}`}>
                    <Headline title={title} highlight={highlight} />
                </h1>
                {text && (
                    <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-slate-600 text-pretty sm:text-xl">
                        {text}
                    </p>
                )}

                {stores ? (
                    <div className="mt-10 flex justify-center">
                        <StoreButtons />
                    </div>
                ) : (
                    (primary?.label || secondary?.label) && (
                        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-7 gap-y-4">
                            {primary?.label && (
                                <Link
                                    href={primary.href}
                                    prefetch
                                    className="inline-flex items-center gap-2 rounded-full bg-[#040D35] px-7 py-3.5 text-base font-semibold text-white transition-colors hover:bg-[#1A2563] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#040D35]"
                                >
                                    {primary.label}
                                </Link>
                            )}
                            {secondary?.label && (
                                <Link
                                    href={secondary.href}
                                    prefetch
                                    className="rounded-sm text-base font-semibold text-slate-800 underline decoration-slate-300 underline-offset-[6px] transition-colors hover:text-[#040D35] hover:decoration-[#040D35] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#040D35]"
                                >
                                    {secondary.label}
                                </Link>
                            )}
                        </div>
                    )
                )}

                {note && (
                    <p className="mx-auto mt-6 max-w-xs text-balance text-xs font-medium text-slate-600 sm:max-w-none">
                        {note}
                    </p>
                )}
                {belowButtons && <div className="mt-10 text-left sm:mt-12">{belowButtons}</div>}
            </div>

            {visual && <div className="relative mt-8 w-full sm:mt-10">{visual}</div>}

            {!visual && (media || video) && (
                <div className="relative mt-12 w-full sm:mt-16">
                    {video ? (
                        <video
                            src={video}
                            poster={poster}
                            autoPlay
                            muted
                            loop
                            playsInline
                            aria-label={mediaAlt || undefined}
                            className="h-[clamp(260px,56vh,620px)] w-full select-none object-cover motion-reduce:hidden"
                        />
                    ) : null}
                    {video && poster ? (
                        <img
                            src={poster}
                            alt={mediaAlt}
                            className="hidden h-[clamp(260px,56vh,620px)] w-full object-cover motion-reduce:block"
                        />
                    ) : null}
                    {!video && (
                        <img
                            src={media}
                            alt={mediaAlt}
                            fetchPriority="high"
                            decoding="async"
                            className="h-[clamp(260px,56vh,620px)] w-full select-none object-cover"
                        />
                    )}
                </div>
            )}
        </section>
    );
}

/**
 * 3-Item Horizontal Feature Strip matching the Home.jsx 3-column divided bar.
 */
export function FeatureStrip({ items = [] }) {
    return (
        <section className="border-t border-b border-slate-100 bg-white py-10 sm:py-14">
            <div className="mx-auto max-w-6xl px-5 sm:px-8">
                <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-3 sm:divide-y-0 sm:divide-x sm:divide-slate-200/80">
                    {items.map((item, index) => {
                        const Icon =
                            typeof item.icon === "string"
                                ? iconFor(item.icon)
                                : item.icon;
                        return (
                            <div
                                key={keyFor(item, index)}
                                className="flex items-center gap-4 py-4 first:pt-0 last:pb-0 sm:px-6 sm:py-0 sm:first:pl-0 sm:last:pr-0"
                            >
                                {Icon && (
                                    <div className="flex h-6 w-6 shrink-0 items-center justify-center text-[#040D35]">
                                        <Icon size={20} />
                                    </div>
                                )}
                                <div>
                                    <p className="text-sm font-semibold text-slate-900">
                                        {item.title}
                                    </p>
                                    <p className="mt-0.5 max-w-[230px] text-xs leading-relaxed text-slate-500">
                                        {item.text}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

export function EcosystemSection() {
    const { ecosystem } = useSiteContent("global");
    return (
        <section className="border-t border-slate-100 bg-[#F6F8FB] py-20 sm:py-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                <div className="max-w-2xl">
                    {ecosystem.eyebrow && (
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                            {ecosystem.eyebrow}
                        </p>
                    )}
                    <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl lg:text-[2.375rem] lg:leading-[1.06]">
                        <Headline title={ecosystem.title} highlight={ecosystem.highlight} />
                    </h2>
                    {ecosystem.text && (
                        <p className="mt-4 text-base leading-relaxed text-slate-600 text-pretty lg:text-lg">
                            {ecosystem.text}
                        </p>
                    )}
                </div>

                <ul className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-slate-200/80 bg-slate-200/80 sm:grid-cols-2 lg:grid-cols-3">
                    {ecosystem.items.map((node, index) => (
                        <li key={keyFor(node, index)} className="bg-white p-7 sm:p-8">
                            <h3 className="text-lg font-semibold text-slate-950">{node.title}</h3>
                            <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
                                {node.text}
                            </p>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}

const MEMBER_NETWORK_POSITIONS = [
    { left: "50%", top: "16%" },
    { left: "82%", top: "40%" },
    { left: "70%", top: "78%" },
    { left: "30%", top: "78%" },
    { left: "18%", top: "40%" },
];

const MEMBER_NETWORK_POINTS = [
    { x: 240, y: 77 },
    { x: 394, y: 193 },
    { x: 335, y: 374 },
    { x: 145, y: 374 },
    { x: 86, y: 193 },
];

const MEMBER_NETWORK_STEP_MS = 4000;

export function MemberNetworkSection({ network }) {
    const t = useUiText();
    const [activeItemId, setActiveItemId] = useState(network.items[0]?.id);
    // Moves on by itself while the circle is on screen; stops for good once someone picks a word,
    // pauses while the pointer or keyboard focus is on it, and never runs with reduced motion.
    const [autoPlay, setAutoPlay] = useState(true);
    const [paused, setPaused] = useState(false);
    const circleRef = useRef(null);
    const inView = useInView(circleRef, { amount: 0.4 });
    const enterOnce = useInView(circleRef, { amount: 0.3, once: true });
    const reduceMotion = useReducedMotion();
    const running = autoPlay && !paused && inView && !reduceMotion;

    useEffect(() => {
        if (!running) return undefined;
        const timer = setTimeout(() => {
            const index = network.items.findIndex((item) => item.id === activeItemId);
            setActiveItemId(network.items[(index + 1) % network.items.length]?.id);
        }, MEMBER_NETWORK_STEP_MS);
        return () => clearTimeout(timer);
    }, [running, activeItemId, network.items]);

    const activeItem =
        network.items.find((item) => item.id === activeItemId) ?? network.items[0];
    const ActiveIcon = iconFor(activeItem.icon);
    const activeIndex = network.items.findIndex((item) => item.id === activeItem.id);

    return (
        <section className="overflow-x-clip border-t border-slate-100 bg-[#F6F8FB] py-16 sm:py-24">
            <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:px-10">
                <div>
                    <h2 className="max-w-xl text-3xl font-semibold leading-[1.06] tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl lg:text-[2.375rem]">
                        {network.title}
                    </h2>
                    <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
                        {network.description}
                    </p>

                    <div
                        aria-live="polite"
                        className="relative mt-8 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8"
                    >
                        <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                            key={activeItem.id}
                            initial={reduceMotion ? false : { opacity: 0, transform: "translateY(8px)" }}
                            animate={{ opacity: 1, transform: "translateY(0px)" }}
                            exit={reduceMotion ? undefined : { opacity: 0, transform: "translateY(-6px)" }}
                            transition={{ duration: 0.25, ease: "easeOut" }}
                        >
                        <div className="flex items-center gap-3">
                            <ActiveIcon
                                aria-hidden="true"
                                className="h-6 w-6 shrink-0 text-[#1864E8]"
                            />
                            <h3 className="text-2xl font-semibold tracking-[-0.025em] text-slate-950">
                                {activeItem.title}
                            </h3>
                        </div>
                        <p className="mt-4 text-base leading-relaxed text-slate-600">
                            {activeItem.description}
                        </p>
                        <p className="mt-4 text-sm leading-relaxed text-slate-600">
                            <strong className="font-semibold text-slate-900">
                                {t.whoHelps}
                            </strong>{" "}
                            {activeItem.helpers}
                        </p>
                        </motion.div>
                        </AnimatePresence>
                        {running && (
                            <span
                                key={activeItem.id}
                                aria-hidden="true"
                                className="ravu-network-progress absolute bottom-0 left-0 h-[3px] w-full origin-left bg-[#1864E8]"
                                style={{ animationDuration: `${MEMBER_NETWORK_STEP_MS}ms` }}
                            />
                        )}
                    </div>
                    <p className="mt-5 max-w-xl text-sm leading-relaxed text-slate-600">
                        {network.note}
                    </p>
                </div>

                <div
                    ref={circleRef}
                    role="group"
                    aria-label={t.exploreWays}
                    onPointerEnter={() => setPaused(true)}
                    onPointerLeave={() => setPaused(false)}
                    onFocus={() => setPaused(true)}
                    onBlur={() => setPaused(false)}
                    className="relative mx-auto aspect-square w-full max-w-[500px]"
                >
                    <svg
                        aria-hidden="true"
                        className="absolute inset-0 h-full w-full"
                        viewBox="0 0 480 480"
                        fill="none"
                    >
                        <circle
                            cx="240"
                            cy="240"
                            r="168"
                            stroke="#CBD5E1"
                            strokeWidth="2"
                        />

                        {MEMBER_NETWORK_POINTS.map((point, index) => (
                            <line
                                key={network.items[index].id}
                                x1="240"
                                y1="240"
                                x2={point.x}
                                y2={point.y}
                                stroke={index === activeIndex ? "#1864E8" : "#CBD5E1"}
                                strokeWidth={index === activeIndex ? "3" : "2"}
                                className="transition-[stroke] duration-300 motion-reduce:transition-none"
                            />
                        ))}
                    </svg>
                    {/* Slow dotted orbit, on its own layer so turning it costs no repaint */}
                    {!reduceMotion && (
                        <svg aria-hidden="true" className="ravu-network-orbit pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 480 480" fill="none">
                            <circle cx="240" cy="240" r="168" stroke="#1864E8" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="2 22" strokeLinecap="round" />
                        </svg>
                    )}
                    {/* A dot running from Members to the chosen word (moved with transforms only) */}
                    {!reduceMotion && MEMBER_NETWORK_POINTS[activeIndex] && (() => {
                        const point = MEMBER_NETWORK_POINTS[activeIndex];
                        const dx = point.x - 240;
                        const dy = point.y - 240;
                        return (
                            <div
                                key={activeItem.id}
                                aria-hidden="true"
                                className="pointer-events-none absolute left-1/2 top-1/2 h-0"
                                style={{
                                    width: `${(Math.hypot(dx, dy) / 480) * 100}%`,
                                    transform: `rotate(${Math.atan2(dy, dx)}rad)`,
                                    transformOrigin: "0 0",
                                }}
                            >
                                <span className="ravu-network-runner absolute inset-0">
                                    <span className="absolute right-0 top-0 size-2.5 -translate-y-1/2 translate-x-1/2 rounded-full bg-[#1864E8]" />
                                </span>
                            </div>
                        );
                    })()}

                    <div className="ravu-network-center absolute left-1/2 top-1/2 z-10 flex aspect-square w-[39%] max-w-[190px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-[#050B17] px-3 text-center text-white">
                        <span className="text-xl font-semibold tracking-tight sm:text-2xl">
                            {network.centerTitle}
                        </span>
                        {network.centerText && (
                            <span className="mt-1 max-w-[9rem] text-xs leading-snug text-slate-200 sm:text-sm">
                                {network.centerText}
                            </span>
                        )}
                    </div>

                    <div className="absolute inset-0">
                        {network.items.map((item, index) => {
                            const Icon = iconFor(item.icon);
                            const isActive = item.id === activeItem.id;

                            return (
                                <motion.div
                                    key={item.id}
                                    style={MEMBER_NETWORK_POSITIONS[index]}
                                    className="absolute z-20 aspect-square w-[21%] min-w-[68px] max-w-[104px] -translate-x-1/2 -translate-y-1/2"
                                    initial={reduceMotion ? false : { opacity: 0, transform: "scale(0.6)" }}
                                    animate={enterOnce || reduceMotion ? { opacity: 1, transform: "scale(1)" } : { opacity: 0, transform: "scale(0.6)" }}
                                    transition={{ duration: 0.45, delay: 0.15 + index * 0.09, ease: [0.22, 1, 0.36, 1] }}
                                >
                                {isActive && !reduceMotion && (
                                    <span aria-hidden="true" className="ravu-network-ping absolute inset-0 rounded-full border-2 border-[#1864E8]" />
                                )}
                                <button
                                    type="button"
                                    aria-pressed={isActive}
                                    onClick={() => {
                                        setAutoPlay(false);
                                        setActiveItemId(item.id);
                                    }}
                                    className={`relative flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-full border text-center transition-[color,background-color,border-color,transform] duration-300 motion-reduce:transition-none ${isActive ? "scale-[1.06]" : ""} ${
                                        isActive
                                            ? "border-[#1864E8] bg-[#1864E8] text-white"
                                            : "border-slate-300 bg-white text-slate-900 hover:border-[#1864E8] hover:text-[#1864E8]"
                                    } focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1864E8]`}
                                >
                                    <Icon aria-hidden="true" className="h-5 w-5 sm:h-6 sm:w-6" />
                                    <span className="text-sm font-semibold sm:text-base">
                                        {item.title}
                                    </span>
                                </button>
                                </motion.div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </section>
    );
}

/**
 * Closing split section, as on the home page: phone screens on the larger side,
 * the app's pitch and store badges beside them. Content: global.appPromo.
 */
export function AppPromo() {
    const { appPromo } = useSiteContent("global");
    return (
        <section id="app" className="overflow-hidden border-t border-slate-100 bg-white py-16 sm:py-24 lg:py-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
                    <div className="lg:col-span-7">
                        <img
                            src={resolveMedia(appPromo.image)}
                            alt={appPromo.imageAlt}
                            loading="lazy"
                            decoding="async"
                            className="mx-auto h-auto w-full max-w-2xl select-none drop-shadow-[0_30px_40px_rgba(15,23,42,0.18)] lg:-ml-[6%] lg:w-[112%] lg:max-w-none"
                        />
                    </div>
                    <div className="lg:col-span-5">
                        {appPromo.eyebrow && (
                            <p className="text-sm font-medium text-[#040D35]">{appPromo.eyebrow}</p>
                        )}
                        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl lg:text-5xl lg:leading-[1.04]">
                            <Headline title={appPromo.title} highlight={appPromo.highlight} />
                        </h2>
                        <p className="mt-5 max-w-md text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">
                            {appPromo.text}
                        </p>
                        <div className="mt-8">
                            <StoreButtons />
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}

/** Accessible FAQ accordion styled in the clean slate + #040D35 palette. */
export function FAQAccordion({ items, className = "" }) {
    const [open, setOpen] = useState(0);

    return (
        <div
            className={`divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs ${className}`}
        >
            {items.map((item, index) => {
                const isOpen = open === index;
                return (
                    <div key={keyFor(item, index)}>
                        <h3>
                            <button
                                type="button"
                                onClick={() => setOpen(isOpen ? -1 : index)}
                                aria-expanded={isOpen}
                                aria-controls={`faq-panel-${index}`}
                                id={`faq-trigger-${index}`}
                                className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left text-[15px] font-semibold text-slate-950 transition-colors hover:bg-slate-50/80 sm:px-6"
                            >
                                <span>{item.question}</span>
                                <span
                                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors ${
                                        isOpen
                                            ? "bg-[#040D35] text-white"
                                            : "bg-[#EBF3FE] text-[#040D35]"
                                    }`}
                                    aria-hidden="true"
                                >
                                    {isOpen ? (
                                        <Minus size={15} />
                                    ) : (
                                        <Plus size={15} />
                                    )}
                                </span>
                            </button>
                        </h3>
                        <div
                            id={`faq-panel-${index}`}
                            role="region"
                            aria-labelledby={`faq-trigger-${index}`}
                            hidden={!isOpen}
                            className="px-5 pb-5 sm:px-6"
                        >
                            <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
                                {item.answer}
                            </p>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

/** Small inline link used to close out sections. */
export function InlineLink({ href, children }) {
    return (
        <Link
            href={href}
            prefetch
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#040D35] transition-colors hover:text-[#1A2563] hover:underline"
        >
            {children}
        </Link>
    );
}

/** "How it works": numbered steps in three or four columns, with an optional eyebrow above the heading. */
export function StepsSection({ eyebrow, title, items = [] }) {
    const t = useUiText();
    return (
        <section className="border-t border-slate-100 bg-white py-16 sm:py-20">
            <div className="mx-auto max-w-6xl px-5 sm:px-8">
                {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">{eyebrow}</p>}
                <h2 className={`${eyebrow ? "mt-3 " : ""}text-3xl font-semibold tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl`}>{title || t.fourSteps}</h2>
                <ol className={`mt-10 grid gap-8 sm:gap-10 ${items.length === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3"}`}>
                    {items.map((item, index) => (
                        <li key={keyFor(item, index)}>
                            <span className="text-sm font-semibold tabular-nums text-[#1864E8]">{index + 1}</span>
                            <h3 className="mt-3 text-lg font-semibold text-slate-950">{item.title}</h3>
                            <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.text}</p>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}

/** "Who is RAVU for?": one card for members and one for businesses, each with a link. */
/** One endless, slowly moving row of icon + label chips. Pauses on hover; stands still with reduced motion. */
export function MarqueeRow({ label, items = [], reverse = false, onWhite = false }) {
    const fadeFrom = onWhite ? "from-white" : "from-[#F6F8FB]";
    if (!items.length) return null;
    const chips = (hidden) =>
        items.map((item, index) => {
            const Icon = iconFor(item.icon);
            return (
                <li
                    key={`${hidden ? "b" : "a"}-${keyFor(item, index)}`}
                    aria-hidden={hidden || undefined}
                    className="flex shrink-0 items-center gap-2.5 rounded-full border border-slate-200/80 bg-white px-4 py-2.5 text-sm font-medium text-slate-800"
                >
                    <Icon size={18} className="shrink-0 text-[#040D35]" aria-hidden="true" />
                    {item.label}
                </li>
            );
        });
    return (
        <div>
            {label && <p className="text-sm font-semibold text-slate-950">{label}</p>}
            <div className={`ravu-marquee relative overflow-hidden${label ? " mt-3" : ""}`}>
                {/* Edge fades drawn on top (cheaper to scroll than a CSS mask over moving content) */}
                <span aria-hidden="true" className={`ravu-marquee-fade pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r ${fadeFrom} to-transparent sm:w-16`} />
                <span aria-hidden="true" className={`ravu-marquee-fade pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l ${fadeFrom} to-transparent sm:w-16`} />
                <ul
                    aria-label={label}
                    className={`ravu-marquee-track flex w-max gap-3 ${reverse ? "ravu-marquee-reverse" : ""}`}
                >
                    {chips(false)}
                    {chips(true)}
                </ul>
            </div>
        </div>
    );
}

export function AudienceSection({ eyebrow, title, highlight, rows = [], cards = [] }) {
    return (
        <section className="bg-[#F6F8FB] py-16 sm:py-24">
            <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                <div className="max-w-2xl">
                    {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">{eyebrow}</p>}
                    <h2 className={`${eyebrow ? "mt-3 " : ""}text-3xl font-semibold tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl lg:leading-[1.06]`}>
                        <Headline title={title} highlight={highlight} />
                    </h2>
                </div>
                {rows.length > 0 && (
                    <div className="mt-8 space-y-6">
                        {rows.map((row, index) => (
                            <MarqueeRow key={keyFor(row, index)} label={row.label} items={row.items} reverse={index % 2 === 1} />
                        ))}
                    </div>
                )}
                <div className="mt-10 grid gap-5 lg:grid-cols-2">
                    {cards.map((card, index) => {
                        const Icon = iconFor(card.icon);
                        return (
                            <div key={keyFor(card, index)} className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-7">
                                <div className="flex h-6 w-6 shrink-0 items-center justify-center text-[#040D35]">
                                    <Icon size={20} />
                                </div>
                                <h3 className="mt-4 text-lg font-semibold text-slate-950">{card.title}</h3>
                                <p className="mt-2 text-sm leading-relaxed text-slate-600">{card.text}</p>
                                <Link
                                    href={card.ctaHref}
                                    prefetch
                                    className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#00289A] underline decoration-transparent underline-offset-4 transition-colors hover:text-[#1864E8] hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1864E8] motion-reduce:transition-none"
                                >
                                    {card.ctaLabel}
                                </Link>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

/* ------------------------------------------------------------------ PARTNER SYMBOLS (WATCH STYLE)
 * What partners do, as round symbols in a loose cluster, like app icons on a
 * watch: the ones near the middle are full size and shrink and fade toward
 * the edges. Drag to look around, tap a symbol to bring it to the middle;
 * the one in the middle is selected and its name shows below. Left alone,
 * the cluster drifts slowly and the selection follows. Only transform and
 * opacity change; the loop stops off-screen; with reduced motion nothing
 * drifts or bobs.
 */
function seeded(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
}

// Hex spiral, centre first, then each tile nudged off the grid by a fixed
// amount (the same on every visit) and pushed apart so none overlap.
function scatteredCells(count) {
    const hex = [[0, 0]];
    const dirs = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
    for (let ring = 1; hex.length < count; ring += 1) {
        let q = 0;
        let r = -ring;
        for (let side = 0; side < 6; side += 1) {
            for (let step = 0; step < ring; step += 1) {
                if (hex.length < count) hex.push([q, r]);
                q += dirs[side][0];
                r += dirs[side][1];
            }
        }
    }
    const pts = hex.map(([q, r], i) => {
        const jx = i === 0 ? 0 : (seeded(i) - 0.5) * 0.46;
        const jy = i === 0 ? 0 : (seeded(i + 97) - 0.5) * 0.46;
        return [q + r / 2 + jx, (r * Math.sqrt(3)) / 2 + jy];
    });
    for (let pass = 0; pass < 8; pass += 1) {
        for (let a = 0; a < pts.length; a += 1) {
            for (let b = a + 1; b < pts.length; b += 1) {
                const dx = pts[b][0] - pts[a][0];
                const dy = pts[b][1] - pts[a][1];
                const d = Math.hypot(dx, dy) || 0.001;
                if (d < 0.92) {
                    const push = (0.92 - d) / 2;
                    pts[a][0] -= (dx / d) * push;
                    pts[a][1] -= (dy / d) * push;
                    pts[b][0] += (dx / d) * push;
                    pts[b][1] += (dy / d) * push;
                }
            }
        }
    }
    return pts.map(([x, y], i) => ({
        x,
        y,
        size: 0.92 + seeded(i + 211) * 0.16,
        bobPhase: seeded(i + 389) * Math.PI * 2,
        bobPeriod: 2600 + seeded(i + 503) * 1800,
    }));
}

export function PartnerHoneycomb({ items = [] }) {
    const fieldRef = useRef(null);
    const tileRefs = useRef([]);
    const [selected, setSelected] = useState(0);
    const selectedRef = useRef(0);
    const cellsRef = useRef([]);
    const control = useRef({});
    if (cellsRef.current.length !== items.length) cellsRef.current = scatteredCells(items.length);

    useEffect(() => {
        const field = fieldRef.current;
        const cells = cellsRef.current;
        if (!field || !cells.length) return undefined;
        const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        let gap = 116;
        let px = 0;
        let py = 0;
        let tx = 0;
        let ty = 0;
        let idle = true;
        let visible = true;
        let frame = 0;
        let resume = 0;
        let last = 0;
        let w = field.clientWidth;
        let h = field.clientHeight;
        let base = 88;
        let R = 1;
        const shown = cells.map(() => ({ z: "", tab: null }));
        const measure = () => {
            w = field.clientWidth;
            h = field.clientHeight;
            const small = w < 560;
            gap = small ? 85 : 116;
            base = small ? 66 : 88;
            R = Math.min(w, h) * 0.5;
        };
        measure();
        let drag = null;
        let moved = false;
        const t0 = performance.now();

        const select = (index, centre) => {
            if (index !== selectedRef.current) {
                selectedRef.current = index;
                setSelected(index);
            }
            if (centre) {
                tx = -cells[index].x * gap;
                ty = -cells[index].y * gap;
            }
        };
        const distanceTo = (i) => Math.hypot(cells[i].x * gap + tx, cells[i].y * gap + ty);
        const nearest = () => {
            let best = 0;
            let bestD = Infinity;
            cells.forEach((c, i) => {
                const d = Math.hypot(c.x * gap + tx, c.y * gap + ty);
                if (d < bestD) {
                    bestD = d;
                    best = i;
                }
            });
            return best;
        };
        const pause = () => {
            idle = false;
            clearTimeout(resume);
            resume = setTimeout(() => {
                idle = true;
            }, 6000);
        };

        const draw = (now) => {
            // Frame-rate independent easing: the same feel at 60 Hz, 120 Hz or a slow phone.
            const dt = last ? Math.min(64, now - last) : 16;
            last = now;
            if (idle && !still && !drag) {
                const a = (now - t0) / 9000;
                const drift = 1 - Math.exp(-dt / 1600);
                tx += (Math.cos(a) * gap * 0.9 - tx) * drift;
                ty += (Math.sin(a * 1.3) * gap * 0.6 - ty) * drift;
                // Hand over to a new tile only once it is clearly nearer the middle, so the
                // selection never flickers between two tiles.
                const best = nearest();
                if (best !== selectedRef.current && distanceTo(best) < distanceTo(selectedRef.current) - gap * 0.18) {
                    select(best, false);
                }
            }
            const ease = still ? 1 : 1 - Math.exp(-dt / (drag ? 40 : 170));
            px += (tx - px) * ease;
            py += (ty - py) * ease;
            cells.forEach((c, i) => {
                const el = tileRefs.current[i];
                if (!el) return;
                let x = c.x * gap + px;
                let y = c.y * gap + py;
                const d = Math.hypot(x, y);
                const k = Math.min(d / R, 1.4);
                const scale = Math.max(0.25, 1.08 - k * k * 0.62) * c.size;
                const pull = 1 - k * 0.16;
                x *= pull;
                y *= pull;
                if (!still) {
                    const t = (now / c.bobPeriod) * Math.PI * 2 + c.bobPhase;
                    x += Math.cos(t * 0.7) * 2.5;
                    y += Math.sin(t) * 4;
                }
                el.style.transform = `translate(${(w / 2 + x - base / 2).toFixed(1)}px, ${(h / 2 + y - base / 2).toFixed(1)}px) scale(${scale.toFixed(3)})`;
                el.style.opacity = Math.max(0, 1.25 - k * 0.9).toFixed(2);
                const z = String(100 - Math.round(d / 40));
                if (shown[i].z !== z) {
                    shown[i].z = z;
                    el.style.zIndex = z;
                }
                const tab = k < 1 ? 0 : -1;
                if (shown[i].tab !== tab) {
                    shown[i].tab = tab;
                    el.tabIndex = tab;
                }
            });
        };
        const loop = (now) => {
            draw(now);
            if (visible && !still && !document.hidden) frame = requestAnimationFrame(loop);
        };
        const kick = () => {
            cancelAnimationFrame(frame);
            last = 0;
            if (!visible || document.hidden) return;
            if (still) draw(performance.now());
            else frame = requestAnimationFrame(loop);
        };

        const observer = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            if (visible) kick();
            else cancelAnimationFrame(frame);
        });
        observer.observe(field);

        const down = (event) => {
            drag = { x: event.clientX, y: event.clientY, tx, ty };
            moved = false;
            field.classList.add("is-dragging");
            pause();
        };
        const move = (event) => {
            if (!drag) return;
            const dx = event.clientX - drag.x;
            const dy = event.clientY - drag.y;
            if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
            const limit = gap * 2.6;
            tx = Math.max(-limit, Math.min(limit, drag.tx + dx));
            ty = Math.max(-limit, Math.min(limit, drag.ty + dy));
            if (still) kick();
        };
        const up = () => {
            if (!drag) return;
            drag = null;
            field.classList.remove("is-dragging");
            if (moved) select(nearest(), true);
            pause();
            if (still) kick();
        };
        const resizer = new ResizeObserver(() => {
            measure();
            kick();
        });
        resizer.observe(field);
        const onVisibility = () => {
            if (document.hidden) cancelAnimationFrame(frame);
            else kick();
        };
        document.addEventListener("visibilitychange", onVisibility);
        field.addEventListener("pointerdown", down);
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", up);

        control.current = {
            choose: (index) => {
                if (moved) {
                    moved = false;
                    return;
                }
                select(index, true);
                pause();
                if (still) kick();
            },
        };
        // Lay the tiles out once straight away, so they are in place even before the loop runs.
        draw(performance.now());
        kick();

        return () => {
            cancelAnimationFrame(frame);
            clearTimeout(resume);
            observer.disconnect();
            field.removeEventListener("pointerdown", down);
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
            window.removeEventListener("pointercancel", up);
            resizer.disconnect();
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, [items.length]);

    if (!items.length) return null;
    return (
        <div className="mx-auto max-w-5xl">
            <div ref={fieldRef} className="ravu-watch" role="listbox" aria-label={items.map((item) => item.label).join(", ")}>
                {items.map((item, index) => {
                    const Icon = iconFor(item.icon);
                    const active = index === selected;
                    return (
                        <button
                            key={keyFor(item, index)}
                            type="button"
                            role="option"
                            ref={(el) => {
                                tileRefs.current[index] = el;
                            }}
                            aria-selected={active}
                            aria-label={item.label}
                            onClick={() => control.current.choose?.(index)}
                            className={`ravu-watch-tile${active ? " is-active" : ""}`}
                        >
                            <Icon strokeWidth={1.6} aria-hidden="true" />
                        </button>
                    );
                })}
            </div>
            <div className="relative z-10 mt-6 flex justify-center sm:mt-6">
                <p aria-live="polite" className="inline-flex items-center gap-2 rounded-full bg-[#0b1029] px-5 py-2.5 text-[15px] font-medium text-white shadow-[0_14px_30px_-14px_#0b1029aa]">
                    <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#60a5fa]" />
                    {items[selected]?.label}
                </p>
            </div>
        </div>
    );
}
