import { Link } from "@inertiajs/react";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import WebsiteLayout from "../../Components/WebsiteLayout";
import CommunitySection from "../../Components/CommunitySection";
import StickyShowcase from "../../Components/StickyShowcase";
import { AppPromo, FeatureStrip, Hero, StoreButtons } from "../../Components/sections";
import {
    Headline,
    keyFor,
    resolveMedia,
    toSlides,
    useSiteContent,
} from "../../content";

export default function ForRiders() {
    const { seo, hero, features, slideshow, app, journey } =
        useSiteContent("forRiders");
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

            {/* ------------------------------------------- 3 FEATURES STRIP */}
            <FeatureStrip items={features} />

            {/* ------------------------------------------- RIDER SLIDESHOW */}
            <StickyShowcase
                eyebrow={slideshow.eyebrow}
                title={[slideshow.title, slideshow.highlight].filter(Boolean).join(" ")}
                description={slideshow.description}
                slides={toSlides(slideshow.slides, "rider-slide")}
            />

            {/* ------------------------------------------- APP IS THE FRONT DOOR */}
            <section className="bg-white py-16 sm:py-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
                        <div className="lg:col-span-6">
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                                {app.eyebrow}
                            </p>
                            <h2 className="mt-4 text-3xl font-bold tracking-[-0.03em] text-slate-950 sm:text-4xl lg:leading-[1.06]">
                                <Headline
                                    title={app.title}
                                    highlight={app.highlight}
                                />
                            </h2>
                            <p className="mt-4 text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">
                                {app.text}
                            </p>
                            <div className="mt-8 flex flex-wrap items-center gap-3.5">
                                <Link
                                    href={app.primaryCta.href}
                                    prefetch
                                    className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-6 py-3 text-xs font-bold text-white shadow-xs transition-all hover:bg-slate-800 sm:text-sm"
                                >
                                    <span>{app.primaryCta.label}</span>
                                    <ArrowRight size={15} />
                                </Link>
                                <Link
                                    href={app.secondaryCta.href}
                                    prefetch
                                    className="inline-flex items-center rounded-full border border-slate-200 bg-white px-6 py-3 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-950 sm:text-sm"
                                >
                                    {app.secondaryCta.label}
                                </Link>
                            </div>
                        </div>

                        <div className="lg:col-span-6">
                            <div className="rounded-3xl border border-slate-200/80 bg-slate-50/70 p-7 sm:p-9">
                                <div className="inline-flex items-center gap-2 rounded-full bg-[#EBF3FE] px-3.5 py-1.5 text-xs font-bold text-[#1864E8]">
                                    <ShieldCheck size={15} />
                                    <span>{app.listTitle}</span>
                                </div>

                                <ul className="mt-6 space-y-4">
                                    {app.items.map((item, index) => (
                                        <li
                                            key={keyFor(item, index)}
                                            className="flex items-start gap-3.5 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-2xs"
                                        >
                                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EBF3FE] text-[#1864E8]">
                                                <Check
                                                    size={12}
                                                    strokeWidth={3}
                                                />
                                            </span>
                                            <span className="text-sm font-medium text-slate-800">
                                                {item}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* -------------------------------------------------- RIDER JOURNEY */}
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
                    </div>

                    <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                        {journey.steps.map((step, index) => (
                            <div
                                key={keyFor(step, index)}
                                className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs transition-all hover:border-slate-300 hover:shadow-md"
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
                </div>
            </section>

            <AppPromo />

            <CommunitySection />
        </WebsiteLayout>
    );
}
