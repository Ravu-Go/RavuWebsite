import WebsiteLayout from "../../Components/WebsiteLayout";
import ViewportVideo from "../../Components/ViewportVideo";
import headerVideo from "../../../imgs/Header.mp4";
import headerPoster from "../../../imgs/Header.jpg";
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
import { motion, useReducedMotion } from "framer-motion";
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
                    <h1 className="mx-auto mt-5 max-w-6xl text-[1.75rem] font-bold uppercase leading-[1.1] tracking-[-0.02em] text-slate-950 text-balance sm:text-[2.5rem] lg:whitespace-nowrap lg:text-[2.625rem] xl:text-5xl">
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
                    <ViewportVideo
                        src={headerVideo}
                        poster={headerPoster}
                        className="h-auto w-full object-contain select-none"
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
                                        <p className="text-sm font-bold text-slate-900">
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
                    <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-12">
                        <h2
                            id="ecosystem-title"
                            className="max-w-[15ch] text-4xl leading-[1.04] font-bold tracking-[-0.035em] text-slate-950 text-balance sm:text-5xl lg:col-span-6 lg:text-6xl"
                        >
                            <Headline
                                title={ecosystem.title}
                                highlight={ecosystem.highlight}
                                highlightClassName="text-slate-950"
                            />
                        </h2>
                        <div className="max-w-[42rem] lg:col-span-5 lg:col-start-8">
                            <p className="text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">
                                {ecosystem.text}
                            </p>
                            {ecosystem.ctaLabel && ecosystem.ctaHref && (
                                <Link
                                    href={ecosystem.ctaHref}
                                    prefetch
                                    className="mt-6 inline-flex min-h-11 items-center gap-2 text-base font-semibold text-[#00289A] underline decoration-transparent underline-offset-4 transition-colors hover:text-[#1864E8] hover:decoration-current focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1864E8]"
                                >
                                    {ecosystem.ctaLabel}
                                    <ArrowRight size={18} aria-hidden="true" />
                                </Link>
                            )}
                        </div>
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
                                    scaleY: reduceMotion ? 1 : 0,
                                }}
                                whileInView={{ scaleY: 1 }}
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
                                    scaleX: reduceMotion ? 1 : 0,
                                }}
                                whileInView={{ scaleX: 1 }}
                                viewport={{ once: true, amount: 0.6 }}
                                transition={{
                                    duration: reduceMotion ? 0 : 1.2,
                                    ease: [0.22, 1, 0.36, 1],
                                }}
                                className="absolute top-7 right-[16.667%] left-[16.667%] hidden h-px origin-left bg-[#1864E8] lg:block"
                            />
                            <ul className="relative grid gap-8 lg:grid-cols-3 lg:gap-0">
                                {ecosystem.points.map((point, index) => {
                                    const Icon =
                                        ECOSYSTEM_POINT_ICONS[index] ?? Layers3;

                                    return (
                                        <li
                                            key={keyFor(point, index)}
                                            className="flex items-start gap-5 lg:flex-col lg:items-center lg:px-8 lg:text-center"
                                        >
                                            <span className="relative z-10 flex size-14 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-white text-[#1864E8]">
                                                <Icon
                                                    size={23}
                                                    strokeWidth={1.7}
                                                    aria-hidden="true"
                                                />
                                            </span>
                                            <span className="max-w-[38ch] pt-1 text-base leading-relaxed text-slate-700 text-pretty sm:text-lg lg:mt-6 lg:pt-0">
                                                {point}
                                            </span>
                                        </li>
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

            <AudienceSection eyebrow={sides.eyebrow} title={sides.title} highlight={sides.highlight} cards={sides.cards} />

            {/* --------------------------------- THE RAVU APP (PHONE SCREENS) */}
            <section className="overflow-hidden bg-white py-16 sm:py-24 lg:py-28">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
                        {/* Phone screens: the larger half, bleeding slightly past the column */}
                        <div className="lg:col-span-7">
                            <img
                                src={resolveMedia(appShowcase.image)}
                                alt={appShowcase.imageAlt}
                                loading="lazy"
                                decoding="async"
                                className="mx-auto h-auto w-full max-w-2xl select-none drop-shadow-[0_30px_40px_rgba(15,23,42,0.18)] lg:max-w-none lg:w-[112%] lg:-ml-[6%]"
                            />
                        </div>

                        {/* Text & store badges */}
                        <div className="lg:col-span-5">
                            {appShowcase.eyebrow && (
                                <p className="text-sm font-medium text-[#040D35]">
                                    {appShowcase.eyebrow}
                                </p>
                            )}
                            <h2 className="mt-3 text-3xl font-bold tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl lg:text-5xl lg:leading-[1.04]">
                                <Headline
                                    title={appShowcase.title}
                                    highlight={appShowcase.highlight}
                                />
                            </h2>
                            <p className="mt-5 max-w-md text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">
                                {appShowcase.text}
                            </p>
                            <div className="mt-8">
                                <StoreButtons />
                            </div>
                        </div>
                    </div>
                </div>
            </section>

        </WebsiteLayout>
    );
}
