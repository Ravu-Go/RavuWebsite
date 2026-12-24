import { Link } from "@inertiajs/react";
import {
    BatteryCharging,
    Check,
    Cog,
    Fuel,
    GraduationCap,
    HeartPulse,
    Landmark,
    LifeBuoy,
    Minus,
    Plus,
    Scale,
    ShieldCheck,
    Smartphone,
    Wrench,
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

            {visual && <div className="relative mt-10 w-full px-8 sm:mt-14 sm:px-12">{visual}</div>}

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

/* ------------------------------------------------------------------ FLOATING SYMBOLS
 * What partners do, as symbols floating in soft light: white rounded tiles
 * with blue line icons at three depths (near: big and sharp; far: small,
 * faded, a little blurred), each drifting on its own slow path. Transform
 * only; pauses off-screen with the other loops; still with reduced motion.
 * Purely decorative, so hidden from screen readers.
 */
const FLOATING_SYMBOLS = [
    { icon: Wrench, x: 14, y: 16, size: 118, depth: 0, path: "a", duration: 13, delay: 0 },
    { icon: Fuel, x: 62, y: 8, size: 92, depth: 1, path: "b", duration: 16, delay: 2.3 },
    { icon: ShieldCheck, x: 86, y: 30, size: 128, depth: 0, path: "c", duration: 14, delay: 4.6 },
    { icon: Landmark, x: 40, y: 40, size: 70, depth: 2, path: "b", duration: 19, delay: 6.9 },
    { icon: LifeBuoy, x: 22, y: 58, size: 96, depth: 1, path: "c", duration: 17, delay: 9.2 },
    { icon: HeartPulse, x: 70, y: 62, size: 104, depth: 0, path: "a", duration: 15, delay: 11.5 },
    { icon: Smartphone, x: 92, y: 78, size: 74, depth: 2, path: "a", duration: 18, delay: 13.8 },
    { icon: Scale, x: 46, y: 84, size: 84, depth: 1, path: "c", duration: 16, delay: 0.1 },
    { icon: GraduationCap, x: 6, y: 88, size: 64, depth: 2, path: "b", duration: 20, delay: 18.4 },
    { icon: BatteryCharging, x: 58, y: 36, size: 58, depth: 2, path: "a", duration: 21, delay: 20.7 },
    { icon: Cog, x: 96, y: 6, size: 56, depth: 2, path: "c", duration: 22, delay: 1 },
];

export function FloatingSymbols() {
    return (
        <div aria-hidden="true" className="ravu-sky mx-auto max-w-5xl">
            {FLOATING_SYMBOLS.map(({ icon: Icon, x, y, size, depth, path, duration, delay }, index) => (
                <div
                    key={index}
                    className={`ravu-sky-tile ravu-sky-d${depth} ravu-sky-p${path}`}
                    style={{
                        "--x": `${x}%`,
                        "--y": `${y}%`,
                        "--s": `${size}px`,
                        "--du": `${duration}s`,
                        "--dl": `-${delay}s`,
                    }}
                >
                    <Icon strokeWidth={1.6} />
                </div>
            ))}
        </div>
    );
}
