import WebsiteLayout from "../../Components/WebsiteLayout";
import CommunitySection from "../../Components/CommunitySection";
import StickyShowcase from "../../Components/StickyShowcase";
import { AppPromo, EcosystemSection, FeatureStrip, Hero } from "../../Components/sections";

import { Headline, keyFor, resolveMedia, useSiteContent } from "../../content";
import { iconFor } from "../../content/icons";

export default function HowItWorks() {
    const { seo, hero, features, steps, sides } = useSiteContent("howItWorks");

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
                media={resolveMedia(hero.image)}
                mediaAlt={hero.imageAlt}
            />

            {/* ------------------------------------------- 3 PILLARS STRIP */}
            <FeatureStrip items={features} />

            {/* --------------------------------------------------- THE STEPS */}
            <StickyShowcase
                eyebrow={steps.eyebrow}
                title={[steps.title, steps.highlight].filter(Boolean).join(" ")}
                description={steps.text}
                slides={steps.items.map((step, index) => ({
                    id: `step-${index}`,
                    tabLabel: `Step ${index + 1}`,
                    title: step.title,
                    description: step.text,
                    image: resolveMedia(step.image),
                    imageAlt: step.imageAlt,
                }))}
            />

            {/* ---------------------------------------------- MEMBERS AT CENTRE */}
            <section className="border-t border-slate-100 bg-white py-16 sm:py-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="mx-auto max-w-2xl text-center">
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                            {sides.eyebrow}
                        </p>
                        <h2 className="mt-4 text-3xl font-bold tracking-[-0.03em] text-slate-950 sm:text-4xl lg:leading-[1.06]">
                            <Headline
                                title={sides.title}
                                highlight={sides.highlight}
                            />
                        </h2>
                    </div>

                    <div className="mt-12 grid gap-6 lg:grid-cols-2">
                        {sides.cards.map((card, index) => {
                            const Icon = iconFor(card.icon);
                            return (
                                <div
                                    key={keyFor(card, index)}
                                    className="rounded-2xl border border-slate-200/80 bg-white p-7 shadow-2xs sm:p-8"
                                >
                                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EBF3FE] text-[#1864E8]">
                                        <Icon size={20} />
                                    </div>
                                    <h3 className="mt-5 text-xl font-bold text-slate-950">
                                        {card.title}
                                    </h3>
                                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                                        {card.text}
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            <EcosystemSection />

            <AppPromo />

            <CommunitySection />
        </WebsiteLayout>
    );
}
