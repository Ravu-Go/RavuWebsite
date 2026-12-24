import { useEffect, useLayoutEffect, useRef, useState } from "react";
import WebsiteLayout from "../../Components/WebsiteLayout";
import { Link } from "@inertiajs/react";
import { ArrowRight } from "lucide-react";
import { AppPromo, FeatureStrip, MarqueeRow } from "../../Components/sections";
import memberBadge from "../../../imgs/ravuMemberBadge.png";
import ravuMarkWhite from "../../../imgs/ravuMarkWhite.png";
import ravuWordWhite from "../../../imgs/ravuWordWhite.png";
import phoneFlat from "../../../imgs/ravuPhoneFlat.png";
import phoneGlow from "../../../imgs/ravuPhoneGlow.png";
import memberFace from "../../../imgs/ravuMemberFace.jpg";
import cardBack from "../../../imgs/ravuCardBack.jpg";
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
            <section className="border-t border-slate-100 bg-[#F8FAFC] py-16 [contain:layout_paint] sm:py-24">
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
                    {categories.groups?.length === 2 && <RavuTree groups={categories.groups} />}
                    {categories.together && (
                        <p className="mx-auto mt-10 max-w-2xl text-center text-[15px] text-slate-600 text-pretty">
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
            <section className="overflow-hidden border-t border-slate-100 bg-slate-50/50 py-16 [contain:layout_paint] sm:py-24">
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

                    <JourneyDeck steps={journey.steps} />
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
                                <ArrowRight size={18} aria-hidden="true" />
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
   "Who RAVU serves" tree: the RAVU mark in the middle, members on the
   left, partners on the right, joined by curved lines drawn from the
   real positions of each pill. Small dots travel members -> RAVU and
   RAVU -> partners. Phone: members, RAVU, partners stacked.
------------------------------------------------------------------- */
function TreeNode({ item, dark }) {
    const Icon = iconFor(item.icon);
    return (
        <li
            data-tree-node
            className={`flex items-center gap-2.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium shadow-[0_6px_18px_-14px_rgb(4_16_53/0.4)] transition-transform hover:-translate-y-0.5 lg:px-4 lg:py-2.5 lg:text-sm ${
                dark ? "border-[#040D35] bg-[#040D35] text-white" : "border-slate-200 bg-white text-slate-900 hover:border-[#040D35]"
            }`}
        >
            <Icon size={16} className="shrink-0" aria-hidden="true" />
            {item.label}
        </li>
    );
}

function RavuTree({ groups }) {
    const [members, partners] = groups;
    const treeRef = useRef(null);
    const coreRef = useRef(null);
    const [wires, setWires] = useState([]);
    const [reduced, setReduced] = useState(false);

    useEffect(() => {
        const media = window.matchMedia("(prefers-reduced-motion: reduce)");
        const syncMotion = () => setReduced(media.matches);
        syncMotion();
        media.addEventListener?.("change", syncMotion);

        const draw = () => {
            const tree = treeRef.current;
            const core = coreRef.current;
            if (!tree || !core) return;
            const R = tree.getBoundingClientRect();
            const h = core.getBoundingClientRect();
            const cx = h.left + h.width / 2 - R.left;
            const cy = h.top + h.height / 2 - R.top;
            const rad = h.width / 2;
            const stacked = window.innerWidth < 1024;
            const next = [];
            if (stacked) {
                // Phone and tablet: one straight line in (members -> RAVU) and one out (RAVU -> partners)
                const membersList = tree.querySelector("[data-side='members'] ul").getBoundingClientRect();
                const partnersSide = tree.querySelector("[data-side='partners']").getBoundingClientRect();
                const top = membersList.bottom - R.top + 6;
                const bottom = partnersSide.top - R.top - 6;
                next.push({ d: `M${cx},${top} L${cx},${cy - rad}`, fromMembers: true, index: 0 });
                next.push({ d: `M${cx},${bottom} L${cx},${cy + rad}`, fromMembers: false, index: 1 });
                setWires(next);
                return;
            }
            tree.querySelectorAll("[data-tree-node]").forEach((node, index) => {
                const b = node.getBoundingClientRect();
                const fromMembers = Boolean(node.closest("[data-side='members']"));
                const y = b.top + b.height / 2 - R.top;
                const x = fromMembers ? b.right - R.left : b.left - R.left;
                const ex = fromMembers ? cx - rad : cx + rad;
                const ey = cy + (y - cy) * 0.25;
                const mx = (x + ex) / 2;
                next.push({ d: `M${x},${y} C${mx},${y} ${mx},${ey} ${ex},${ey}`, fromMembers, index });
            });
            setWires(next);
        };

        let frame = 0;
        const schedule = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(draw);
        };
        schedule();
        const observer = new ResizeObserver(schedule);
        if (treeRef.current) observer.observe(treeRef.current);
        document.fonts?.ready.then(schedule);
        // The moving dots are SVG animations: pause them while the tree is off-screen.
        const visibility = new IntersectionObserver(([entry]) => {
            const svg = treeRef.current?.querySelector("svg");
            if (!svg?.pauseAnimations) return;
            if (entry.isIntersecting) svg.unpauseAnimations();
            else svg.pauseAnimations();
        });
        if (treeRef.current) visibility.observe(treeRef.current);
        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
            visibility.disconnect();
            media.removeEventListener?.("change", syncMotion);
        };
    }, [groups]);

    const Tag = ({ children, dark }) => (
        <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${dark ? "bg-[#040D35] text-white" : "bg-[#EEF2FF] text-[#040D35]"}`}>
            {children}
        </span>
    );

    return (
        <div
            ref={treeRef}
            className="relative mt-12 grid justify-items-center gap-7 lg:mt-14 lg:grid-cols-[1fr_210px_1fr] lg:items-center lg:gap-10"
        >
            <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
                {wires.map((w) => (
                    <path key={`w${w.index}`} d={w.d} fill="none" stroke="#CBD5E1" strokeWidth="1.5" />
                ))}
                {!reduced &&
                    wires.map((w) => (
                        <circle key={`d${w.index}`} r="3.5" fill="#1D4ED8">
                            <animateMotion
                                dur={`${2.6 + (w.index % 4) * 0.35}s`}
                                begin={`${w.index * 0.3}s`}
                                repeatCount="indefinite"
                                path={w.d}
                                {...(w.fromMembers ? {} : { keyPoints: "1;0", keyTimes: "0;1", calcMode: "linear" })}
                            />
                        </circle>
                    ))}
            </svg>

            <div data-side="members" className="relative z-[1] flex flex-col items-center gap-3.5 lg:items-end">
                <Tag>{members.title}</Tag>
                <ul className="flex flex-wrap justify-center gap-2 lg:flex-col lg:items-end lg:gap-3">
                    {members.items.map((item, i) => <TreeNode key={keyFor(item, i)} item={item} />)}
                </ul>
            </div>

            <div className="relative z-[1] grid h-[190px] w-[190px] place-items-center lg:h-[210px] lg:w-[210px]">
                <span aria-hidden="true" className="ravu-hub-ring absolute inset-0 rounded-full border-[1.5px] border-[#040D35]/15" />
                <span aria-hidden="true" className="ravu-hub-ring ravu-hub-ring-late absolute inset-0 rounded-full border-[1.5px] border-[#040D35]/15" />
                <div
                    ref={coreRef}
                    className="flex h-[140px] w-[140px] flex-col items-center justify-center gap-2.5 rounded-full bg-[#040D35] shadow-[0_24px_60px_-24px_rgb(4_13_53/0.67)] lg:h-[150px] lg:w-[150px]"
                >
                    <img src={ravuMarkWhite} alt="" className="h-10 w-auto lg:h-12" />
                    <img src={ravuWordWhite} alt="RAVU" className="h-4 w-auto lg:h-5" />
                </div>
            </div>

            <div data-side="partners" className="relative z-[1] flex flex-col items-center gap-3.5 lg:items-start">
                <Tag dark>{partners.title}</Tag>
                <ul className="flex flex-wrap justify-center gap-2 lg:flex-col lg:items-start lg:gap-3">
                    {partners.items.map((item, i) => <TreeNode key={keyFor(item, i)} item={item} dark />)}
                </ul>
            </div>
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

/**
 * How to join: the steps are playing cards. They start face down as a RAVU
 * deck lying on the table; when the section comes into view they deal
 * themselves out, turning face up, and when it leaves they gather back into
 * the deck. Only transforms and opacity change. Reduced motion: laid out.
 */
const CARD_SUITS = [
    ["\u2660", "text-[#111827]"],
    ["\u2665", "text-[#c0262d]"],
    ["\u2663", "text-[#111827]"],
    ["\u2666", "text-[#c0262d]"],
];
const CARD_TILT = [[-2.4, 4], [1.6, -3], [-1.1, 6], [2.1, -2], [-1.7, 3], [1.2, -4]];
const DECK_EXTRA = 22;
const DECK_TURN = -78;
const DECK_STEP = 1.8;
// Tiny fixed offsets so the edges look hand-stacked, not machine-perfect.
const DECK_JITTER = [0.4, -0.6, 0.2, 0.7, -0.3, 0.5, -0.7, 0.1, 0.6, -0.4, 0.3, -0.5, 0.7, -0.2, 0.4, -0.6, 0.2, 0.5, -0.3, 0.6, -0.1, 0.3, -0.5, 0.4, -0.2, 0.6, -0.4, 0.2];

function JourneyDeck({ steps }) {
    const tableRef = useRef(null);
    const slotRefs = useRef([]);
    const cardRefs = useRef([]);
    const extraRefs = useRef([]);
    const shadowRefs = useRef([]);
    const groundRef = useRef(null);
    const count = steps.length;

    useEffect(() => {
        const table = tableRef.current;
        if (!table) return;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const clamp = (v) => Math.max(0, Math.min(1, v));
        const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
        const lerp = (a, b, t) => a + (b - a) * t;
        let geo = [];
        let deck = { x: 0, y: 0 };
        let cur = 0;
        let target = 0;
        let frame = 0;
        let last = 0;

        const measure = () => {
            const box = table.getBoundingClientRect();
            geo = slotRefs.current.map((el) => {
                const r = el.getBoundingClientRect();
                return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
            });
            if (!geo.length) return;
            [...cardRefs.current, ...extraRefs.current].forEach((el) => {
                if (!el) return;
                el.style.width = `${geo[0].w}px`;
                el.style.height = `${geo[0].h}px`;
            });
            deck = { x: (box.width - geo[0].w) / 2, y: (box.height - geo[0].h) / 2 };
            table.style.setProperty("--card-w", `${geo[0].w}px`);
            table.style.setProperty("--card-h", `${geo[0].h}px`);
        };

        // depth 0 is the top card; deeper cards sit lower, so their edges show at the front.
        const deckTransform = (depth) =>
            `translate(${deck.x + DECK_JITTER[depth % DECK_JITTER.length]}px, ${deck.y + depth * DECK_STEP}px) perspective(1200px) rotateX(58deg) rotateZ(${DECK_TURN + DECK_JITTER[(depth + 3) % DECK_JITTER.length] * 0.4}deg) rotateY(180deg)`;

        // A real deal: each card slides off the top of the deck, is thrown in an
        // arc to its place (turning face up on the way), skids a little and
        // settles. The next card leaves before the last one lands.
        // Slow and smooth: the whole deck rests in view first, then the cards
        // are dealt one by one, unhurried, so the stack is seen before it unfolds.
        const HOLD = 1200;
        const STAGGER = 480;
        const FLIGHT = 1250;
        const total = HOLD + (count - 1) * STAGGER + FLIGHT;
        const outCubic = (t) => 1 - Math.pow(1 - t, 3);
        const render = (elapsed) => {
            const lastOut = clamp((elapsed - HOLD - (count - 1) * STAGGER) / (FLIGHT * 0.3));
            if (groundRef.current) {
                groundRef.current.style.transform = `translate(${deck.x}px, ${deck.y + (count + DECK_EXTRA) * DECK_STEP + 6}px) perspective(1200px) rotateX(58deg) rotateZ(${DECK_TURN}deg) scale(1.08)`;
                groundRef.current.style.opacity = 1 - lastOut;
            }
            extraRefs.current.forEach((el, j) => {
                if (!el) return;
                el.style.transform = deckTransform(count + j);
                el.style.opacity = 1 - lastOut;
                el.style.zIndex = 50 - count - j;
            });
            cardRefs.current.forEach((el, i) => {
                const shadow = shadowRefs.current[i];
                if (!el || !geo[i]) return;
                const t = clamp((elapsed - HOLD - i * STAGGER) / FLIGHT);
                const k = count - 1 - i;
                const [tilt, nudge] = CARD_TILT[i % CARD_TILT.length];
                const slide = outCubic(clamp(t / 0.16));
                const u = clamp((t - 0.16) / 0.84);
                const go = outCubic(u);
                const startX = deck.x + DECK_JITTER[i % DECK_JITTER.length] + slide * 26;
                const startY = deck.y + i * DECK_STEP - slide * 4;
                const endX = geo[i].x;
                const endY = geo[i].y + nudge;
                const skidT = clamp((u - 0.8) / 0.2);
                const skid = Math.sin(Math.PI * skidT) * 3;
                const dist = Math.hypot(endX - startX, endY - startY) || 1;
                const lift = Math.sin(Math.PI * clamp(u / 0.86)) * 70;
                const x = lerp(startX, endX, go) + ((endX - startX) / dist) * skid;
                const y = lerp(startY, endY, go) + ((endY - startY) / dist) * skid - lift;
                const rx = lerp(58, 0, ease(clamp(u / 0.85)));
                const ry = lerp(180, 0, ease(clamp((u - 0.12) / 0.58)));
                const rz = lerp(DECK_TURN, tilt, go) + Math.sign(tilt) * skid * 0.5;
                const scale = 1 + (lift / 70) * 0.07;
                el.style.transform = `translate(${x}px, ${y}px) perspective(1200px) rotateX(${rx}deg) rotateZ(${rz}deg) rotateY(${ry}deg) scale(${scale})`;
                el.style.zIndex = t > 0 && t < 1 ? 100 : t >= 1 ? 1 : 60 - i;
                if (shadow) {
                    const air = lift / 70;
                    shadow.style.transform = `translate(${x + air * 10}px, ${y + lift + 8 + air * 18}px) rotate(${rz}deg) scale(${1 + air * 0.22})`;
                    shadow.style.opacity = t > 0 && t < 1 ? 0.15 + air * 0.35 : 0;
                }
            });
        };

        const tick = (ts) => {
            const dt = last ? Math.min(ts - last, 50) : 16;
            last = ts;
            cur = target > cur ? Math.min(target, cur + dt) : Math.max(target, cur - dt * (total / 1500));
            render(cur);
            if (cur !== target) frame = requestAnimationFrame(tick);
            else { frame = 0; last = 0; }
        };
        const go = (value) => {
            target = value * total;
            if (reduced) return;
            if (!frame) { last = 0; frame = requestAnimationFrame(tick); }
        };

        if (reduced) cur = target = total;
        measure();
        render(cur);
        table.dataset.ready = "true";
        const sizes = new ResizeObserver(() => { measure(); render(cur); });
        sizes.observe(table);
        const view = new IntersectionObserver(
            ([entry]) => {
                if (entry.intersectionRatio >= 0.6) go(1);
                else if (!entry.isIntersecting) go(0);
            },
            { threshold: [0, 0.6, 0.8] },
        );
        view.observe(table);
        return () => {
            cancelAnimationFrame(frame);
            sizes.disconnect();
            view.disconnect();
        };
    }, [count]);

    const back = <div className="ravu-card-face ravu-card-back" style={{ backgroundImage: `url(${cardBack})` }} />;

    return (
        <div ref={tableRef} className="ravu-card-table relative mx-auto mt-12 max-w-[780px] sm:mt-14">
            <ol className="grid grid-cols-2 gap-x-4 gap-y-[18px] sm:grid-cols-3 sm:gap-6 lg:gap-x-8 lg:gap-y-7">
                {steps.map((step, index) => (
                    <li key={keyFor(step, index)} ref={(el) => (slotRefs.current[index] = el)} className="ravu-card-slot aspect-[5/7]">
                        <span className="sr-only">{`${index + 1}. ${step.title}: ${step.text}`}</span>
                    </li>
                ))}
            </ol>
            <div ref={groundRef} className="ravu-card-ground" aria-hidden="true" />
            {steps.map((step, index) => (
                <div key={`shadow-${keyFor(step, index)}`} ref={(el) => (shadowRefs.current[index] = el)} className="ravu-card-shadow" aria-hidden="true" />
            ))}
            {Array.from({ length: DECK_EXTRA }, (_, j) => (
                <div key={`deck-${j}`} ref={(el) => (extraRefs.current[j] = el)} className="ravu-card ravu-card-pile" style={{ "--edge": `${92 - Math.round((j / DECK_EXTRA) * 14)}%` }} aria-hidden="true">
                    {back}
                </div>
            ))}
            {steps.map((step, index) => {
                const number = String(index + 1).padStart(2, "0");
                const [suit, colour] = CARD_SUITS[index % CARD_SUITS.length];
                const corner = (
                    <>
                        {number}
                        <i>{suit}</i>
                    </>
                );
                return (
                    <div key={keyFor(step, index)} ref={(el) => (cardRefs.current[index] = el)} className="ravu-card" aria-hidden="true">
                        <div className="ravu-card-face ravu-card-front">
                            <div className={`ravu-card-corner ${colour}`}>{corner}</div>
                            <div className="ravu-card-middle">
                                <div className={`ravu-card-pip ${colour}`}>{suit}</div>
                                <h3>{step.title}</h3>
                                <p>{step.text}</p>
                            </div>
                            <div className={`ravu-card-corner ravu-card-corner-end ${colour}`}>{corner}</div>
                        </div>
                        {back}
                    </div>
                );
            })}
        </div>
    );
}
