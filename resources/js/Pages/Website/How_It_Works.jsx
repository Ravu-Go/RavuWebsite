import WebsiteLayout from "../../Components/WebsiteLayout";
import CommunitySection from "../../Components/CommunitySection";
import { Link } from "@inertiajs/react";
import { ArrowRight } from "lucide-react";
import {
    AppPromo,
    Hero,
    MemberNetworkSection,
} from "../../Components/sections";

import { Headline, keyFor, resolveMedia, useSiteContent } from "../../content";
import { iconFor } from "../../content/icons";

export default function HowItWorks() {
    const { seo, hero, features, sides } = useSiteContent("howItWorks");
    const { memberNetwork } = useSiteContent("global");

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

            {/* --------------------------------------------- THREE SIMPLE STEPS */}
            <section className="border-t border-slate-100 bg-white py-16 sm:py-20">
                <div className="mx-auto max-w-6xl px-5 sm:px-8">
                    <h2 className="text-3xl font-bold tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl">
                        Three simple steps.
                    </h2>
                    <ol className="mt-10 grid gap-8 sm:grid-cols-3 sm:gap-10">
                        {features.map((feature, index) => {
                            return (
                                <li key={keyFor(feature, index)}>
                                    <span className="text-sm font-bold tabular-nums text-[#1864E8]">
                                        {index + 1}
                                    </span>
                                    <h3 className="mt-3 text-lg font-bold text-slate-950">
                                        {feature.title}
                                    </h3>
                                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                                        {feature.text}
                                    </p>
                                </li>
                            );
                        })}
                    </ol>
                </div>
            </section>

            <MemberNetworkSection network={memberNetwork} />

            {/* ----------------------------------------------- WHO RAVU SERVES */}
            <section className="bg-[#F6F8FB] py-16 sm:py-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="max-w-2xl">
                        <h2 className="text-3xl font-bold tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl lg:leading-[1.06]">
                            <Headline
                                title={sides.title}
                                highlight={sides.highlight}
                            />
                        </h2>
                    </div>

                    <div className="mt-8 grid gap-5 lg:grid-cols-2">
                        {sides.cards.map((card, index) => {
                            const Icon = iconFor(card.icon);
                            return (
                                <div
                                    key={keyFor(card, index)}
                                    className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-7"
                                >
                                    <div className="flex h-6 w-6 shrink-0 items-center justify-center text-[#040D35]">
                                        <Icon size={20} />
                                    </div>
                                    <h3 className="mt-4 text-lg font-bold text-slate-950">
                                        {card.title}
                                    </h3>
                                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                                        {card.text}
                                    </p>
                                    <Link
                                        href={card.ctaHref}
                                        prefetch
                                        className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#00289A] underline decoration-transparent underline-offset-4 transition-colors hover:text-[#1864E8] hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1864E8] motion-reduce:transition-none"
                                    >
                                        {card.ctaLabel}
                                        <ArrowRight
                                            size={16}
                                            aria-hidden="true"
                                        />
                                    </Link>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            <AppPromo />

            <CommunitySection />
        </WebsiteLayout>
    );
}
