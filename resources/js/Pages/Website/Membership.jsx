import { Link } from "@inertiajs/react";
import { ArrowRight, Check, UsersRound } from "lucide-react";
import WebsiteLayout from "../../Components/WebsiteLayout";
import CommunitySection from "../../Components/CommunitySection";
import StickyShowcase from "../../Components/StickyShowcase";
import { AppPromo, FeatureStrip, Hero } from "../../Components/sections";
import {
    Headline,
    keyFor,
    resolveMedia,
    toSlides,
    useSiteContent,
} from "../../content";
import { iconFor } from "../../content/icons";

export default function Membership() {
    const { seo, hero, features, slideshow, categories, meaning, journey, pilot } =
        useSiteContent("membership");
    const heroImage = resolveMedia(hero.image);

    return (
        <WebsiteLayout seo={seo}>
            {/* ---------------------------------------------------------- HERO */}
            <Hero
                eyebrow={hero.eyebrow}
                title={hero.title}
                highlight={hero.highlight}
                text={hero.text}
                primary={hero.primaryCta}
                secondary={hero.secondaryCta}
                media={heroImage}
                mediaAlt={hero.imageAlt}
            />

            {/* ------------------------------------------- 3 PILLARS STRIP */}
            <FeatureStrip items={features} />

            {/* -------------------------------------------------- MEMBERSHIP SLIDESHOW */}
            <StickyShowcase
                eyebrow={slideshow.eyebrow}
                title={[slideshow.title, slideshow.highlight].filter(Boolean).join(" ")}
                description={slideshow.description}
                slides={toSlides(slideshow.slides, "mem-slide")}
            />

            {/* -------------------------------------------------- WHO CAN JOIN */}
            <section className="bg-white py-16 sm:py-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="max-w-2xl">
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#1864E8]">
                            {categories.eyebrow}
                        </p>
                        <h2 className="mt-3 text-3xl font-bold tracking-[-0.03em] text-slate-950 sm:text-4xl lg:leading-[1.06]">
                            <Headline
                                title={categories.title}
                                highlight={categories.highlight}
                            />
                        </h2>
                        <p className="mt-4 text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">
                            {categories.text}
                        </p>
                    </div>

                    <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {categories.items.map((cat, index) => {
                            const Icon = iconFor(cat.icon);
                            return (
                                <div
                                    key={keyFor(cat, index)}
                                    className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs transition-all hover:border-slate-300 hover:shadow-md"
                                >
                                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EBF3FE] text-[#1864E8]">
                                        <Icon size={20} />
                                    </div>
                                    <h3 className="mt-5 text-base font-bold text-slate-950">
                                        {cat.title}
                                    </h3>
                                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                                        {cat.text}
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* -------------------------------------------------- WHAT IT MEANS */}
            <section className="border-t border-slate-100 bg-white py-16 sm:py-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
                        <div className="lg:col-span-6">
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                                {meaning.eyebrow}
                            </p>
                            <h2 className="mt-4 text-3xl font-bold tracking-[-0.03em] text-slate-950 sm:text-4xl lg:leading-[1.06]">
                                <Headline
                                    title={meaning.title}
                                    highlight={meaning.highlight}
                                />
                            </h2>
                            <p className="mt-4 text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">
                                {meaning.text}
                            </p>

                            <ul className="mt-6 space-y-3.5">
                                {meaning.items.map((item, index) => (
                                    <li
                                        key={keyFor(item, index)}
                                        className="flex items-start gap-3 text-sm text-slate-700"
                                    >
                                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EBF3FE] text-[#1864E8]">
                                            <Check size={12} strokeWidth={3} />
                                        </span>
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="grid gap-5 lg:col-span-6">
                            {meaning.cards.map((card, index) => {
                                const Icon = iconFor(card.icon);
                                return (
                                    <div
                                        key={keyFor(card, index)}
                                        className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs sm:p-7"
                                    >
                                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EBF3FE] text-[#1864E8]">
                                            <Icon size={20} />
                                        </div>
                                        <h3 className="mt-5 text-lg font-bold text-slate-950">
                                            {card.title}
                                        </h3>
                                        <p className="mt-2 text-sm leading-relaxed text-slate-600">
                                            {card.text}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </section>

            {/* -------------------------------------------------- MEMBER JOURNEY */}
            <section className="border-t border-slate-100 bg-slate-50/50 py-16 sm:py-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="mx-auto max-w-2xl text-center">
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                            {journey.eyebrow}
                        </p>
                        <h2 className="mt-4 text-3xl font-bold tracking-[-0.03em] text-slate-950 sm:text-4xl lg:leading-[1.06]">
                            <Headline
                                title={journey.title}
                                highlight={journey.highlight}
                            />
                        </h2>
                        <p className="mt-4 text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">
                            {journey.text}
                        </p>
                    </div>

                    <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {journey.steps.map((step, index) => (
                            <div
                                key={keyFor(step, index)}
                                className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs transition-all hover:border-slate-300 hover:shadow-md sm:p-7"
                            >
                                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#EBF3FE] text-xs font-bold text-[#1864E8]">
                                    {String(index + 1).padStart(2, "0")}
                                </span>
                                <h3 className="mt-5 text-base font-bold text-slate-950">
                                    {step.title}
                                </h3>
                                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                                    {step.text}
                                </p>
                            </div>
                        ))}
                    </div>

                    {/* Dar es Salaam Pilot Rollout Banner */}
                    <div className="mt-12 flex flex-col items-start justify-between gap-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs sm:flex-row sm:items-center sm:p-8">
                        <div className="flex items-start gap-4">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EBF3FE] text-[#1864E8]">
                                <UsersRound size={20} />
                            </div>
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-base font-bold text-slate-950">
                                        {pilot.title}
                                    </h3>
                                    <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                                        {pilot.badge}
                                    </span>
                                </div>
                                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
                                    {pilot.text}
                                </p>
                            </div>
                        </div>
                        <Link
                            href={pilot.cta.href}
                            prefetch
                            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-slate-950 px-5 py-2.5 text-xs font-bold text-white transition-all hover:bg-slate-800"
                        >
                            <span>{pilot.cta.label}</span>
                            <ArrowRight size={14} />
                        </Link>
                    </div>
                </div>
            </section>

            <AppPromo />

            <CommunitySection />
        </WebsiteLayout>
    );
}
