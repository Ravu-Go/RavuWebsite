import { Link } from "@inertiajs/react";
import { Mail, MapPin, Quote, UsersRound } from "lucide-react";
import WebsiteLayout from "../../Components/WebsiteLayout";
import ravuMark from "../../../imgs/ravuMarkWhite.png";
import { keyFor, resolveMedia, useSiteContent } from "../../content";
import { iconFor } from "../../content/icons";

const SECTION = "mx-auto max-w-7xl px-5 sm:px-8 lg:px-10";
const EYEBROW = "text-xs font-semibold uppercase tracking-[0.2em] text-[#1d4ed8]";
const H2 = "mt-4 text-3xl font-semibold tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl lg:text-[2.75rem] lg:leading-[1.06]";

/* The road from the Home ecosystem section, here on a dark band: the RAVU
   mark travels to each stop and the stop lights up (the ravu-road-* CSS). The
   stops sit 15%, 50% and 85% along it. With reduced motion it rests at the
   end; on phones the road is hidden and the stops form a list. */
const ROAD = "M20 60 C 220 60, 280 140, 500 140 S 780 60, 980 60";
const STOPS_X = ["16.5%", "50%", "83.5%"];

function JourneyRoad({ stops, badge, avatarAlt }) {
    return (
        <div className="ravu-road relative mt-12 lg:mt-16">
            <svg role="img" aria-label={avatarAlt} viewBox="0 0 1000 200" className="hidden h-auto w-full overflow-visible lg:block">
                <path d={ROAD} stroke="rgb(255 255 255 / 0.1)" strokeWidth="34" strokeLinecap="round" fill="none" />
                <path d={ROAD} stroke="rgb(255 255 255 / 0.35)" strokeWidth="2.5" strokeDasharray="14 14" fill="none" />
                <path d={ROAD} pathLength="1" className="ravu-road-fill" stroke="#3b6cf6" strokeWidth="5" strokeLinecap="round" fill="none" />
                <g className="ravu-road-rider">
                    <circle r="38" fill="#3b6cf6" opacity="0.2" />
                    <circle r="31.5" fill="#fff" />
                    <circle r="28" fill="#040D35" />
                    {/* The RAVU mark travels the road */}
                    <image href={ravuMark} x="-14" y="-14.5" width="28" height="29">
                        <title>{avatarAlt}</title>
                    </image>
                </g>
            </svg>
            <ol className="relative grid gap-7 lg:mt-8 lg:block lg:h-56">
                {stops.slice(0, 3).map((stop, index) => {
                    const Icon = iconFor(stop.icon);
                    return (
                        <li
                            key={keyFor(stop, index)}
                            className={`ravu-road-stop ravu-road-stop-${index} grid grid-cols-[56px_1fr] items-start gap-x-4 lg:absolute lg:top-0 lg:flex lg:w-[30%] lg:-translate-x-1/2 lg:flex-col lg:items-center lg:text-center`}
                            style={{ "--x": STOPS_X[index] }}
                        >
                            <span className="ravu-road-tile row-span-3 grid size-14 place-items-center rounded-2xl border border-blue-100 bg-white text-[#1d4ed8]">
                                <Icon size={23} strokeWidth={1.7} aria-hidden="true" />
                            </span>
                            <span className="text-lg font-semibold text-white lg:mt-4">{stop.title}</span>
                            <span className="ravu-road-text mt-1 max-w-[34ch] text-base leading-relaxed text-slate-300 text-pretty">
                                {stop.text}
                            </span>
                            {index === 0 && badge && (
                                <span className="mt-3 w-fit rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-300">
                                    {badge}
                                </span>
                            )}
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}

export default function AboutRavu() {
    const { seo, hero, why, drives, values, journey, founder, close } = useSiteContent("about");

    return (
        <WebsiteLayout seo={seo}>
            {/* ---------------------------------------------------------- HERO */}
            <section className="overflow-x-clip bg-white">
                <div className={`${SECTION} grid items-center gap-10 pt-12 pb-16 sm:pt-16 lg:grid-cols-2 lg:gap-16 lg:pt-20 lg:pb-24`}>
                    <div className="min-w-0">
                        {hero.eyebrow && <p className={EYEBROW}>{hero.eyebrow}</p>}
                        <h1 className="mt-5 text-[min(2.125rem,9vw)] font-semibold leading-[1.03] tracking-[-0.04em] text-slate-950 text-balance sm:text-6xl lg:text-[4rem]">
                            {hero.title}
                        </h1>
                        <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600 text-pretty">{hero.text}</p>
                        {hero.facts?.length > 0 && (
                            <ul className="mt-8 flex flex-wrap gap-2.5">
                                {hero.facts.map((fact, index) => {
                                    const Icon = iconFor(fact.icon);
                                    return (
                                        <li
                                            key={keyFor(fact, index)}
                                            className="inline-flex items-center gap-2 rounded-full bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-200/70"
                                        >
                                            <Icon size={16} className="shrink-0 text-[#1d4ed8]" aria-hidden="true" />
                                            {fact.label}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                    <div className="relative min-w-0">
                        <img
                            src={resolveMedia(hero.image)}
                            alt={hero.imageAlt || ""}
                            fetchPriority="high"
                            decoding="async"
                            className="aspect-[4/3] w-full rounded-[28px] object-cover lg:aspect-[5/5.2]"
                        />
                        {hero.tag && (
                            <span className="absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-full bg-white/95 px-3.5 py-2 text-sm font-semibold text-slate-900 shadow-lg shadow-slate-900/10 sm:bottom-6 sm:left-6">
                                <span className="grid size-7 place-items-center rounded-full bg-[#1d4ed8] text-white">
                                    <UsersRound size={15} aria-hidden="true" />
                                </span>
                                {hero.tag}
                            </span>
                        )}
                    </div>
                </div>
            </section>

            {/* -------------------------------------------------- WHY RAVU EXISTS */}
            <section className="border-t border-slate-100 bg-white py-16 sm:py-24">
                <div className={`${SECTION} grid items-center gap-10 lg:grid-cols-2 lg:gap-16`}>
                    <div>
                        {why.eyebrow && <p className={EYEBROW}>{why.eyebrow}</p>}
                        <h2 className="mt-4 text-2xl font-semibold leading-snug tracking-[-0.02em] text-slate-950 text-pretty sm:text-3xl">
                            {why.statement}{" "}
                            {why.statementMuted && <span className="text-slate-400">{why.statementMuted}</span>}
                        </h2>
                        <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">{why.text}</p>
                    </div>
                    {why.images?.length > 0 && (
                        <div className="grid h-[22rem] grid-cols-2 grid-rows-2 gap-3 sm:h-[28rem] sm:gap-4">
                            {why.images.slice(0, 3).map((photo, index) => (
                                <img
                                    key={keyFor(photo, index)}
                                    src={resolveMedia(photo.image)}
                                    alt={photo.imageAlt || ""}
                                    loading="lazy"
                                    decoding="async"
                                    className={`h-full w-full rounded-3xl object-cover ${index === 0 ? "row-span-2" : ""}`}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </section>

            {/* ------------------------------------- VISION, MISSION, PURPOSE */}
            <section className="bg-[#F6F8FB] py-16 sm:py-24">
                <div className={SECTION}>
                    {drives.eyebrow && <p className={EYEBROW}>{drives.eyebrow}</p>}
                    <h2 className={H2}>{drives.title}</h2>
                    <div className="mt-10 grid gap-4 lg:grid-cols-3 lg:gap-5">
                        {drives.cards.map((card, index) => {
                            const Icon = iconFor(card.icon);
                            const dark = index === 0;
                            return (
                                <article
                                    key={keyFor(card, index)}
                                    className={`rounded-3xl p-7 sm:p-8 ${dark ? "bg-[#040D35] text-white" : "bg-white text-slate-950 ring-1 ring-slate-200/70"}`}
                                >
                                    <span className={`grid size-11 place-items-center rounded-xl ${dark ? "bg-[#1d4ed8] text-white" : "bg-[#1d4ed8] text-white"}`}>
                                        <Icon size={21} strokeWidth={1.8} aria-hidden="true" />
                                    </span>
                                    <h3 className={`mt-7 text-xs font-semibold uppercase tracking-[0.18em] ${dark ? "text-sky-300" : "text-[#1d4ed8]"}`}>
                                        {card.label}
                                    </h3>
                                    <p className={`mt-3 text-lg font-semibold leading-snug text-pretty sm:text-xl ${dark ? "text-white" : "text-slate-900"}`}>
                                        {card.text}
                                    </p>
                                </article>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* ------------------------------------------------------ HOW WE WORK */}
            <section className="bg-white py-16 sm:py-24">
                <div className={SECTION}>
                    {values.eyebrow && <p className={EYEBROW}>{values.eyebrow}</p>}
                    <h2 className={H2}>{values.title}</h2>
                    <ul className="mt-10 grid border-t border-slate-200 sm:grid-cols-2 lg:grid-cols-4">
                        {values.items.map((item, index) => {
                            const Icon = iconFor(item.icon);
                            return (
                                <li
                                    key={keyFor(item, index)}
                                    className="border-b border-slate-100 py-7 sm:px-6 sm:first:pl-0 lg:border-b-0 lg:border-l lg:first:border-l-0"
                                >
                                    <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#1d4ed8]">
                                        <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
                                    </span>
                                    <h3 className="mt-5 text-lg font-semibold text-slate-950">{item.title}</h3>
                                    <p className="mt-2 text-base leading-relaxed text-slate-600 text-pretty">{item.text}</p>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </section>

            {/* ------------------------------------------------ WHERE WE'RE GOING */}
            <section className="overflow-x-clip bg-[#040D35] py-16 sm:py-24">
                <div className={SECTION}>
                    {journey.eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">{journey.eyebrow}</p>}
                    <h2 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-white text-balance sm:text-4xl lg:text-[2.75rem] lg:leading-[1.06]">
                        {journey.title}
                    </h2>
                    {journey.text && <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">{journey.text}</p>}
                    <JourneyRoad stops={journey.stops || []} badge={journey.badge} avatarAlt={journey.title} />
                </div>
            </section>

            {/* ---------------------------------------------------------- FOUNDER */}
            <section className="bg-white py-16 sm:py-24">
                <div className={SECTION}>
                    <figure className="grid gap-6 rounded-[28px] bg-[#F6F8FB] p-7 sm:grid-cols-[auto_1fr] sm:gap-10 sm:p-12 lg:p-14">
                        <span className="grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-[#040D35] to-[#1d4ed8] sm:size-20">
                            <img src={ravuMark} alt="RAVU" className="h-8 w-auto sm:h-10" />
                        </span>
                        <div>
                            <Quote size={30} className="text-[#1d4ed8]" fill="currentColor" strokeWidth={0} aria-hidden="true" />
                            <blockquote className="mt-3 text-xl font-semibold leading-snug tracking-[-0.01em] text-slate-950 text-pretty sm:text-2xl lg:text-[1.75rem]">
                                {founder.quote}
                            </blockquote>
                            <figcaption className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
                                <span>
                                    <span className="font-semibold text-slate-950">{founder.name}</span>
                                    {founder.role && <span> · {founder.role}</span>}
                                </span>
                                {founder.location && (
                                    <span className="inline-flex items-center gap-1.5">
                                        <MapPin size={15} className="text-slate-400" aria-hidden="true" />
                                        {founder.location}
                                    </span>
                                )}
                                {founder.email && (
                                    <a href={`mailto:${founder.email}`} className="inline-flex items-center gap-1.5 font-medium text-[#1d4ed8] hover:underline">
                                        <Mail size={15} aria-hidden="true" />
                                        {founder.email}
                                    </a>
                                )}
                            </figcaption>
                        </div>
                    </figure>
                </div>
            </section>

            {/* ------------------------------------------------------------ CLOSE */}
            <section className="bg-white pb-20 sm:pb-28">
                <div className={`${SECTION} text-center`}>
                    <h2 className="text-3xl font-semibold tracking-[-0.03em] text-slate-950 text-balance sm:text-4xl">{close.title}</h2>
                    <div className="mt-6 flex flex-wrap justify-center gap-x-8 gap-y-3">
                        {close.links?.map((link, index) => (
                            <Link
                                key={keyFor(link, index)}
                                href={link.href}
                                prefetch
                                className="text-base font-semibold text-[#1d4ed8] underline decoration-blue-200 decoration-2 underline-offset-[6px] hover:decoration-[#1d4ed8]"
                            >
                                {link.label}
                            </Link>
                        ))}
                    </div>
                </div>
            </section>
        </WebsiteLayout>
    );
}
