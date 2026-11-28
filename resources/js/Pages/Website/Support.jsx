import { Link } from "@inertiajs/react";
import { ArrowRight, MessageSquare } from "lucide-react";
import WebsiteLayout from "../../Components/WebsiteLayout";
import ViewportVideo from "../../Components/ViewportVideo";
import CommunitySection from "../../Components/CommunitySection";
import { FAQAccordion, FeatureStrip, Hero } from "../../Components/sections";
import supportVideo from "../../../imgs/Headset.mp4";
import supportPoster from "../../../imgs/Headset-poster.jpg";

import { Headline, useSiteContent } from "../../content";

export default function Support() {
    const { seo, hero, features, faq, assist } = useSiteContent("support");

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
                video={supportVideo}
                poster={supportPoster}
                mediaAlt="RAVU support headset"
            />

            {/* ------------------------------------------- 3 CHANNELS STRIP */}
            <FeatureStrip items={features} />

            {/* ---------------------------------------------------- FAQ SECTION */}
            <section className="bg-white py-16 sm:py-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <div className="grid items-start gap-12 lg:grid-cols-12 lg:gap-16">
                        <div className="lg:col-span-5">
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                                {faq.eyebrow}
                            </p>
                            <h2 className="mt-4 text-3xl font-bold tracking-[-0.03em] text-slate-950 sm:text-4xl lg:leading-[1.06]">
                                <Headline
                                    title={faq.title}
                                    highlight={faq.highlight}
                                />
                            </h2>
                            <p className="mt-4 text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">
                                {faq.text}
                            </p>

                            <div className="mt-8 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-6">
                                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EBF3FE] text-[#1864E8]">
                                    <MessageSquare size={18} />
                                </div>
                                <h3 className="mt-4 text-base font-bold text-slate-950">
                                    {assist.title}
                                </h3>
                                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                                    {assist.text}
                                </p>
                                <div className="mt-5 flex flex-wrap gap-3">
                                    <Link
                                        href={assist.primaryCta.href}
                                        prefetch
                                        className="inline-flex items-center gap-1.5 rounded-full bg-slate-950 px-4 py-2 text-xs font-bold text-white transition-all hover:bg-slate-800"
                                    >
                                        <span>{assist.primaryCta.label}</span>
                                        <ArrowRight size={13} />
                                    </Link>
                                    <Link
                                        href={assist.secondaryCta.href}
                                        prefetch
                                        className="inline-flex items-center rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-950"
                                    >
                                        {assist.secondaryCta.label}
                                    </Link>
                                </div>
                            </div>
                        </div>

                        <div className="lg:col-span-7">
                            <FAQAccordion items={faq.items} />
                        </div>
                    </div>
                </div>
            </section>

            <CommunitySection />
        </WebsiteLayout>
    );
}
