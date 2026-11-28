import { Link } from "@inertiajs/react";
import { ArrowRight, Award, Check, Mail, MapPin } from "lucide-react";
import WebsiteLayout from "../../Components/WebsiteLayout";
import CommunitySection from "../../Components/CommunitySection";
import StickyShowcase from "../../Components/StickyShowcase";
import { AppPromo, EcosystemSection, FeatureStrip, Hero } from "../../Components/sections";
import {
    Headline,
    keyFor,
    resolveMedia,
    useSiteContent,
} from "../../content";
import { iconFor } from "../../content/icons";

export default function AboutRavu() {
    const { seo, hero, values, purpose, vision, leadership } =
        useSiteContent("about");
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

            {/* ------------------------------------------- 3 VALUES STRIP */}
            <FeatureStrip items={values} />

            {/* ------------------------------------------------------- PURPOSE */}
            <StickyShowcase
                eyebrow={purpose.eyebrow}
                title={[purpose.title, purpose.highlight].filter(Boolean).join(" ")}
                description={purpose.text}
                slides={purpose.cards.map((card, index) => ({
                    id: `purpose-${index}`,
                    tabLabel: card.title,
                    title: card.text,
                    image: resolveMedia(card.image),
                    imageAlt: card.imageAlt,
                }))}
            />

            {/* -------------------- LONG-TERM STRATEGIC VISION & LEADERSHIP */}
            <section className="border-t border-slate-100 bg-white py-16 sm:py-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="grid items-start gap-12 lg:grid-cols-12 lg:gap-16">
                        <div className="lg:col-span-6">
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#1864E8]">
                                {vision.eyebrow}
                            </p>
                            <h2 className="mt-4 text-3xl font-bold tracking-[-0.03em] text-slate-950 sm:text-4xl lg:leading-[1.06]">
                                <Headline
                                    title={vision.title}
                                    highlight={vision.highlight}
                                />
                            </h2>
                            <p className="mt-4 text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">
                                {vision.text}
                            </p>

                            <ul className="mt-6 space-y-3">
                                {vision.pillars.map((point, index) => (
                                    <li
                                        key={keyFor(point, index)}
                                        className="flex items-start gap-3 text-sm font-medium text-slate-700"
                                    >
                                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-[#1864E8]">
                                            <Check size={12} strokeWidth={3} />
                                        </span>
                                        <span>{point}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        {/* Founder & CEO Executive Perspective Card */}
                        <div className="lg:col-span-6">
                            <div className="rounded-3xl bg-[#050B17] p-8 text-white sm:p-10">
                                <span className="inline-flex items-center gap-2 text-sm font-medium text-sky-300">
                                    <Award size={13} />
                                    <span>{leadership.badge}</span>
                                </span>

                                <blockquote className="mt-6 space-y-4">
                                    {leadership.quotes.map((quote, index) => (
                                        <p
                                            key={keyFor(quote, index)}
                                            className={
                                                index === 0
                                                    ? "text-lg font-bold leading-snug text-white sm:text-xl"
                                                    : "text-sm leading-relaxed text-slate-300"
                                            }
                                        >
                                            &ldquo;{quote}&rdquo;
                                        </p>
                                    ))}
                                </blockquote>

                                <div className="mt-7 border-t border-white/10 pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div>
                                        <p className="text-base font-bold text-white">
                                            {leadership.name}
                                        </p>
                                        <p className="text-xs font-semibold text-sky-300">
                                            {leadership.role}
                                        </p>
                                        <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                                            <MapPin size={14} aria-hidden="true" />
                                            <span>{leadership.location}</span>
                                        </p>
                                        {leadership.email && (
                                            <p className="mt-1 flex items-center gap-1.5 text-xs">
                                                <Mail size={14} aria-hidden="true" className="text-slate-400" />
                                                <a
                                                    href={`mailto:${leadership.email}`}
                                                    className="text-sky-300 hover:underline"
                                                >
                                                    {leadership.email}
                                                </a>
                                            </p>
                                        )}
                                    </div>

                                    <Link
                                        href={leadership.cta.href}
                                        prefetch
                                        className="inline-flex items-center gap-2 rounded-xl bg-[#1864E8] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#0B3B8C] self-start sm:self-auto"
                                    >
                                        <span>{leadership.cta.label}</span>
                                        <ArrowRight size={14} />
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ---------------------------------------------------- ECOSYSTEM */}
            <EcosystemSection />

            <AppPromo />

            <CommunitySection />
        </WebsiteLayout>
    );
}
