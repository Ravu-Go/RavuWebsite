import { Check } from "lucide-react";
import WebsiteLayout from "../../Components/WebsiteLayout";
import { Link } from "@inertiajs/react";
import { ArrowRight } from "lucide-react";
import { AppPromo, FeatureStrip, MarqueeRow } from "../../Components/sections";
import memberBadge from "../../../imgs/ravuMemberBadge.png";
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
                        <div className="mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:gap-4 lg:grid-cols-4 lg:grid-rows-2">
                            {community.images.map((photo, index) => (
                                <img
                                    key={keyFor(photo, index)}
                                    src={resolveMedia(photo.image)}
                                    alt={photo.imageAlt || ""}
                                    loading="lazy"
                                    decoding="async"
                                    className={`h-full w-full object-cover ${
                                        index === 0
                                            ? "col-span-2 aspect-[4/3] sm:aspect-[16/9] lg:row-span-2 lg:aspect-auto"
                                            : "aspect-[4/3]"
                                    }`}
                                />
                            ))}
                        </div>
                    )}
                    {(community.heading || community.text) && (
                        <div className="mt-10 max-w-3xl sm:mt-12">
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

            {/* -------------------------------------------------- WHO CAN JOIN */}
            <section className="bg-white py-16 sm:py-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="max-w-2xl">
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#040D35]">
                            {categories.eyebrow}
                        </p>
                        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-4xl lg:leading-[1.06]">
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
                                    <div className="flex h-6 w-6 shrink-0 items-center justify-center text-[#040D35]">
                                        <Icon size={20} />
                                    </div>
                                    <h3 className="mt-5 text-base font-semibold text-slate-950">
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
                            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-4xl lg:leading-[1.06]">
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
                                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-[#040D35]">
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
                                        <div className="flex h-6 w-6 shrink-0 items-center justify-center text-[#040D35]">
                                            <Icon size={20} />
                                        </div>
                                        <h3 className="mt-5 text-lg font-semibold text-slate-950">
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
                        <h2 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-4xl lg:leading-[1.06]">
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
                                <span className="inline-flex text-sm font-semibold tabular-nums text-[#040D35]">
                                    {String(index + 1).padStart(2, "0")}
                                </span>
                                <h3 className="mt-5 text-base font-semibold text-slate-950">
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

        </WebsiteLayout>
    );
}

/**
 * Membership top section: the words on the left, and the real Member ID
 * (card, clear holder, clip and lanyard tab) hanging from a hook just out of
 * view at the top-right edge, swaying slightly. On phones the card hangs
 * below the words so it never covers them.
 */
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
                    <h1 className="mt-5 text-[2.6rem] font-semibold leading-[1.04] tracking-[-0.035em] text-slate-950 text-balance sm:text-6xl lg:text-[4.25rem]">
                        <Headline title={hero.title} highlight={hero.highlight} />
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
