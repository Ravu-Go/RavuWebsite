import { Handshake, Store } from "lucide-react";
import WebsiteLayout from "../../Components/WebsiteLayout";
import RAVULogo from "../../Components/RAVULogo";
import { FeatureStrip, Hero, MarqueeRow, PartnerHoneycomb } from "../../Components/sections";
import { keyFor, useSiteContent } from "../../content";
import { iconFor } from "../../content/icons";

export default function Partners() {
    const { seo, hero, features, sides } = useSiteContent("partners");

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
                visual={hero.symbols?.length > 0 ? <PartnerHoneycomb items={hero.symbols} /> : null}
                oneLine
                belowButtons={
                    hero.partnerTypes?.length > 0 && (
                        <MarqueeRow items={hero.partnerTypes} onWhite />
                    )
                }
            />

            {/* ------------------------------------------- 3 PILLARS STRIP */}
            <FeatureStrip items={features} />

            {/* ----------------------- WHAT EACH SIDE BRINGS */}
            <section className="border-t border-slate-100 bg-white py-16 sm:py-24">
                <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                    <EachSide sides={sides} />
                </div>
            </section>
        </WebsiteLayout>
    );
}

function SideCard({ side, header, tone }) {
    const dark = tone === "dark";
    return (
        <div className="h-full overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-[0_24px_48px_-32px_rgba(4,13,53,0.35)]">
            <div
                className={`flex items-center gap-4 px-6 py-5 sm:gap-5 sm:px-8 sm:py-6 ${
                    dark ? "bg-[#040D35]" : "bg-[#1d4ed8]"
                }`}
            >
                <div className="flex shrink-0 items-center gap-3">{header}</div>
                <span aria-hidden="true" className="h-10 w-px shrink-0 bg-white/25" />
                <p className="text-sm font-medium leading-snug text-white/90 sm:text-[15px]">
                    {side.subtitle}
                </p>
            </div>
            <ul className="divide-y divide-slate-100 px-6 sm:px-8">
                {side.items.map((item, index) => {
                    const Icon = iconFor(item.icon);
                    return (
                        <li key={keyFor(item.title, index)} className="flex items-start gap-4 py-5 sm:gap-5">
                            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#eef3ff] text-[#1d4ed8]">
                                <Icon size={22} aria-hidden="true" />
                            </span>
                            <span>
                                <span className="block text-[15px] font-semibold text-slate-950 sm:text-base">
                                    {item.title}
                                </span>
                                <span className="mt-1 block text-sm leading-relaxed text-slate-600">
                                    {item.text}
                                </span>
                            </span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

function EachSide({ sides }) {
    return (
        <div className="relative">
            <div className="mx-auto max-w-3xl text-center">
                <p className="inline-flex items-center gap-2 rounded-full bg-[#eef3ff] px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#1d4ed8]">
                    <Handshake size={15} aria-hidden="true" />
                    {sides.eyebrow}
                </p>
                <h2 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-4xl">
                    {sides.title}
                </h2>
                {sides.text && (
                    <p className="mt-3 text-base leading-relaxed text-slate-600">{sides.text}</p>
                )}
            </div>

            <div className="mt-10 grid items-stretch gap-6 lg:mt-12 lg:grid-cols-[1fr_auto_1fr] lg:gap-8">
                <SideCard
                    side={sides.ravu}
                    tone="dark"
                    header={<><RAVULogo variant="light" markSize="lg" /><span className="sr-only">{sides.ravu.title}</span></>}
                />

                <div className="flex items-center justify-center" aria-hidden="true">
                    <div className="relative flex h-24 w-24 flex-col items-center justify-center rounded-full bg-[#040D35] text-white ring-8 ring-[#eef3ff] shadow-[0_18px_40px_-18px_rgba(4,13,53,0.6)] lg:h-36 lg:w-36">
                        <span className="pointer-events-none absolute -inset-6 hidden rounded-full border-y-2 border-x-0 border-[#1d4ed8]/40 lg:block" />
                        <span className="text-sm font-semibold tracking-tight lg:text-lg">Ravu</span>
                        <Handshake className="mt-1 h-7 w-7 text-[#3b82f6] lg:h-10 lg:w-10" strokeWidth={2} />
                    </div>
                </div>

                <SideCard
                    side={sides.partner}
                    tone="blue"
                    header={
                        <>
                            <Store size={26} className="text-white" aria-hidden="true" />
                            <span className="text-lg font-semibold text-white sm:text-xl">
                                {sides.partner.title}
                            </span>
                        </>
                    }
                />
            </div>
        </div>
    );
}
