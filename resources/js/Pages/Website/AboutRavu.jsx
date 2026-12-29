import { Link } from "@inertiajs/react";
import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Mail, MapPin, Quote } from "lucide-react";
import WebsiteLayout from "../../Components/WebsiteLayout";
import WorldGlobe from "../../Components/WorldGlobe";
import AboutLongRoad from "../../Components/AboutLongRoad";
import AboutTopRoad from "@/Components/AboutTopRoad";
import AboutFooterRoad from "../../Components/AboutFooterRoad";
import ravuMark from "../../../imgs/ravuMarkWhite.png";
import ravuLogo from "../../../imgs/Logo.png";
import { keyFor, resolveMedia, useSiteContent } from "../../content";
import { iconFor } from "../../content/icons";

const SECTION = "mx-auto max-w-7xl px-5 sm:px-8 lg:px-10";
const EYEBROW = "text-xs font-semibold uppercase tracking-[0.2em] text-[#1d4ed8]";
const H2 = "mt-4 text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] text-slate-950 text-balance sm:text-[2rem] lg:text-[2.5rem] lg:leading-[1.1]";

/* The road from the Home ecosystem section, on the white page: the RAVU
   mark travels to each stop, the stop lights up, and then it rides on into
   a dotted world turning at the right edge of the page, half of it off the
   page; there it glides onto Dar es Salaam and RAVU pins spread across
   Africa and then the world (ravu-road--globe CSS and WorldGlobe, which
   follows the mark; it plays once and the pins keep filling the world). The stops sit 15%, 50% and 85% along the road. With
   reduced motion it rests at the arrival; on phones the road is hidden, the
   world sits at the right edge and the stops form a list. */
/* Straight and smooth, like the road on to the footer (no dip). */
const ROAD = "M20 60 L 980 60";
const STOPS_X = ["16.5%", "50%", "83.5%"];
/* The road running on over the globe past its end: a band narrowing from the
   road's 34 to 12 along a slight curve (masked to fade out). */
const ROAD_ON = "M980 43 Q1022 43, 1055 60 L1057 72 Q1022 77, 980 77 Z";
/* The world's centre sits on the right edge of the page (960px canvas, r = 403px),
   so the road runs from the text column to that edge less r; it ends at 98% along. */
const ROAD_WIDTH = "lg:w-[calc(((100vw+100%)/2-403px)/0.98)]";

function JourneyRoad({ stops, badge, avatarAlt, roadRef, clockRef }) {
    const riderRef = useRef(null);
    return (
        <div className="ravu-road ravu-road--globe relative mt-6 lg:mt-16">
            <div className="relative">
                <WorldGlobe
                    syncRef={riderRef}
                    clockRef={clockRef}
                    logo={ravuLogo}
                    className="pointer-events-none relative -mr-[230px] ml-auto w-[26rem] sm:-mr-[280px] sm:w-[32rem] lg:absolute lg:top-[calc(30%-480px)] lg:left-[calc((100vw+100%)/2-480px)] lg:mr-0 lg:w-[960px]"
                />
                <svg ref={roadRef} role="img" aria-label={avatarAlt} viewBox="0 0 1000 200" className={`relative hidden h-auto overflow-visible lg:block ${ROAD_WIDTH}`}>
                <defs>
                    <linearGradient id="ravu-road-fade" gradientUnits="userSpaceOnUse" x1="980" y1="0" x2="1056" y2="0">
                        <stop offset="0" stopColor="#fff" />
                        <stop offset="0.3" stopColor="#fff" stopOpacity="0.85" />
                        <stop offset="1" stopColor="#fff" stopOpacity="0" />
                    </linearGradient>
                    <mask id="ravu-road-mask" maskUnits="userSpaceOnUse" x="900" y="0" width="200" height="200">
                        <rect x="900" y="0" width="200" height="200" fill="url(#ravu-road-fade)" />
                    </mask>
                </defs>
                {/* round at the start; at the globe it runs on over the
                    surface, narrowing and fading, with no end cap */}
                <circle cx="20" cy="60" r="17" fill="#eef1f6" />
                <path d={ROAD} stroke="#eef1f6" strokeWidth="34" fill="none" />
                <path d={ROAD} stroke="#cbd5e1" strokeWidth="2.5" strokeDasharray="14 14" fill="none" />
                <g mask="url(#ravu-road-mask)">
                    <path d={ROAD_ON} fill="#eef1f6" />
                    <path d="M980 60 Q1022 60, 1056 66" stroke="#cbd5e1" strokeWidth="2" strokeDasharray="12 12" fill="none" />
                    <path d="M980 60 Q1022 60, 1056 66" className="ravu-road-fill-on" stroke="#1d4ed8" strokeWidth="4" fill="none" />
                </g>
                <path d={ROAD} pathLength="1" className="ravu-road-fill" stroke="#1d4ed8" strokeWidth="5" strokeLinecap="round" fill="none" />
                <g ref={riderRef} className="ravu-road-rider">
                    <circle r="38" fill="#1d4ed8" opacity="0.14" />
                    <circle r="31.5" fill="#fff" />
                    {/* The RAVU logo travels the road */}
                    <image href={ravuLogo} x="-27" y="-27" width="54" height="54" clipPath="circle(26px)">
                        <title>{avatarAlt}</title>
                    </image>
                </g>
            </svg>
            </div>
            <ol className={`relative -mt-4 grid gap-7 lg:mt-8 lg:block lg:h-56 ${ROAD_WIDTH}`}>
                {stops.slice(0, 3).map((stop, index) => {
                    const Icon = iconFor(stop.icon);
                    return (
                        <li
                            key={keyFor(stop, index)}
                            className={`ravu-road-stop ravu-road-stop-${index} grid grid-cols-[56px_1fr] items-start gap-x-4 lg:absolute lg:top-0 lg:flex lg:w-[30%] lg:-translate-x-1/2 lg:flex-col lg:items-center lg:text-center`}
                            style={{ "--x": STOPS_X[index] }}
                        >
                            <span className="ravu-road-tile row-span-3 grid size-14 place-items-center rounded-2xl border border-blue-100 bg-white text-[#1d4ed8] shadow-[0_8px_20px_-12px_rgb(15_23_42/0.25)]">
                                <Icon size={23} strokeWidth={1.7} aria-hidden="true" />
                            </span>
                            <span className="text-base font-semibold text-slate-900 lg:mt-4">{stop.title}</span>
                            <span className="ravu-road-text mt-1 max-w-[34ch] text-base leading-relaxed text-slate-600 text-pretty">
                                {stop.text}
                            </span>
                            {index === 0 && badge && (
                                <span className="mt-3 w-fit rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                                    {badge}
                                </span>
                            )}
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}

/* "What drives us": the three statements as a deck of cards. The front card
   names the statement; the full sentence sits beside it. It moves to the
   next card every 6 s while on screen, and stops once someone picks a
   card, hovers or focuses it. With reduced motion it never moves on. */
const DECK_MS = 6000;
const DECK_BEHIND = [
    "translate-x-0 translate-y-0 rotate-0 opacity-100",
    "-translate-x-[3%] -translate-y-[9%] -rotate-[3deg] opacity-80",
    "-translate-x-[5%] -translate-y-[15%] -rotate-[6deg] opacity-50",
];

function DrivesDeck({ cards }) {
    const [active, setActive] = useState(0);
    const [held, setHeld] = useState(false);
    const [seen, setSeen] = useState(false);
    const reduceMotion = useReducedMotion();
    const ref = useRef(null);
    const count = cards.length;
    const running = count > 1 && seen && !held && !reduceMotion;

    useEffect(() => {
        const node = ref.current;
        if (!node || typeof IntersectionObserver === "undefined") return undefined;
        const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.35 });
        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!running) return undefined;
        const timer = window.setTimeout(() => setActive((value) => (value + 1) % count), DECK_MS);
        return () => window.clearTimeout(timer);
    }, [running, active, count]);

    if (!count) return null;
    const card = cards[active] || cards[0];

    return (
        <div
            ref={ref}
            className="mt-[4.75rem] grid items-center gap-8 sm:mt-20 lg:mt-24 lg:grid-cols-[1.05fr_1fr] lg:gap-20"
            onMouseEnter={() => setHeld(true)}
            onMouseLeave={() => setHeld(false)}
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
        >
            <button
                type="button"
                onClick={() => {
                    setActive((value) => (value + 1) % count);
                    setHeld(true);
                }}
                aria-label={`${card.label}. ${cards[(active + 1) % count]?.short || ""}`}
                className="relative mx-auto block w-full max-w-[min(27rem,100%)] cursor-pointer pt-8 pl-4 text-left sm:pt-10 lg:pt-12 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1d4ed8] lg:mx-0"
            >
                <div className="relative mx-auto aspect-[1.58/1] max-h-[260px] max-w-full lg:max-h-none" aria-hidden="true">
                    {cards.map((item, index) => {
                        const depth = (index - active + count) % count;
                        return (
                            <div
                                key={keyFor(item, index)}
                                className={`absolute inset-0 origin-bottom-left rounded-[24px] transition-[transform,opacity] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${DECK_BEHIND[Math.min(depth, 2)]} ${depth === 0 ? "bg-[radial-gradient(120%_120%_at_85%_15%,#3657d6_0%,#1d3fbf_35%,#1534c8_100%)] shadow-[0_30px_60px_-28px_rgb(29_78_216/0.55)]" : "bg-[#dbe5fb]"}`}
                                style={{ zIndex: count - depth }}
                            >
                                {depth === 0 && (
                                    <div className="flex h-full flex-col p-6 sm:p-9">
                                        <div className="flex items-center justify-between">
                                            <span className="grid size-11 place-items-center overflow-hidden rounded-full bg-white sm:size-14">
                                                <img src={ravuLogo} alt="" className="size-[86%] rounded-full" />
                                            </span>
                                            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-white/80 sm:text-sm">
                                                RAVU · {index + 1}/{count}
                                            </span>
                                        </div>
                                        <p className="mt-auto text-2xl font-semibold tracking-[-0.03em] text-white sm:text-[2rem] sm:leading-none">{item.label}</p>
                                        {item.sub && <p className="mt-2 text-sm text-blue-100 sm:text-base">{item.sub}</p>}
                                        <div className="mt-6 flex gap-2 sm:mt-10">
                                            {cards.map((other, dot) => (
                                                <span key={keyFor(other, dot)} className="relative h-1.5 w-8 overflow-hidden rounded-full bg-white/30 sm:w-11">
                                                    {dot < active && <span className="absolute inset-0 bg-white" />}
                                                    {dot === active && (
                                                        <span
                                                            key={`${active}-${running}`}
                                                            className={`absolute inset-0 origin-left bg-white ${running ? "ravu-deck-fill" : ""}`}
                                                            style={{ animationDuration: `${DECK_MS}ms` }}
                                                        />
                                                    )}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </button>

            <div>
                <div aria-live="polite" className="min-h-[11rem] sm:min-h-[9.5rem]">
                    <div key={active} className="ravu-deck-text">
                        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#1d4ed8] sm:text-sm">{card.label}</h3>
                        <p className="mt-4 text-lg leading-relaxed text-slate-700 text-pretty sm:text-xl sm:leading-relaxed">{card.text}</p>
                    </div>
                </div>
                <div className="mt-6 flex flex-wrap gap-3" role="group" aria-label={cards.map((item) => item.short || item.label).join(", ")}>
                    {cards.map((item, index) => (
                        <button
                            key={keyFor(item, index)}
                            type="button"
                            aria-pressed={index === active}
                            onClick={() => {
                                setActive(index);
                                setHeld(true);
                            }}
                            className={`rounded-full px-5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] sm:px-6 ${index === active ? "bg-[#040D35] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
                        >
                            {item.short || item.label}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

export default function AboutRavu() {
    const reduceFooterRoad = useReducedMotion();
    const { seo, hero, why, drives, values, journey, founder, close } = useSiteContent("about");
    const pageRef = useRef(null);
    const heroLogoRef = useRef(null);
    const heroWordRef = useRef(null);
    const roadRef = useRef(null);
    const clockRef = useRef({ on: false, want: "road", busy: false, wake: null });

    return (
        <WebsiteLayout seo={seo}>
            <div ref={pageRef} className="relative">
            {/* ---------------------------------------------------------- HERO */}
            <section className="overflow-x-clip bg-white">
                <div className={`${SECTION} grid items-center gap-10 pt-10 pb-14 sm:pt-14 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:pt-16 lg:pb-20`}>
                    <div className="min-w-0">
                        {hero.eyebrow && <p className={EYEBROW}>{hero.eyebrow}</p>}
                        <h1 className="mt-5 text-[min(2rem,8.5vw)] font-semibold leading-[1.08] tracking-[-0.035em] text-slate-950 text-balance sm:text-[2.5rem] lg:text-[3rem]">
                            {hero.title}
                        </h1>
                        <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">{hero.text}</p>
                        {hero.facts?.length > 0 && (
                            <ul className="mt-8 flex flex-wrap gap-2.5">
                                {hero.facts.map((fact, index) => {
                                    const Icon = iconFor(fact.icon);
                                    return (
                                        <li
                                            key={keyFor(fact, index)}
                                            className="inline-flex items-center gap-2 rounded-full bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-200/70"
                                        >
                                            <Icon size={16} className="shrink-0 text-[#1d4ed8]" aria-hidden="true" />
                                            {fact.label}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                    <div className="relative min-w-0">
                        {/* The RAVU logo on a navy panel, in place of a photo */}
                        <div className="relative z-[7] grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-[28px] bg-[radial-gradient(120%_90%_at_30%_20%,#1d4ed8_0%,#0a1a5c_45%,#040D35_100%)] lg:aspect-[4/3.3]">
                            {/* Left behind when the logo rides off down the long road (wide screens) */}
                            <span ref={heroWordRef} aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center text-5xl font-semibold tracking-[0.22em] text-white opacity-0">
                                RAVU
                            </span>
                            <span ref={heroLogoRef} className="block w-[38%] max-w-56 overflow-hidden rounded-full bg-[#0029a0] shadow-[0_0_0_10px_rgb(255_255_255/0.06),0_30px_80px_-20px_rgb(29_78_216/0.8)]">
                                {/* scaled a touch so the file's pale edge stays outside the circle */}
                                <img src={ravuLogo} alt="RAVU" fetchPriority="high" decoding="async" className="block w-full scale-[1.04]" />
                            </span>
                        </div>
                    </div>
                </div>
            </section>

            {/* -------------------------------------------------- WHY RAVU EXISTS */}
            {/* Centred words, then a full-width row of member photos that drifts
                left in a loop (ravu-why-* CSS): paused on hover or focus, still
                with reduced motion. The photos are listed twice so it loops. */}
            <section id="story" className="overflow-x-clip border-t border-slate-100 bg-white py-16 sm:py-24">
                <div className={`${SECTION} text-center`}>
                    {why.eyebrow && <p className={EYEBROW}>{why.eyebrow}</p>}
                    <h2 className="mx-auto mt-4 max-w-4xl text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] text-slate-950 text-balance sm:text-[2rem] lg:text-[2.5rem] lg:leading-[1.15]">
                        {why.statement}{" "}
                        {why.statementMuted && <span className="text-slate-400">{why.statementMuted}</span>}
                    </h2>
                    <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">{why.text}</p>
                </div>
                {why.images?.length > 0 && (
                    <div className="ravu-why relative z-10 mt-10 sm:mt-14" tabIndex={0} aria-label={why.eyebrow}>
                        <ul className="ravu-why-track flex w-max items-start gap-3 sm:gap-4">
                            {[false, true].map((copy) =>
                                why.images.map((photo, index) => (
                                    <li
                                        key={`${copy ? "b" : "a"}-${keyFor(photo, index)}`}
                                        aria-hidden={copy || undefined}
                                        className={`w-44 shrink-0 overflow-hidden rounded-3xl sm:w-60 lg:w-64 ${index % 2 === 0 ? "mt-8 h-56 sm:mt-10 sm:h-72" : "h-64 sm:h-80"}`}
                                    >
                                        <img
                                            src={resolveMedia(photo.image)}
                                            alt={copy ? "" : photo.imageAlt || ""}
                                            loading="lazy"
                                            decoding="async"
                                            className="h-full w-full object-cover"
                                        />
                                    </li>
                                )),
                            )}
                        </ul>
                    </div>
                )}
            </section>

            {/* ------------------------------------- VISION, MISSION, PURPOSE */}
            <section id="vision" className="overflow-x-clip bg-white py-8 sm:py-12">
                <div className={SECTION}>
                    {drives.eyebrow && <p className={EYEBROW}>{drives.eyebrow}</p>}
                    <h2 className={H2}>
                        {drives.title}
                    </h2>
                    <DrivesDeck cards={drives.cards || []} />
                </div>
            </section>

            {/* ------------------------------------------------------ HOW WE WORK */}
            <section id="how-we-work" className="bg-white py-16 sm:py-24">
                <div className={SECTION}>
                    {values.eyebrow && <p className={EYEBROW}>{values.eyebrow}</p>}
                    <h2 className={H2}>{values.title}</h2>
                    <ul className="mt-10 grid border-t border-slate-200 sm:grid-cols-2 lg:grid-cols-4">
                        {values.items.map((item, index) => {
                            const Icon = iconFor(item.icon);
                            return (
                                <li
                                    key={keyFor(item, index)}
                                    className="border-b border-slate-100 py-7 sm:px-6 sm:first:pl-0 lg:border-b-0 lg:border-l lg:first:border-l-0"
                                >
                                    <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#1d4ed8]">
                                        <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
                                    </span>
                                    <h3 className="mt-4 text-base font-semibold text-slate-950 sm:text-lg">{item.title}</h3>
                                    <p className="mt-2 text-base leading-relaxed text-slate-600 text-pretty">{item.text}</p>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </section>

            {/* ------------------------------------------------ WHERE WE'RE GOING */}
            <section id="journey" className="overflow-x-clip bg-white pt-4 pb-12 sm:pt-6 sm:pb-16">
                <div className={SECTION}>
                    {journey.eyebrow && <p className={EYEBROW}>{journey.eyebrow}</p>}
                    <h2 className={H2}>
                        {journey.title}
                    </h2>
                    {journey.text && <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">{journey.text}</p>}
                    <JourneyRoad stops={journey.stops || []} badge={journey.badge} avatarAlt={journey.title} roadRef={roadRef} clockRef={clockRef} />
                </div>
            </section>

            {/* ---------------------------------------------------------- FOUNDER */}
            <section className="bg-white pt-4 pb-16 sm:pt-6 sm:pb-24">
                <div className={SECTION}>
                    <figure className="grid gap-6 rounded-[28px] bg-[#F6F8FB] p-6 sm:grid-cols-[auto_1fr] sm:gap-8 sm:p-10">
                        <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-[#040D35] to-[#1d4ed8] sm:size-16">
                            <img src={ravuMark} alt="RAVU" className="h-7 w-auto sm:h-8" />
                        </span>
                        <div>
                            <Quote size={30} className="text-[#1d4ed8]" fill="currentColor" strokeWidth={0} aria-hidden="true" />
                            <blockquote className="mt-3 text-lg font-semibold leading-snug tracking-[-0.01em] text-slate-950 text-pretty sm:text-xl lg:text-2xl">
                                {founder.quote}
                            </blockquote>
                            <figcaption className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
                                <span>
                                    <span className="font-semibold text-slate-950">{founder.name}</span>
                                    {founder.role && <span> · {founder.role}</span>}
                                </span>
                                {founder.location && (
                                    <span className="inline-flex items-center gap-1.5">
                                        <MapPin size={15} className="text-slate-400" aria-hidden="true" />
                                        {founder.location}
                                    </span>
                                )}
                                {founder.email && (
                                    <a href={`mailto:${founder.email}`} className="inline-flex items-center gap-1.5 font-medium text-[#1d4ed8] hover:underline">
                                        <Mail size={15} aria-hidden="true" />
                                        {founder.email}
                                    </a>
                                )}
                            </figcaption>
                        </div>
                    </figure>
                </div>
            </section>

            {/* ------------------------------------------------------------ CLOSE */}
            <section className="bg-white pb-20 sm:pb-28">
                <div className={`${SECTION} text-center`}>
                    <h2 className="text-2xl font-semibold tracking-[-0.03em] text-slate-950 text-balance sm:text-[2rem]">{close.title}</h2>
                    <div className="mt-6 flex flex-wrap justify-center gap-x-8 gap-y-3">
                        {close.links?.map((link, index) => (
                            <Link
                                key={keyFor(link, index)}
                                href={link.href}
                                prefetch
                                className="text-base font-semibold text-[#1d4ed8] underline decoration-blue-200 decoration-2 underline-offset-[6px] hover:decoration-[#1d4ed8]"
                            >
                                {link.label}
                            </Link>
                        ))}
                    </div>
                </div>
            </section>
                <AboutTopRoad logoRef={heroLogoRef} logo={ravuLogo} reduce={Boolean(reduceFooterRoad)} />
                <AboutFooterRoad reduce={Boolean(reduceFooterRoad)} clockRef={clockRef} logo={ravuLogo} />
                <AboutLongRoad pageRef={pageRef} logoRef={heroLogoRef} wordRef={heroWordRef} joinRef={roadRef} clockRef={clockRef} logo={ravuLogo} />
            </div>
        </WebsiteLayout>
    );
}
