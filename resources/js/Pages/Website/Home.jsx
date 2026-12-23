import WebsiteLayout from "../../Components/WebsiteLayout";
import ViewportVideo from "../../Components/ViewportVideo";
import headerVideo from "../../../imgs/AppHeader.mp4";
import headerVideoMobile from "../../../imgs/AppHeader-mobile.mp4";
import headerPoster from "../../../imgs/AppHeader.jpg";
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
    ArrowRight,
    Layers3,
    MapPin,
    Store,
    UsersRound,
} from "lucide-react";

const ECOSYSTEM_POINT_ICONS = [UsersRound, Store, Layers3];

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
                    <h1 className="mx-auto mt-5 max-w-6xl text-[1.75rem] font-semibold leading-[1.1] tracking-[-0.02em] text-slate-950 text-balance sm:text-[2.5rem] lg:text-[2.625rem] xl:text-5xl">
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
                            className="font-serif text-3xl leading-tight font-semibold text-slate-950 text-balance sm:text-4xl"
                        >
                            <Headline
                                title={ecosystem.title}
                                highlight={ecosystem.highlight}
                                highlightClassName="text-slate-950"
                            />
                        </h2>
                        <p className="mx-auto mt-8 max-w-[68ch] font-serif text-xl leading-[1.55] text-slate-700 text-pretty sm:mt-12 sm:text-2xl lg:mt-16 lg:text-[2rem]">
                            {ecosystem.text}
                        </p>
                        {ecosystem.ctaLabel && ecosystem.ctaHref && (
                            <Link
                                href={ecosystem.ctaHref}
                                prefetch
                                className="mt-5 inline-flex min-h-11 items-center gap-2 text-base font-semibold text-[#00289A] underline decoration-transparent underline-offset-4 transition-colors hover:text-[#1864E8] hover:decoration-current focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1864E8]"
                            >
                                {ecosystem.ctaLabel}
                                <ArrowRight size={18} aria-hidden="true" />
                            </Link>
                        )}
                    </div>

                    {ecosystem.points?.length > 0 && (
                        <div className="relative mt-14">
                            <div
                                aria-hidden="true"
                                className="absolute inset-y-7 left-7 w-px bg-slate-200 lg:hidden"
                            />
                            <motion.div
                                aria-hidden="true"
                                data-ecosystem-track="mobile"
                                initial={{
                                    transform: reduceMotion ? "scaleY(1)" : "scaleY(0)",
                                }}
                                whileInView={{ transform: "scaleY(1)" }}
                                viewport={{ once: true, amount: 0.6 }}
                                transition={{
                                    duration: reduceMotion ? 0 : 1.2,
                                    ease: [0.22, 1, 0.36, 1],
                                }}
                                className="absolute inset-y-7 left-7 w-px origin-top bg-[#1864E8] lg:hidden"
                            />
                            <div
                                aria-hidden="true"
                                className="absolute top-7 right-[16.667%] left-[16.667%] hidden h-px bg-slate-200 lg:block"
                            />
                            <motion.div
                                aria-hidden="true"
                                data-ecosystem-track="desktop"
                                initial={{
                                    transform: reduceMotion ? "scaleX(1)" : "scaleX(0)",
                                }}
                                whileInView={{ transform: "scaleX(1)" }}
                                viewport={{ once: true, amount: 0.6 }}
                                transition={{
                                    duration: reduceMotion ? 0 : 1.2,
                                    ease: [0.22, 1, 0.36, 1],
                                }}
                                className="absolute top-7 right-[16.667%] left-[16.667%] hidden h-px origin-left bg-[#1864E8] lg:block"
                            />
                            {/* A soft light that keeps travelling along the line once it is drawn */}
                            {!reduceMotion && (
                                <>
                                    <div aria-hidden="true" className="pointer-events-none absolute top-7 right-[16.667%] left-[16.667%] hidden h-0 lg:block">
                                        <span className="ravu-flow-x absolute inset-0">
                                            <span className="absolute right-0 top-0 size-2.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1864E8] shadow-[0_0_0_6px_rgba(24,100,232,0.15),0_0_18px_4px_rgba(24,100,232,0.45)]" />
                                        </span>
                                    </div>
                                    <div aria-hidden="true" className="pointer-events-none absolute inset-y-7 left-7 w-0 lg:hidden">
                                        <span className="ravu-flow-y absolute inset-0">
                                            <span className="absolute bottom-0 left-0 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-[#1864E8] shadow-[0_0_0_6px_rgba(24,100,232,0.15),0_0_18px_4px_rgba(24,100,232,0.45)]" />
                                        </span>
                                    </div>
                                </>
                            )}
                            <ul className="relative grid gap-8 lg:grid-cols-3 lg:gap-0">
                                {ecosystem.points.map((point, index) => {
                                    const Icon =
                                        ECOSYSTEM_POINT_ICONS[index] ?? Layers3;

                                    return (
                                        <motion.li
                                            key={keyFor(point, index)}
                                            initial={reduceMotion ? false : { opacity: 0, transform: "translateY(14px)" }}
                                            whileInView={{ opacity: 1, transform: "translateY(0px)" }}
                                            viewport={{ once: true, amount: 0.6 }}
                                            transition={{ duration: 0.5, delay: reduceMotion ? 0 : 0.15 + index * 0.45, ease: [0.22, 1, 0.36, 1] }}
                                            className="flex items-start gap-5 lg:flex-col lg:items-center lg:px-8 lg:text-center"
                                        >
                                            <span className="relative z-10 flex size-14 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-white text-[#1864E8]">
                                                {!reduceMotion && (
                                                    <span
                                                        aria-hidden="true"
                                                        className="ravu-flow-ping absolute inset-0 rounded-full border-2 border-[#1864E8]"
                                                        style={{ animationDelay: `${1.4 + index * 1.8}s` }}
                                                    />
                                                )}
                                                <Icon
                                                    size={23}
                                                    strokeWidth={1.7}
                                                    aria-hidden="true"
                                                />
                                            </span>
                                            <span className="max-w-[38ch] pt-1 text-base leading-relaxed text-slate-700 text-pretty sm:text-lg lg:mt-6 lg:pt-0 lg:text-xl">
                                                {point}
                                            </span>
                                        </motion.li>
                                    );
                                })}
                            </ul>
                        </div>
                    )}
                </div>
            </section>

            {/* Members in the centre, then how it works and who it is for */}
            <MemberNetworkSection network={memberNetwork} />

            <StepsSection eyebrow={steps.eyebrow} title={steps.title} items={steps.items} />

            <AudienceSection eyebrow={sides.eyebrow} title={sides.title} highlight={sides.highlight} rows={sides.rows} cards={sides.cards} />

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
