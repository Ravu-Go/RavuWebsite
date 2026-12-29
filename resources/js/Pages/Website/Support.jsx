import { Link } from "@inertiajs/react";
import { ArrowRight, LogIn, Mail, MessageCircle } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import WebsiteLayout from "../../Components/WebsiteLayout";
import ravuLogo from "../../../imgs/Logo.png";
import { useSiteContent } from "../../content";

/* The help road: the same light road as the About page, drawn in a
   1000 × 300 box stretched to the width of the page. The stops sit at these
   points along it (as a share of the road's length, found from x). */
const ROAD = "M40 150 C 180 40, 300 40, 400 150 S 620 260, 720 150 S 900 60, 960 150";
const STOP_X = [0.07, 0.4, 0.72, 0.93];
const VIEW = { w: 1000, h: 300 };
const DRIVE_MS = 700;
/* Menu links open a stop directly: /support#member-id */
const STOP_IDS = ["joining", "member-id", "benefits", "partners"];
/* the road scaled to the box, so its width and dashes stay even */
const scaled = (w, h) => {
    let i = 0;
    return ROAD.replace(/-?\d+(\.\d+)?/g, (n) => {
        const v = Number(n) * (i % 2 ? h / VIEW.h : w / VIEW.w);
        i += 1;
        return v.toFixed(1);
    });
};

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const isExternal = (href = "") => /^(https?:|mailto:|tel:)/.test(href);

function CtaLink({ href, className, children }) {
    if (isExternal(href)) {
        return (
            <a href={href} className={className} {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}>
                {children}
            </a>
        );
    }
    return (
        <Link href={href} prefetch className={className}>
            {children}
        </Link>
    );
}

/**
 * Four stops on a road. Picking one drives the RAVU logo along the road to
 * it (the blue fill follows) and shows that step's answers. On phones the
 * road is left out and the stops are a 2 × 2 grid.
 */
function HelpRoad({ stops, active, onPick }) {
    const boxRef = useRef(null);
    const pathRef = useRef(null);
    const fillRef = useRef(null);
    const markRef = useRef(null);
    const [size, setSize] = useState({ w: 0, h: 0 });
    const [fractions, setFractions] = useState(null);
    const at = useRef(null); // where the logo is now, as a share of the road
    const frame = useRef(0);

    // the share of the road's length at each stop
    useLayoutEffect(() => {
        const path = pathRef.current;
        if (!path) return;
        const length = path.getTotalLength();
        setFractions(
            STOP_X.map((x) => {
                let best = 0;
                let gap = Infinity;
                for (let i = 0; i <= 400; i += 1) {
                    const d = Math.abs(path.getPointAtLength((length * i) / 400).x - x * VIEW.w);
                    if (d < gap) {
                        gap = d;
                        best = i / 400;
                    }
                }
                return best;
            }),
        );
    }, []);

    useEffect(() => {
        const box = boxRef.current;
        if (!box) return undefined;
        const measure = () => setSize({ w: box.clientWidth, h: box.clientHeight });
        measure();
        const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
        observer?.observe(box);
        return () => observer?.disconnect();
    }, []);

    const point = useCallback(
        (f) => {
            const path = pathRef.current;
            const p = path.getPointAtLength(path.getTotalLength() * f);
            return { x: (p.x / VIEW.w) * size.w, y: (p.y / VIEW.h) * size.h };
        },
        [size],
    );

    const place = useCallback(
        (f) => {
            const p = point(f);
            markRef.current.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -50%)`;
            if (fillRef.current) fillRef.current.style.strokeDashoffset = String(1 - f);
        },
        [point],
    );

    // drive the logo to the picked stop along the road
    useEffect(() => {
        if (!fractions || !size.w || !markRef.current) return undefined;
        const to = fractions[active];
        const from = at.current ?? to;
        const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        cancelAnimationFrame(frame.current);
        if (still || from === to) {
            at.current = to;
            place(to);
            return undefined;
        }
        const start = performance.now();
        const step = (now) => {
            const t = Math.min(1, (now - start) / DRIVE_MS);
            at.current = from + (to - from) * ease(t);
            place(at.current);
            if (t < 1) frame.current = requestAnimationFrame(step);
        };
        frame.current = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame.current);
    }, [active, fractions, size, place]);

    const pick = (event, index) => {
        // arrow keys move along the road
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
            event.preventDefault();
            const next = (index + (event.key === "ArrowRight" ? 1 : -1) + stops.length) % stops.length;
            onPick(next);
            event.currentTarget.parentElement?.children[next]?.focus();
        }
    };

    return (
        <div className="mt-10 md:mt-16">
            <div ref={boxRef} className="relative hidden h-[240px] md:block lg:h-[280px]">
                <svg aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
                    {/* measured in the 1000 × 300 drawing; not shown */}
                    <path ref={pathRef} d={ROAD} fill="none" stroke="none" />
                    {size.w > 0 && (
                        <>
                            <path d={scaled(size.w, size.h)} fill="none" stroke="#eef1f6" strokeWidth="30" strokeLinecap="round" />
                            <path d={scaled(size.w, size.h)} fill="none" stroke="#cbd5e1" strokeWidth="2" strokeDasharray="12 12" />
                            <path ref={fillRef} d={scaled(size.w, size.h)} pathLength="1" fill="none" stroke="#1d4ed8" strokeWidth="5" strokeLinecap="round" strokeDasharray="1 1" strokeDashoffset="1" />
                        </>
                    )}
                </svg>
                {fractions && size.w > 0 &&
                    fractions.map((f, i) => {
                        const p = point(f);
                        return (
                            <span
                                key={`dot-${i}`}
                                aria-hidden="true"
                                className={`absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-colors duration-300 ${i <= active ? "border-[#1d4ed8] bg-[#1d4ed8]" : "border-[#cbd5e1] bg-white"}`}
                                style={{ left: p.x, top: p.y }}
                            />
                        );
                    })}
                {/* the RAVU logo, on the road */}
                <div
                    ref={markRef}
                    aria-hidden="true"
                    className="absolute top-0 left-0 z-10 grid size-14 place-items-center rounded-full bg-white shadow-[0_0_0_6px_rgba(29,78,216,0.16),0_12px_24px_-10px_rgba(29,78,216,0.7)] will-change-transform"
                    style={{ opacity: fractions && size.w ? 1 : 0 }}
                >
                    <img src={ravuLogo} alt="" className="size-11" />
                </div>
                <div role="group" aria-label="Stops" className="absolute inset-0">
                    {fractions && size.w > 0 &&
                        fractions.map((f, i) => {
                            const p = point(f);
                            const on = i === active;
                            return (
                                <button
                                    key={stops[i]?.label ?? i}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => onPick(i)}
                                    onKeyDown={(event) => pick(event, i)}
                                    className="group absolute flex w-32 -translate-x-1/2 flex-col items-center gap-2.5 rounded-2xl pt-1 focus:outline-none"
                                    style={{ left: Math.min(Math.max(p.x, 64), size.w - 64), top: p.y + 40 }}
                                >
                                    <span
                                        className={`grid size-12 place-items-center rounded-2xl border text-base font-semibold transition-all duration-300 group-focus-visible:ring-4 group-focus-visible:ring-[#1d4ed8]/30 ${on ? "scale-105 border-[#1d4ed8] bg-[#1d4ed8] text-white shadow-[0_10px_24px_-10px_rgba(29,78,216,0.8)]" : "border-[#dbeafe] bg-white text-[#1d4ed8] group-hover:border-[#1d4ed8]"}`}
                                    >
                                        {i + 1}
                                    </span>
                                    <span className="text-[15px] font-semibold text-slate-950">{stops[i]?.label}</span>
                                </button>
                            );
                        })}
                </div>
            </div>
            {/* phones: the stops as a 2 × 2 grid */}
            <div role="group" aria-label="Stops" className="grid grid-cols-2 gap-3 md:hidden">
                {stops.map((stop, i) => {
                    const on = i === active;
                    return (
                        <button
                            key={stop.label}
                            type="button"
                            aria-pressed={on}
                            onClick={() => onPick(i)}
                            className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${on ? "border-[#1d4ed8] bg-[#1d4ed8] text-white" : "border-slate-200 bg-white text-slate-950"}`}
                        >
                            <span className={`grid size-9 shrink-0 place-items-center rounded-xl text-sm font-semibold ${on ? "bg-white/15 text-white" : "bg-[#eef3ff] text-[#1d4ed8]"}`}>{i + 1}</span>
                            <span className="text-sm font-semibold leading-tight">{stop.label}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export default function Support() {
    const { seo, intro, stops, team } = useSiteContent("support");
    const global = useSiteContent("global");
    const [active, setActive] = useState(0);

    // Open the stop named in the address (from the menu), now and whenever it changes.
    useEffect(() => {
        const pick = (id) => {
            const index = STOP_IDS.indexOf(id);
            if (index >= 0 && index < stops.length) setActive(index);
        };
        pick(window.location.hash.slice(1));
        const onHash = () => pick(window.location.hash.slice(1));
        const onSection = (event) => pick(event.detail);
        window.addEventListener("hashchange", onHash);
        window.addEventListener("ravu:section", onSection);
        return () => {
            window.removeEventListener("hashchange", onHash);
            window.removeEventListener("ravu:section", onSection);
        };
    }, [stops.length]);
    const stop = stops[active] ?? stops[0];

    const number = String(global?.chat?.whatsappNumber || "").replace(/\D/g, "");
    const whatsappHref = number ? `https://wa.me/${number}${global?.chat?.message ? `?text=${encodeURIComponent(global.chat.message)}` : ""}` : null;

    const cards = [
        { icon: Mail, title: team.emailTitle, text: team.email, href: `mailto:${team.email}` },
        whatsappHref && { icon: MessageCircle, title: team.whatsappTitle, text: team.whatsappText, href: whatsappHref, main: true },
        { icon: LogIn, title: team.portalTitle, text: team.portalText, href: team.portalHref },
    ].filter(Boolean);

    return (
        <WebsiteLayout seo={seo}>
            <section className="overflow-x-clip bg-white pt-14 pb-16 sm:pt-20 sm:pb-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="mx-auto max-w-3xl text-center">
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#1d4ed8]">{intro.eyebrow}</p>
                        <h1 className="mt-4 text-[2.4rem] font-semibold leading-[1.04] tracking-[-0.04em] text-slate-950 text-balance sm:text-5xl lg:text-[3.6rem]">{intro.title}</h1>
                        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">{intro.text}</p>
                    </div>

                    <div className="relative">
                        {STOP_IDS.map((id) => (
                            <span key={id} id={id} aria-hidden="true" className="pointer-events-none absolute top-0 left-0" />
                        ))}
                        <HelpRoad stops={stops} active={active} onPick={setActive} />
                    </div>

                    {/* the answers for the picked stop */}
                    <div aria-live="polite" className="mx-auto mt-8 grid max-w-4xl gap-6 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_30px_60px_-40px_rgba(11,16,41,0.5)] sm:p-8 md:mt-20 md:grid-cols-[0.8fr_1.2fr] md:gap-10">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#1d4ed8]">{`${active + 1} / ${stops.length}`}</p>
                            <h2 className="mt-3 text-2xl font-semibold tracking-[-0.02em] text-slate-950 sm:text-[1.7rem]">{stop.label}</h2>
                            {stop.button?.label && (
                                <CtaLink
                                    href={stop.button.href}
                                    className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#040D35] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
                                >
                                    {stop.button.label}
                                    <ArrowRight size={16} />
                                </CtaLink>
                            )}
                        </div>
                        <dl key={active} className="divide-y divide-slate-100">
                            {stop.questions.map((item) => (
                                <div key={item.question} className="animate-[ravu-help-in_0.35s_ease-out_both] py-4 first:pt-0 last:pb-0">
                                    <dt className="text-[15px] font-semibold text-slate-950">{item.question}</dt>
                                    <dd className="mt-1.5 text-[15px] leading-relaxed text-slate-600">{item.answer}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                </div>
            </section>

            {/* the RAVU team */}
            <section id="team" className="bg-white pb-20 sm:pb-28">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="relative overflow-hidden rounded-[2rem] bg-[#040D35] px-6 py-10 text-white sm:px-10 sm:py-12 lg:px-14">
                        <div aria-hidden="true" className="pointer-events-none absolute -top-40 -right-32 size-[30rem] rounded-full bg-[radial-gradient(circle,rgba(29,78,216,0.55),transparent_65%)]" />
                        <div className="relative grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-12">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8fb0ff]">{team.eyebrow}</p>
                                <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">{team.title}</h2>
                                <p className="mt-3 max-w-md text-base leading-relaxed text-[#b8c3e0]">{team.text}</p>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
                                {cards.map(({ icon: Icon, title, text, href, main }) => (
                                    <CtaLink
                                        key={title}
                                        href={href}
                                        className={`group flex items-center gap-4 rounded-2xl p-4 transition-colors ${main ? "bg-white text-slate-950 hover:bg-slate-50" : "border border-white/10 bg-white/5 hover:bg-white/10"}`}
                                    >
                                        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${main ? "bg-[#16a34a] text-white" : "bg-[#1d4ed8] text-white"}`}>
                                            <Icon size={18} />
                                        </span>
                                        <span className="min-w-0">
                                            <span className="block text-[15px] font-semibold">{title}</span>
                                            <span className={`block truncate text-sm ${main ? "text-slate-500" : "text-[#b8c3e0]"}`}>{text}</span>
                                        </span>
                                        <ArrowRight size={16} className="ml-auto shrink-0 opacity-50 transition-transform group-hover:translate-x-0.5" />
                                    </CtaLink>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        </WebsiteLayout>
    );
}
