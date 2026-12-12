import { keyFor, Lines, resolveMedia, useSiteContent } from "../content";

/**
 * Pilot status band, shown above the footer on every public page.
 * A plain navy band: the heading, text and pilot figures on the left, the
 * Dar es Salaam photograph shown whole on the right (above the text on phones).
 * No overlays, scrims or glows; the text never sits on the photo.
 * Content: global.community.
 */
export default function CommunitySection() {
    const { community } = useSiteContent("global");
    const { eyebrow, text, stats } = community;

    return (
        <section className="bg-[#061023] py-16 text-white sm:py-20 lg:py-24">
            <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-12 lg:items-center lg:gap-14 lg:px-10">
                <div className="lg:order-2 lg:col-span-6">
                    <img
                        src={resolveMedia(community.image)}
                        alt="Motorcycle riders on the sea-front road in Dar es Salaam"
                        loading="lazy"
                        decoding="async"
                        className="aspect-[4/3] w-full rounded-3xl object-cover"
                    />
                </div>

                <div className="lg:order-1 lg:col-span-6">
                    {eyebrow && (
                        <p className="text-sm font-medium text-sky-300">{eyebrow}</p>
                    )}
                    <h2 className="mt-3 text-3xl font-bold leading-[1.06] tracking-[-0.03em] text-white text-balance sm:text-4xl lg:text-5xl">
                        <Lines text={community.title} />
                    </h2>
                    <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-300 text-pretty sm:text-lg">
                        {text}
                    </p>

                    <dl className="mt-10 grid grid-cols-1 gap-px overflow-hidden rounded-2xl bg-white/10 ring-1 ring-white/10 min-[480px]:grid-cols-2">
                        {stats.map((stat, index) => (
                            <div
                                key={keyFor(stat, index)}
                                className="flex flex-col-reverse justify-start gap-1.5 bg-[#0A1733] px-5 py-5 sm:px-7 sm:py-6"
                            >
                                <dt className="text-sm text-slate-300">{stat.label}</dt>
                                <dd className="whitespace-nowrap text-[1.7rem] font-semibold tracking-[-0.02em] text-white tabular-nums sm:text-[2rem]">
                                    {stat.value}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </div>
        </section>
    );
}
