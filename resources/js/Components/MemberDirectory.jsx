import { MapPin, Package, Search, Tag } from "lucide-react";
import { useMemo, useState } from "react";
import { Headline } from "../content";
import { useLocale, useUiText } from "../content/uiText";

/* ==========================================================================
   Member directory (Benefits page): approved partners with a discount live
   right now, and their approved products and services. Every price comes
   from the server; a service without a fixed price shows the discount only.
   ========================================================================== */

const tzs = (amount) => `TZS ${Math.round(Number(amount) || 0).toLocaleString("en-GB")}`;
const until = (value) => {
    const date = value ? new Date(String(value).replace(" ", "T") + (String(value).includes("Z") || String(value).includes("+") ? "" : "Z")) : null;
    return date && !Number.isNaN(date.getTime())
        ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Dar_es_Salaam" }).format(date)
        : null;
};

function appliesTo(discount, t) {
    if (discount.applies_to === "all") return t.appliesAll;
    if (discount.applies_to === "selected") return t.appliesSelected;
    return discount.applies_to;
}

function OfferingCard({ item, noPriceNote }) {
    const t = useUiText();
    const price = item.member_price;
    return (
        <li className="flex gap-3.5 rounded-xl border border-slate-200/80 bg-white p-3.5">
            {item.image_url ? (
                <img src={item.image_url} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-lg border border-slate-100 bg-slate-50 object-cover" />
            ) : (
                <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-[#EBF3FE] text-[#040D35]" aria-hidden="true">
                    <Package size={20} />
                </span>
            )}
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-950">{item.name}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                    {item.kind === "product" ? t.product : t.service} · {item.category}
                    {item.availability === "limited" ? ` · ${t.limited}` : ""}
                </p>
                {price ? (
                    <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-sm">
                        <span className="font-semibold text-[#040D35]">{tzs(price.member_price)}</span>
                        <span className="text-xs text-slate-400 line-through">{tzs(price.original)}</span>
                        <span className="text-xs font-semibold text-slate-600">{t.save} {tzs(price.saved)}</span>
                    </p>
                ) : item.discount ? (
                    <p className="mt-2 text-xs text-slate-600">
                        <span className="font-semibold text-[#040D35]">{item.discount}</span>
                        {item.price_label ? ` · ${item.price_label}` : ""}
                        <span className="mt-0.5 block text-slate-500">{noPriceNote}</span>
                    </p>
                ) : (
                    item.price_label && <p className="mt-2 text-xs font-medium text-slate-600">{item.price_label}</p>
                )}
            </div>
        </li>
    );
}

function BusinessCard({ business, noPriceNote }) {
    const t = useUiText();
    const locale = useLocale();
    return (
        <article className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5 sm:p-7">
            <header className="flex items-center gap-3.5">
                {business.logo_url && (
                    <img
                        src={business.logo_url}
                        alt=""
                        loading="lazy"
                        className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1 sm:h-14 sm:w-14"
                    />
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                    <h3 className="text-lg font-semibold tracking-tight text-slate-950">{business.name}</h3>
                    {business.category && <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{business.category}</p>}
                </div>
            </header>

            <ul className="mt-4 space-y-2.5">
                {business.discounts.map((d) => (
                    <li key={d.id} className="flex flex-col gap-1.5 rounded-xl bg-white p-3.5 ring-1 ring-slate-200/80 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 items-start gap-2.5">
                            <Tag size={16} className="mt-0.5 shrink-0 text-[#040D35]" aria-hidden="true" />
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-950">
                                    {d.label} <span className="font-medium text-slate-600">· {appliesTo(d, t)}</span>
                                </p>
                                {(d.title?.[locale] || d.title?.en) && <p className="text-xs text-slate-500">{d.title[locale] || d.title.en}</p>}
                                {d.branches.length > 0 && (
                                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                                        <MapPin size={12} aria-hidden="true" /> {d.branches.join(", ")}
                                    </p>
                                )}
                            </div>
                        </div>
                        <p className="shrink-0 text-xs text-slate-500 sm:text-right">
                            {d.min_purchase_tzs ? `${t.minPurchase} ${tzs(d.min_purchase_tzs)}` : null}
                            {d.min_purchase_tzs && until(d.ends_at) ? <br className="hidden sm:block" /> : null}
                            {d.min_purchase_tzs && until(d.ends_at) ? <span className="sm:hidden"> · </span> : null}
                            {until(d.ends_at) ? `${t.until} ${until(d.ends_at)}` : null}
                        </p>
                    </li>
                ))}
            </ul>

            {business.offerings.length > 0 && (
                <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {business.offerings.map((item) => (
                        <OfferingCard key={item.id} item={item} noPriceNote={noPriceNote} />
                    ))}
                </ul>
            )}
        </article>
    );
}

export default function MemberDirectory({ content, directory }) {
    const t = useUiText();
    const [query, setQuery] = useState("");
    const [category, setCategory] = useState("all");
    const businesses = directory?.businesses || [];

    const categories = useMemo(() => [...new Set(businesses.map((b) => b.category).filter(Boolean))].sort(), [businesses]);
    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        return businesses.filter((b) => {
            if (category !== "all" && b.category !== category) return false;
            if (!q) return true;
            return [b.name, b.category, ...b.offerings.flatMap((o) => [o.name, o.category])].some((v) => String(v || "").toLowerCase().includes(q));
        });
    }, [businesses, query, category]);

    if (!directory || directory.available === false) return null;

    return (
        <section id="partner-discounts" className="scroll-mt-24 bg-white pb-16 sm:pb-24">
            <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                <div className="max-w-2xl">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#040D35]">{content.eyebrow}</p>
                    <h2 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-4xl lg:text-5xl lg:leading-[1.06]">
                        <Headline title={content.title} highlight={content.highlight} />
                    </h2>
                    <p className="mt-4 text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">{content.text}</p>
                </div>

                {businesses.length === 0 ? (
                    <p className="mt-10 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center text-sm text-slate-600">{content.empty}</p>
                ) : (
                    <>
                        <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="relative w-full sm:max-w-sm">
                                <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                                <input
                                    type="search"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder={content.searchPlaceholder}
                                    aria-label={content.searchPlaceholder}
                                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#040D35] focus:outline-none focus:ring-4 focus:ring-[#040D35]/10 sm:text-sm"
                                />
                            </div>
                            {categories.length > 1 && (
                                <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={t.businessType}>
                                    {["all", ...categories].map((c) => (
                                        <button
                                            key={c}
                                            type="button"
                                            onClick={() => setCategory(c)}
                                            aria-pressed={category === c}
                                            className={`min-h-[36px] shrink-0 cursor-pointer rounded-full px-3.5 text-xs font-semibold transition ${
                                                category === c ? "bg-[#040D35] text-white" : "bg-[#EBF3FE] text-[#040D35] hover:bg-[#dbe9fd]"
                                            }`}
                                        >
                                            {c === "all" ? t.all : c}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {shown.length === 0 ? (
                            <p className="mt-8 text-center text-sm text-slate-500">No partners match that search.</p>
                        ) : (
                            <div className="mt-8 space-y-5">
                                {shown.map((b) => (
                                    <BusinessCard key={b.id} business={b} noPriceNote={content.noPriceNote} />
                                ))}
                            </div>
                        )}
                    </>
                )}
            </div>
        </section>
    );
}
