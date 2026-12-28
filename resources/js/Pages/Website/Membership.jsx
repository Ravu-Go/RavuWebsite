import { useEffect, useLayoutEffect, useRef, useState } from "react";
import WebsiteLayout from "../../Components/WebsiteLayout";
import { Link } from "@inertiajs/react";
import { AppPromo, FeatureStrip, MarqueeRow } from "../../Components/sections";
import StepsWalkthrough from "../../Components/StepsWalkthrough";
import memberBadge from "../../../imgs/ravuMemberBadge.png";
import phoneFlat from "../../../imgs/ravuPhoneFlat.png";
import phoneGlow from "../../../imgs/ravuPhoneGlow.png";
import memberFace from "../../../imgs/ravuMemberFace.jpg";
import logoImg from "../../../imgs/Logo.png";
import riderMarket from "../../../imgs/Ravu Rider at the Bustling Market.jpg";
import familyCar from "../../../imgs/Joyful Family Portrait by the SUV.jpg";
import truckDriver from "../../../imgs/Smiling Ravu Truck Driver in Blue Yard.jpg";
import repairShop from "../../../imgs/fundRepairShop.jpg";
import {
    Headline,
    keyFor,
    resolveMedia,
    useSiteContent,
} from "../../content";
import { iconFor } from "../../content/icons";

export default function Membership() {
    const { seo, hero, features, community, categories, meaning, journey } =
        useSiteContent("membership");

    return (
        <WebsiteLayout seo={seo}>
            {/* ---------------------------------------------------------- HERO */}
            <MembershipHero hero={hero} />

            {/* ------------------------------------------- 3 PILLARS STRIP */}
            <FeatureStrip items={features} />

            {/* ------------------------------------------- WHAT'S INCLUDED: who can join, community photo */}
            <section aria-labelledby="community-title" className="bg-[#F6F8FB] py-16 sm:py-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="max-w-3xl">
                        {community.eyebrow && (
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                                {community.eyebrow}
                            </p>
                        )}
                        <h2
                            id="community-title"
                            className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl lg:text-5xl lg:leading-[1.06]"
                        >
                            {community.title}
                        </h2>
                    </div>
                    {community.items?.length > 0 && (
                        <div className="mt-8 sm:mt-10">
                            <MarqueeRow items={community.items} />
                        </div>
                    )}
                    {community.images?.length > 0 && (
                        <CommunityGallery photos={community.images} />
                    )}
                    {(community.heading || community.text) && (
                        <div className="mt-10 max-w-3xl sm:mt-12 lg:ml-auto lg:w-1/2 lg:max-w-none lg:pl-2">
                            {community.heading && (
                                <h3 className="text-2xl font-semibold tracking-[-0.02em] text-slate-950 sm:text-3xl">
                                    {community.heading}
                                </h3>
                            )}
                            {community.text && (
                                <p className="mt-4 text-lg leading-relaxed text-slate-600 text-pretty sm:text-xl">
                                    {community.text}
                                </p>
                            )}
                        </div>
                    )}
                </div>
            </section>

            {/* -------------------------------------------------- WHO RAVU SERVES (tree) */}
            <section className="overflow-x-clip border-t border-slate-100 bg-[#F8FAFC] py-16 sm:py-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="max-w-3xl">
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#040D35]">
                            {categories.eyebrow}
                        </p>
                        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl lg:text-5xl lg:leading-[1.06]">
                            <Headline title={categories.title} highlight={categories.highlight} />
                        </h2>
                        {categories.text && (
                            <p className="mt-3 text-[15px] leading-relaxed text-slate-600 text-pretty sm:text-base">
                                {categories.text}
                            </p>
                        )}
                    </div>
                    {categories.groups?.length === 2 && (
                        <ServesLanes groups={categories.groups} meeting={categories.meeting} />
                    )}
                    {categories.together && (
                        <p className="mx-auto mt-8 max-w-2xl text-center text-[15px] text-slate-700 text-pretty sm:text-base">
                            {categories.together}
                        </p>
                    )}
                </div>
            </section>

            {/* -------------------------------------------------- WHY JOIN: paragraph lit by a phone */}
            <section className="ravu-why-section border-t border-slate-100 bg-white py-16 sm:py-24">
                <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 sm:px-8 lg:grid-cols-[1fr_1.25fr] lg:gap-16 lg:px-10">
                    <div>
                        {meaning.eyebrow && (
                            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                                {meaning.eyebrow}
                            </p>
                        )}
                        <h2 className="text-3xl font-semibold tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl lg:leading-[1.06]">
                            <Headline title={meaning.title} highlight={meaning.highlight} />
                        </h2>
                        {meaning.intro && (
                            <p className="mt-4 max-w-md text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">
                                {meaning.intro}
                            </p>
                        )}
                    </div>

                    <div className="ravu-why-stage relative">
                        {meaning.text && (
                            <p className="ravu-why-note relative z-[3] mx-[2%] rounded-[18px] border border-[#dbe4f3] bg-white p-5 text-[15px] leading-[1.7] text-slate-700 sm:mx-[9%] sm:px-7 sm:py-[26px] sm:text-base">
                                <StrongText text={meaning.text} />
                            </p>
                        )}
                        <div aria-hidden="true" className="ravu-why-beam relative z-[2] mx-[12%] -mt-1 -mb-1.5 h-[190px]" />
                        {meaning.idCard && (
                            <div
                                aria-hidden="true"
                                className="ravu-why-id relative z-[3] mx-auto -mt-[150px] mb-[18px] grid w-max min-w-[250px] max-w-[92%] grid-cols-[46px_1fr] items-center gap-3 rounded-[14px] px-3.5 py-3 text-white"
                            >
                                <img src={memberFace} alt="" className="h-[46px] w-[46px] rounded-[10px] object-cover" />
                                <div>
                                    <div className="text-sm font-semibold leading-tight">{meaning.idCard.name}</div>
                                    <div className="mt-0.5 text-[11px] tracking-[0.06em] text-blue-200">
                                        {meaning.idCard.label} · {meaning.idCard.number}
                                    </div>
                                    <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-blue-100">
                                        <i className="block h-[7px] w-[7px] rounded-full bg-green-400 shadow-[0_0_8px_#4ade80]" />
                                        {meaning.idCard.status}
                                    </div>
                                </div>
                            </div>
                        )}
                        <div aria-hidden="true" className="relative z-[1] w-full">
                            <div className="ravu-why-halo absolute inset-x-[6%] -top-[30%] h-[60%]" />
                            <div className="relative">
                                <img src={phoneFlat} alt="" className="block w-full" />
                                <span className="ravu-why-glass-wrap absolute inset-0">
                                    <img src={phoneGlow} alt="" className="ravu-why-glass w-full" />
                                </span>
                            </div>
                            <img src={phoneFlat} alt="" className="ravu-why-reflect mt-0.5 block w-full" />
                        </div>
                    </div>
                </div>
            </section>

            {/* -------------------------------------------------- MEMBER JOURNEY */}
            <section className="overflow-x-clip border-t border-slate-100 bg-slate-50/50 py-16 sm:py-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="mx-auto max-w-2xl text-center">
                        {journey.eyebrow && (
                            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                                {journey.eyebrow}
                            </p>
                        )}
                        <h2 className="text-3xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-4xl lg:leading-[1.06]">
                            <Headline
                                title={journey.title}
                                highlight={journey.highlight}
                            />
                        </h2>
                        <p className="mt-4 text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">
                            {journey.text}
                        </p>
                    </div>

                    <StepsWalkthrough steps={journey.steps} variant="member" />
                </div>
            </section>

            <AppPromo />

        </WebsiteLayout>
    );
}

/**
 * Membership top section: the words on the left, and the real Member ID
 * (card, clear holder, clip and lanyard tab) hanging from a hook just out of
 * view at the top-right edge, swaying slightly. On phones the card hangs
 * below the words so it never covers them.
 */
/* ------------------------------------------------------------------ COMMUNITY GALLERY
 * One big photo and four small ones. Every few seconds the photos shuffle:
 * each moves one slot along, so a different photo takes the big slot. The
 * slots never change shape, so the layout height stays put. The move is a
 * FLIP animation on transforms only: the frame slides and resizes from its
 * old slot to its new one while the photo inside is counter-scaled, so it
 * never stretches. Pauses while hovered, while the tab is hidden and while
 * the gallery is off-screen; with reduced motion the photos stay still.
 */
const SHUFFLE_EVERY = 4000;
const SHUFFLE_MOVE = 900;
const SLOT_CLASSES = [
    "col-span-2 aspect-[4/3] sm:aspect-[16/9] lg:row-span-2 lg:aspect-auto",
    "aspect-[4/3]",
];
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function CommunityGallery({ photos }) {
    const count = photos.length;
    // slotOf[photoIndex] = the slot that photo sits in now (0 is the big one).
    const [slotOf, setSlotOf] = useState(() => photos.map((_, index) => index));
    const frames = useRef([]);
    const pictures = useRef([]);
    const before = useRef(null);
    const animation = useRef(0);
    const gridRef = useRef(null);

    useEffect(() => {
        setSlotOf(photos.map((_, index) => index));
    }, [count]);

    // The timer: runs only while the gallery is on screen, the tab is
    // visible and nobody is hovering it.
    useEffect(() => {
        const grid = gridRef.current;
        if (!grid || count < 2) return undefined;
        if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;

        let onScreen = false;
        let hovered = false;
        let timer = 0;
        const shuffle = () => {
            before.current = frames.current.map((el) => el?.getBoundingClientRect() ?? null);
            setSlotOf((current) => current.map((slot) => (slot - 1 + count) % count));
        };
        const sync = () => {
            const run = onScreen && !hovered && !document.hidden;
            if (run && !timer) timer = window.setInterval(shuffle, SHUFFLE_EVERY);
            if (!run && timer) {
                window.clearInterval(timer);
                timer = 0;
            }
        };
        const observer = new IntersectionObserver(
            ([entry]) => {
                onScreen = entry.isIntersecting;
                sync();
            },
            { threshold: 0.25 },
        );
        observer.observe(grid);
        const enter = () => {
            hovered = true;
            sync();
        };
        const leave = () => {
            hovered = false;
            sync();
        };
        grid.addEventListener("pointerenter", enter);
        grid.addEventListener("pointerleave", leave);
        document.addEventListener("visibilitychange", sync);
        return () => {
            observer.disconnect();
            grid.removeEventListener("pointerenter", enter);
            grid.removeEventListener("pointerleave", leave);
            document.removeEventListener("visibilitychange", sync);
            window.clearInterval(timer);
        };
    }, [count]);

    // FLIP: after the photos change slots, slide each one from where it was.
    useLayoutEffect(() => {
        const from = before.current;
        before.current = null;
        if (!from) return undefined;
        window.cancelAnimationFrame(animation.current);

        const moves = frames.current.map((frame, index) => {
            const picture = pictures.current[index];
            if (!frame || !picture || !from[index]) return null;
            frame.style.transform = "";
            picture.style.transform = "";
            const to = frame.getBoundingClientRect();
            if (!to.width || !to.height) return null;
            return { frame, picture, from: from[index], to, big: slotOf[index] === 0 };
        });

        const step = (now, start) => {
            const t = Math.min(1, (now - start) / SHUFFLE_MOVE);
            const e = easeInOut(t);
            for (const move of moves) {
                if (!move) continue;
                const { frame, picture, from: a, to: b } = move;
                const x = a.left + (b.left - a.left) * e;
                const y = a.top + (b.top - a.top) * e;
                const w = a.width + (b.width - a.width) * e;
                const h = a.height + (b.height - a.height) * e;
                const sx = w / b.width;
                const sy = h / b.height;
                const k = Math.max(sx, sy);
                frame.style.zIndex = t < 1 && move.big ? "1" : "";
                frame.style.transform =
                    t < 1 ? `translate(${x - b.left}px, ${y - b.top}px) scale(${sx}, ${sy})` : "";
                picture.style.transform = t < 1 ? `scale(${k / sx}, ${k / sy})` : "";
            }
            if (t < 1) animation.current = window.requestAnimationFrame((next) => step(next, start));
        };
        const start = performance.now();
        step(start, start);
        return () => window.cancelAnimationFrame(animation.current);
    }, [slotOf]);

    return (
        <div
            ref={gridRef}
            className="mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:gap-4 lg:grid-cols-4 lg:grid-rows-2"
        >
            {photos.map((photo, index) => {
                const slot = slotOf[index] ?? index;
                return (
                    <div
                        key={keyFor(photo, index)}
                        ref={(el) => {
                            frames.current[index] = el;
                        }}
                        style={{ order: slot }}
                        className={`relative h-full w-full origin-top-left overflow-hidden bg-slate-100 will-change-transform ${
                            SLOT_CLASSES[slot === 0 ? 0 : 1]
                        }`}
                    >
                        <img
                            ref={(el) => {
                                pictures.current[index] = el;
                            }}
                            src={resolveMedia(photo.image)}
                            alt={photo.imageAlt || ""}
                            loading="lazy"
                            decoding="async"
                            className="absolute inset-0 h-full w-full object-cover"
                        />
                    </div>
                );
            })}
        </div>
    );
}

function MembershipHero({ hero }) {
    return (
        <section className="relative overflow-hidden bg-white">
            <div className="mx-auto max-w-7xl px-5 pt-14 sm:px-8 sm:pt-20 lg:min-h-[860px] lg:px-10 lg:pt-28">
                <div className="max-w-xl lg:max-w-[540px] xl:max-w-[620px]">
                    {hero.eyebrow && (
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                            {hero.eyebrow}
                        </p>
                    )}
                    <h1 className="mt-5 text-[2.25rem] font-semibold leading-[1.04] tracking-[-0.035em] text-slate-950 text-balance sm:text-6xl lg:text-[2.625rem] xl:text-[3rem]">
                        <Headline title={hero.title} highlight={hero.highlight} highlightClassName={
                                // Keep a short second line on one line on computers; longer (e.g. Kiswahili) wraps.
                                String(hero.highlight || "").length <= 30 ? "lg:whitespace-nowrap" : undefined
                            }
                        />
                    </h1>
                    {hero.text && (
                        <p className="mt-6 text-lg leading-relaxed text-slate-600 text-pretty sm:text-xl">
                            {hero.text}
                        </p>
                    )}
                    <div className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-4">
                        {hero.primaryCta?.label && (
                            <a
                                href={hero.primaryCta.href}
                                className="inline-flex items-center gap-2 rounded-full bg-[#040D35] px-7 py-3.5 text-base font-semibold text-white transition-colors hover:bg-[#1A2563] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#040D35]"
                            >
                                {hero.primaryCta.label}
                            </a>
                        )}
                        {hero.secondaryCta?.label && (
                            <Link
                                href={hero.secondaryCta.href}
                                prefetch
                                className="rounded-sm text-base font-semibold text-slate-800 underline decoration-slate-300 underline-offset-[6px] transition-colors hover:text-[#040D35] hover:decoration-[#040D35] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#040D35]"
                            >
                                {hero.secondaryCta.label}
                            </Link>
                        )}
                    </div>
                </div>
            </div>

            <img
                src={memberBadge}
                alt="RAVU Member ID card hanging from a RAVU lanyard"
                width="447"
                height="990"
                fetchPriority="high"
                decoding="async"
                className="ravu-badge-sway pointer-events-none mt-10 ml-auto block h-[620px] w-auto select-none sm:h-[700px] lg:absolute lg:-top-20 lg:right-4 xl:right-20 2xl:right-28 lg:mt-0 lg:h-[820px]"
            />
        </section>
    );
}

/* ------------------------------------------------------------------
   "Who RAVU serves": two lanes and one meeting point. Member pills slide
   one way, partner pills the other, and RAVU sits between them. Each lane
   is the list twice in a row, moved by half its width, so it loops without
   a jump. Hover pauses a lane; off-screen sections pause (WebsiteLayout);
   with reduced motion the pills simply wrap and stand still.
------------------------------------------------------------------- */
const LANE_PHOTOS = {
    Motorbike: riderMarket,
    Car: familyCar,
    Bus: truckDriver,
    Wrench: repairShop,
};

function LanePill({ item }) {
    const Icon = iconFor(item.icon);
    const photo = LANE_PHOTOS[item.icon];
    return (
        <li className="ravu-lane-pill">
            {photo ? (
                <img src={photo} alt="" loading="lazy" decoding="async" />
            ) : (
                <span className="ravu-lane-icon"><Icon aria-hidden="true" /></span>
            )}
            {item.label}
        </li>
    );
}

function Lane({ items, dark = false }) {
    return (
        <div className={`ravu-lane ${dark ? "ravu-lane-dark" : ""}`}>
            <div className="ravu-lane-track">
                <ul className="ravu-lane-set">
                    {items.map((item, i) => <LanePill key={keyFor(item, i)} item={item} />)}
                </ul>
                <ul className="ravu-lane-set ravu-lane-copy" aria-hidden="true">
                    {items.map((item, i) => <LanePill key={keyFor(item, i)} item={item} />)}
                </ul>
            </div>
        </div>
    );
}

function ServesLanes({ groups, meeting }) {
    const [members, partners] = groups;
    return (
        <div className="mt-10 grid gap-4 sm:mt-12 sm:gap-[18px]">
            <p className="ravu-lane-label">{members.title}<i /></p>
            <Lane items={members.items} />
            <div className="flex items-center justify-center gap-3 py-1 sm:gap-4">
                <span aria-hidden="true" className="ravu-lane-dash ravu-lane-dash-in" />
                <span className="flex items-center gap-3 rounded-full bg-[#1d4ed8] py-2 pl-2 pr-5 text-sm font-semibold text-white shadow-[0_18px_30px_-16px_rgb(29_78_216/0.67)] sm:text-base">
                    <img src={logoImg} alt="" className="size-9 shrink-0 rounded-full bg-white sm:size-10" />
                    {meeting}
                </span>
                <span aria-hidden="true" className="ravu-lane-dash" />
            </div>
            <Lane items={partners.items} dark />
            <p className="ravu-lane-label ravu-lane-label-end"><i />{partners.title}</p>
        </div>
    );
}

/** Renders text with **bold** parts (used for the one sentence that matters most). */
function StrongText({ text }) {
    return String(text)
        .split(/(\*\*[^*]+\*\*)/)
        .map((part, index) =>
            part.startsWith("**") && part.endsWith("**") ? (
                <strong key={index} className="font-semibold text-[#040D35]">
                    {part.slice(2, -2)}
                </strong>
            ) : (
                part
            ),
        );
}

