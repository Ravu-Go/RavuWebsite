import WebsiteLayout from "../../Components/WebsiteLayout";
import ViewportVideo from "../../Components/ViewportVideo";
import headerVideo from "../../../imgs/AppHeader.mp4";
import headerVideoMobile from "../../../imgs/AppHeader-mobile.mp4";
import headerPoster from "../../../imgs/AppHeader.jpg";
import riderAvatar from "../../../imgs/Ravu Rider at the Bustling Market.jpg";
import {
    AudienceSection,
    MemberNetworkSection,
    StepsSection,
    StoreButtons,
} from "../../Components/sections";
import {
    Headline,
    keyFor,
    resolveMedia,
    useSiteContent,
} from "../../content";
import { iconFor } from "../../content/icons";
import { Link } from "@inertiajs/react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import {
    Layers3,
    MapPin,
    Store,
    UsersRound,
} from "lucide-react";

const ECOSYSTEM_POINT_ICONS = [UsersRound, Store, Layers3];
/* The road the rider travels, in a 1000x200 box. The stops sit under the
   points 15%, 50% and 85% of the way along it (16.5%, 50% and 83.5% across). */
const ECOSYSTEM_ROAD = "M20 60 C 220 60, 280 140, 500 140 S 780 60, 980 60";
const ECOSYSTEM_STOPS_X = ["16.5%", "50%", "83.5%"];

/**
 * "What is the RAVU ecosystem?" points as a road: a rider badge travels left
 * to right, the road fills blue behind it, and each stop lights up as the
 * rider reaches it, then it starts again (CSS only, about 10 s a loop). On
 * phones the road is hidden and the stops light up in a list. Off-screen the
 * loop pauses (WebsiteLayout); with reduced motion it rests at the end.
 */
function EcosystemRoad({ points, labels = [], avatarAlt }) {
    const stops = points.slice(0, 3);
    return (
        <div className="ravu-road relative mt-12 lg:mt-16">
            <svg role="img" aria-label={avatarAlt} viewBox="0 0 1000 200" className="hidden h-auto w-full overflow-visible lg:block">
                <path d={ECOSYSTEM_ROAD} stroke="#dfe6f1" strokeWidth="34" strokeLinecap="round" fill="none" />
                <path d={ECOSYSTEM_ROAD} stroke="#fff" strokeWidth="2.5" strokeDasharray="14 14" fill="none" />
                <path d={ECOSYSTEM_ROAD} pathLength="1" className="ravu-road-fill" stroke="#1d4ed8" strokeWidth="5" strokeLinecap="round" fill="none" />
                <g className="ravu-road-rider">
                    <defs>
                        <clipPath id="ravu-road-face">
                            <circle r="27" />
                        </clipPath>
                    </defs>
                    <circle r="38" fill="#1d4ed8" opacity="0.14" />
                    <circle r="31.5" fill="#1d4ed8" />
                    <circle r="29" fill="#fff" />
                    {/* A RAVU boda boda rider, cropped to face and shoulders */}
                    <image
                        href={riderAvatar}
                        x="-78"
                        y="-30"
                        width="142"
                        height="95"
                        preserveAspectRatio="xMidYMid slice"
                        clipPath="url(#ravu-road-face)"
                    >
                        <title>{avatarAlt}</title>
                    </image>
                </g>
            </svg>
            <ol className="relative grid gap-5 lg:mt-8 lg:block lg:h-56">
                {stops.map((point, index) => {
                    const Icon = ECOSYSTEM_POINT_ICONS[index] ?? Layers3;
                    return (
                        <li
                            key={keyFor(point, index)}
                            className={`ravu-road-stop ravu-road-stop-${index} grid grid-cols-[56px_1fr] items-start gap-x-4 lg:absolute lg:top-0 lg:flex lg:w-[30%] lg:-translate-x-1/2 lg:flex-col lg:items-center lg:text-center`}
                            style={{ "--x": ECOSYSTEM_STOPS_X[index] }}
                        >
                            <span className="ravu-road-tile row-span-2 grid size-14 place-items-center rounded-2xl border border-blue-100 bg-white text-[#1d4ed8]">
                                <Icon size={23} strokeWidth={1.7} aria-hidden="true" />
                            </span>
                            {labels[index] && (
                                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#1d4ed8] lg:mt-4">
                                    {labels[index]}
                                </span>
                            )}
                            <span className="ravu-road-text mt-1 max-w-[34ch] text-base leading-relaxed text-slate-700 text-pretty sm:text-lg lg:mt-2">
                                {point}
                            </span>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}

export default function Home() {
    const { seo, hero, ecosystem, features, steps, sides, appShowcase } =
        useSiteContent("home");
    const { memberNetwork } = useSiteContent("global");
    const reduceMotion = useReducedMotion();
    // App section: the phones drift a little against the scroll, for depth.
    const appRef = useRef(null);
    // Header video: pick the file in JavaScript (Safari can keep the phone cut from a
    // <source media> choice made before the window has its real width).
    const wideHeader = useWideHeader();
    const { scrollYProgress: appProgress } = useScroll({ target: appRef, offset: ["start end", "end start"] });
    const appDrift = useTransform(appProgress, [0, 1], reduceMotion ? [0, 0] : [36, -36]);
    const appTilt = useTransform(appProgress, [0, 1], reduceMotion ? [0, 0] : [-2.5, 1.5]);
    const rise = (delay) =>
        reduceMotion
            ? {}
            : {
                  initial: { opacity: 0, transform: "translateY(18px)" },
                  whileInView: { opacity: 1, transform: "translateY(0px)" },
                  viewport: { once: true, amount: 0.5 },
                  transition: { duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] },
              };

    return (
        <WebsiteLayout seo={seo}>
            {/* ---------------------------------------------------------- HERO */}
            <section className="relative overflow-hidden bg-white pt-14 pb-10 sm:pt-20 sm:pb-14 lg:pt-24 lg:pb-16">
                <div className="mx-auto max-w-7xl px-5 text-center sm:px-8">
                    {/* Eyebrow */}
                    {hero.eyebrow && (
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                            {hero.eyebrow}
                        </p>
                    )}

                    {/* Centered Headline */}
                    <h1 className="mx-auto mt-5 max-w-6xl text-[1.5rem] font-semibold leading-[1.1] tracking-[-0.02em] text-slate-950 text-balance sm:text-[2.125rem] lg:text-[2.25rem] xl:text-5xl">
                        <Headline title={hero.title} highlight={hero.highlight} />
                    </h1>

                    {/* Centered Subhead */}
                    <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-slate-600 text-pretty sm:text-xl">
                        {hero.text}
                    </p>

                    {/* Centered App Store Buttons */}
                    <div className="mt-10 flex justify-center">
                        <StoreButtons />
                    </div>

                    {/* Where RAVU is live (no stock avatars: they were placeholder faces) */}
                    {hero.socialProof && (
                        <p className="mx-auto mt-6 max-w-xs text-balance text-xs font-medium text-slate-600 sm:max-w-none">
                            <MapPin
                                size={14}
                                className="-mt-0.5 mr-1 inline text-[#040D35]"
                                aria-hidden="true"
                            />
                            {hero.socialProof}
                        </p>
                    )}
                </div>

                {/* Edge-to-Edge Full-Width Header Video */}
                <div className="relative mt-10 w-full sm:mt-14">
                    {/* Phones get a smaller centre cut of the same video: about a third of the pixels
                        to decode. From 640px the box has the video's own shape, so its size never
                        depends on when the video's details load. */}
                    <ViewportVideo
                        key={wideHeader ? "wide" : "phone"}
                        src={wideHeader ? headerVideo : headerVideoMobile}
                        poster={headerPoster}
                        className="h-[26rem] w-full object-cover select-none sm:aspect-[20/9] sm:h-auto sm:object-contain"
                    />
                </div>
            </section>

            {/* ------------------------------------------- 3 FEATURES STRIP */}
            <section className="border-t border-b border-slate-100 bg-white py-10 sm:py-14">
                <div className="mx-auto max-w-6xl px-5 sm:px-8">
                    <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-3 sm:divide-y-0 sm:divide-x sm:divide-slate-200/80">
                        {features.map((feature, index) => {
                            const Icon = iconFor(feature.icon);
                            return (
                                <div
                                    key={keyFor(feature, index)}
                                    className="flex items-center gap-4 py-4 sm:py-0 sm:px-6 first:pl-0 last:pr-0"
                                >
                                    <div className="flex h-6 w-6 shrink-0 items-center justify-center text-[#040D35]">
                                        <Icon
                                            size={20}
                                        />
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-slate-900">
                                            {feature.title}
                                        </p>
                                        <p className="mt-0.5 max-w-[210px] text-xs leading-relaxed text-slate-500">
                                            {feature.text}
                                        </p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* ------------------------------- WHAT IS THE RAVU ECOSYSTEM */}
            <section
                id="ecosystem"
                aria-labelledby="ecosystem-title"
                className="scroll-mt-20 border-t border-slate-100 bg-white py-16 sm:py-20 lg:py-24"
            >
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="mx-auto max-w-6xl text-center">
                        <h2
                            id="ecosystem-title"
                            className="text-3xl leading-tight font-semibold tracking-tight text-slate-950 text-balance sm:text-4xl"
                        >
                            <Headline
                                title={ecosystem.title}
                                highlight={ecosystem.highlight}
                                highlightClassName="text-slate-950"
                            />
                        </h2>
                        <div className="mx-auto mt-6 max-w-[68ch] space-y-4 text-base leading-relaxed text-slate-600 text-pretty sm:mt-8 sm:text-lg">
                            {ecosystem.text
                                .split(/\n\s*\n/)
                                .filter((paragraph) => paragraph.trim())
                                .map((paragraph, index) => (
                                    <p key={index}>{paragraph.trim()}</p>
                                ))}
                        </div>
                        {ecosystem.ctaLabel && ecosystem.ctaHref && (
                            <Link
                                href={ecosystem.ctaHref}
                                prefetch
                                className="mt-5 inline-flex min-h-11 items-center gap-2 text-base font-semibold text-[#00289A] underline decoration-transparent underline-offset-4 transition-colors hover:text-[#1864E8] hover:decoration-current focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1864E8]"
                            >
                                {ecosystem.ctaLabel}
                            </Link>
                        )}
                    </div>

                    {ecosystem.points?.length > 0 && (
                        <EcosystemRoad points={ecosystem.points} labels={ecosystem.pointLabels} avatarAlt={ecosystem.avatarAlt} />
                    )}
                </div>
            </section>

            {/* Members in the centre, then how it works and who it is for */}
            <div id="members"><MemberNetworkSection network={memberNetwork} /></div>

            <div id="steps"><StepsSection eyebrow={steps.eyebrow} title={steps.title} items={steps.items} /></div>

            <div id="who"><AudienceSection eyebrow={sides.eyebrow} title={sides.title} highlight={sides.highlight} rows={sides.rows} cards={sides.cards} /></div>

            {/* --------------------------------- THE RAVU APP (PHONE SCREENS) */}
            <section ref={appRef} className="overflow-hidden bg-white py-16 sm:py-24 lg:py-28">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
                        {/* Phone screens: slide in once, then float gently and drift with the scroll */}
                        <motion.div
                            className="relative lg:col-span-7"
                            initial={reduceMotion ? false : { opacity: 0, transform: "translateX(-60px) scale(0.94)" }}
                            whileInView={{ opacity: 1, transform: "translateX(0px) scale(1)" }}
                            viewport={{ once: true, amount: 0.35 }}
                            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                        >
                            <motion.div style={{ y: appDrift, rotate: appTilt }}>
                            <div className="ravu-app-float">
                            <img
                                src={resolveMedia(appShowcase.image)}
                                alt={appShowcase.imageAlt}
                                loading="lazy"
                                decoding="async"
                                className="mx-auto h-auto w-full max-w-2xl select-none drop-shadow-[0_30px_40px_rgba(15,23,42,0.18)] lg:max-w-none lg:w-[112%] lg:-ml-[6%]"
                            />
                            </div>
                            </motion.div>
                        </motion.div>

                        {/* Text & store badges */}
                        <div className="lg:col-span-5">
                            {appShowcase.eyebrow && (
                                <motion.p {...rise(0.1)} className="text-sm font-medium text-[#040D35]">
                                    {appShowcase.eyebrow}
                                </motion.p>
                            )}
                            <motion.h2 {...rise(0.2)} className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl lg:text-5xl lg:leading-[1.04]">
                                <Headline
                                    title={appShowcase.title}
                                    highlight={appShowcase.highlight}
                                />
                            </motion.h2>
                            <motion.p {...rise(0.35)} className="mt-5 max-w-md text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">
                                {appShowcase.text}
                            </motion.p>
                            <motion.div {...rise(0.5)} className="mt-8">
                                <StoreButtons />
                            </motion.div>
                        </div>
                    </div>
                </div>
            </section>

        </WebsiteLayout>
    );
}

/** True from 640px wide (Tailwind's sm), kept up to date as the window changes. */
function useWideHeader() {
    const query = "(min-width: 640px)";
    const [wide, setWide] = useState(() =>
        typeof window === "undefined" ? true : window.matchMedia(query).matches,
    );
    useEffect(() => {
        const list = window.matchMedia(query);
        const update = () => setWide(list.matches);
        update();
        list.addEventListener("change", update);
        return () => list.removeEventListener("change", update);
    }, []);
    return wide;
}
