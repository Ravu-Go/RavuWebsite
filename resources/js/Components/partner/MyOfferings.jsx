import { router, useForm } from "@inertiajs/react";
import { Archive, ArchiveRestore, ArrowUpRight, Building2, LayoutGrid, List, CircleAlert, ImagePlus, Package, Pencil, Plus, Search, Wrench } from "lucide-react";
import { useMemo, useState } from "react";
import {
    cardClass,
    ConfirmDialog,
    Dialog,
    Field,
    inputClass,
    primaryButton,
    secondaryButton,
    Segmented,
    StatusPill,
} from "./portalUi";
import InfoTip from "../InfoTip";
import { offeringProfile } from "./offeringProfiles";
import Select from "../Select";

export const KINDS = { product: { label: "Product", icon: Package }, service: { label: "Service", icon: Wrench } };

export const PRICING_MODELS = [
    ["fixed", "Fixed price"],
    ["starting_from", "Starting from"],
    ["range", "Price range"],
    ["quote", "Request quotation"],
    ["free", "Free service"],
];

const AVAILABILITY = {
    available: { label: "Available", dot: "bg-[#040D35]" },
    limited: { label: "Limited availability", dot: "bg-amber-500" },
    unavailable: { label: "Currently unavailable", dot: "bg-slate-400" },
};

// The four views of the one catalogue, as tabs at the top of the page (never separate pages or records).
const CATALOGUE_TABS = [
    { id: "all", label: "All Products & Services" },
    { id: "most_purchased", label: "Most Purchased" },
    { id: "new_arrivals", label: "New Arrivals" },
    { id: "best_deals", label: "Best Deals" },
];

// New Arrivals: listings created in the last 30 days, newest first.
const NEW_ARRIVAL_DAYS = 30;

/**
 * The best live member deal on each offering, by offering id: the largest saving among live benefits
 * that cover it, worked out on the server with the benefit's own rules (minimum spend, cap). Only
 * benefits that are live today count; expired, paused, disabled or declined ones never show as deals.
 */
export function bestDeals(offers = []) {
    const now = Date.now();
    const deals = {};
    for (const offer of offers) {
        if (offer.state !== "live") continue;
        if (offer.starts_at && new Date(offer.starts_at).getTime() > now) continue;
        if (offer.ends_at && new Date(offer.ends_at).getTime() <= now) continue;
        for (const target of offer.targets || []) {
            const saved = target.preview?.saved ?? 0;
            const current = deals[target.id];
            if (current && (current.saved ?? 0) >= saved) continue;
            deals[target.id] = {
                code: offer.code,
                label: offer.discount?.label || (offer.percent ? `${offer.percent}% off` : "Member benefit"),
                saved,
                original: target.preview?.original ?? null,
                member_price: target.preview?.member_price ?? null,
                ends_at: offer.ends_at,
                branches: offer.discount?.location_ids || [],
            };
        }
    }
    return deals;
}

// Approval for an active offering; archived ones show as archived whatever their review said.
const displayStatus = (o) => (o.status === "archived" ? "archived" : o.review_status);

/**
 * "Products & Services": the partner's products and services. Each is added and reviewed on its own; a
 * business can register first and add its catalogue gradually. The wording, suggestions and the add/edit
 * form follow the business type chosen in Business Registration (see offeringProfiles.js).
 */
export default function MyOfferings({ offerings = [], offers = [], categories = [], branches = [], available = true, canManage = false, hasBusiness = false, businessStatus, offerTypes = [], businessType, initialQuery = "", goToBusiness }) {
    const profile = offeringProfile(businessType);
    const [query, setQuery] = useState(initialQuery);
    const [kind, setKind] = useState("all");
    const [status, setStatus] = useState("all");
    const [availability, setAvailability] = useState("all");
    // Thumbnails or a compact list; the choice is kept in this browser.
    const [view, setViewState] = useState(() => {
        try {
            return window.localStorage.getItem("ravu.offerings.view") === "list" ? "list" : "grid";
        } catch {
            return "grid";
        }
    });
    const setView = (v) => {
        setViewState(v);
        try {
            window.localStorage.setItem("ravu.offerings.view", v);
        } catch {
            // Private browsing: the choice lasts for this visit only.
        }
    };
    const [tab, setTab] = useState("all");
    const deals = useMemo(() => bestDeals(offers), [offers]);
    const [editing, setEditing] = useState(null); // null, "new" or an offering
    const [viewing, setViewing] = useState(null);
    const [archiving, setArchiving] = useState(null);
    const [busy, setBusy] = useState(false);

    const counts = useMemo(
        () => ({
            all: offerings.filter((o) => o.status === "active").length,
            product: offerings.filter((o) => o.status === "active" && o.kind === "product").length,
            service: offerings.filter((o) => o.status === "active" && o.kind === "service").length,
            approved: offerings.filter((o) => displayStatus(o) === "approved").length,
            pending: offerings.filter((o) => displayStatus(o) === "pending").length,
        }),
        [offerings],
    );

    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        const matches = (o) => (kind === "all" || o.kind === kind) && (!q || [o.name, o.category, o.description].some((v) => (v || "").toLowerCase().includes(q)));
        if (tab === "most_purchased") {
            // Ranked from completed orders and bookings only; none are recorded through RAVU yet.
            return [];
        }
        if (tab === "new_arrivals") {
            const since = Date.now() - NEW_ARRIVAL_DAYS * 86400000;
            return offerings
                .filter((o) => o.status === "active" && o.created_at && new Date(o.created_at).getTime() >= since && matches(o))
                .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        }
        if (tab === "best_deals") {
            return offerings
                .filter((o) => o.status === "active" && o.review_status === "approved" && deals[o.id] && matches(o))
                .sort((a, b) => (deals[b.id].saved ?? 0) - (deals[a.id].saved ?? 0));
        }
        return offerings.filter((o) => {
            if (status === "all" ? o.status === "archived" : displayStatus(o) !== status) return false;
            if (availability !== "all" && (o.status === "archived" || o.availability !== availability)) return false;
            return matches(o);
        });
    }, [offerings, query, kind, status, availability, tab, deals]);

    const setArchived = (offering, archive) => {
        setBusy(true);
        router.post(`/partner/offerings/${offering.id}/${archive ? "archive" : "restore"}`, {}, {
            preserveScroll: true,
            onFinish: () => {
                setBusy(false);
                setArchiving(null);
            },
        });
    };

    const blocked = !available
        ? "Products & Services opens here shortly. Talk to the RAVU team in the meantime."
        : !hasBusiness
          ? "Register your business first. You can then add its products and services here, one at a time."
          : !canManage
            ? `Your business is ${businessStatus}, so its offerings cannot be changed. Contact RAVU support.`
            : null;

    return (
        <div className="space-y-5">
            <section className={`${cardClass} p-4 sm:p-6`}>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Products &amp; Services</h2>
                            <InfoTip label="About Products & Services">
                                {profile.intro} RAVU reviews each one before members see it. You can then give RAVU members a benefit on the ones you choose
                                under Member Benefits.
                            </InfoTip>
                        </div>
                        {offerings.length > 0 && (
                            <p className="mt-1 text-sm text-slate-500">
                                {counts.all} listed, {counts.approved} approved, {counts.pending} in review
                            </p>
                        )}
                    </div>
                    {canManage && (
                        <div className="flex shrink-0 flex-wrap gap-2">
                            {addKinds(offerTypes, profile).map((addKind) => (
                                <button key={addKind} type="button" onClick={() => setEditing({ new: addKind })} className={primaryButton}>
                                    <Plus size={16} /> {addKindLabel(addKind, profile)}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {blocked && (
                    <div className="mt-5 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="flex items-start gap-2.5 text-sm text-slate-700">
                            <CircleAlert size={16} className="mt-0.5 shrink-0 text-slate-500" />
                            {blocked}
                        </p>
                        {available && !hasBusiness && (
                            <button type="button" onClick={goToBusiness} className={`${secondaryButton} shrink-0`}>
                                <Building2 size={15} /> Business Profile
                            </button>
                        )}
                    </div>
                )}

                {/* One catalogue, four views of it. */}
                <div role="tablist" aria-label="Catalogue views" className="-mx-4 mt-5 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
                    {CATALOGUE_TABS.map((t) => {
                        const selected = tab === t.id;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                role="tab"
                                id={`catalogue-tab-${t.id}`}
                                aria-selected={selected}
                                aria-controls="catalogue-panel"
                                onClick={(e) => {
                                    setTab(t.id);
                                    e.currentTarget.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
                                }}
                                className={`inline-flex min-h-[44px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-4 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] ${
                                    selected ? "bg-[#EBF3FE] font-semibold text-[#040D35]" : "font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                                }`}
                            >
                                {t.label}
                            </button>
                        );
                    })}
                </div>
            </section>

            <div id="catalogue-panel" role="tabpanel" aria-labelledby={`catalogue-tab-${tab}`} className="space-y-4">
                {offerings.length > 0 && (
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                        <label className="relative block w-full lg:max-w-sm">
                            <span className="sr-only">Search products and services</span>
                            <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="search"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search by name or category"
                                className={`${inputClass} border-transparent bg-slate-100 pl-11 focus:bg-white`}
                            />
                        </label>
                        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
                            <Segmented
                                label="Offering type"
                                value={kind}
                                onChange={setKind}
                                options={[["all", "All"], ["product", "Products", counts.product], ["service", "Services", counts.service]]}
                            />
                            {tab === "all" && (
                                <>
                                    <Select
                                        id="offering-status"
                                        aria-label="Approval status"
                                        size="sm"
                                        value={status}
                                        onChange={setStatus}
                                        className="w-44"
                                        options={[["all", "All statuses"], ["approved", "Approved"], ["pending", "Pending review"], ["rejected", "Not approved"], ["archived", "Archived"]]}
                                    />
                                    <Select
                                        id="offering-availability"
                                        aria-label="Availability"
                                        size="sm"
                                        value={availability}
                                        onChange={setAvailability}
                                        className="w-48"
                                        options={[["all", "Any availability"], ...Object.entries(AVAILABILITY).map(([key, a]) => [key, a.label])]}
                                    />
                                </>
                            )}
                            <ViewSwitch value={view} onChange={setView} />
                        </div>
                    </div>
                )}

                {offerings.length === 0 ? (
                    <section className={`${cardClass} flex flex-col items-center px-6 py-14 text-center`}>
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBF3FE] text-[#040D35]">
                            <Package size={20} />
                        </span>
                        <p className="mt-4 text-sm font-semibold text-slate-900">No products or services yet</p>
                        <p className="mt-1 max-w-sm text-sm text-slate-500">
                            {canManage ? profile.empty : "Once your business is registered, the products and services you add appear here."}
                        </p>
                    </section>
                ) : shown.length === 0 ? (
                    <TabEmpty tab={tab} filtered={Boolean(query.trim()) || kind !== "all" || status !== "all" || availability !== "all"} />
                ) : (
                    view === "list" ? (
                        <ul className={`${cardClass} divide-y divide-slate-100 overflow-hidden`}>
                            {shown.map((offering) => (
                                <OfferingRow key={offering.id} offering={offering} tab={tab} deal={deals[offering.id]} onView={() => setViewing(offering)} />
                            ))}
                        </ul>
                    ) : (
                        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                            {shown.map((offering) => (
                                <OfferingCard key={offering.id} offering={offering} tab={tab} deal={deals[offering.id]} onView={() => setViewing(offering)} />
                            ))}
                        </ul>
                    )
                )}
            </div>

            {editing && (
                <OfferingForm
                    offering={editing.new ? null : editing}
                    newKind={editing.new}
                    categories={categories}
                    branches={branches}
                    offerTypes={offerTypes}
                    profile={profile}
                    onClose={() => setEditing(null)}
                />
            )}
            {viewing && (
                <OfferingDetails
                    offering={viewing}
                    branches={branches}
                    deal={deals[viewing.id]}
                    canManage={canManage}
                    onClose={() => setViewing(null)}
                    onEdit={() => {
                        setEditing(viewing);
                        setViewing(null);
                    }}
                    onArchive={() => {
                        setArchiving(viewing);
                        setViewing(null);
                    }}
                    onRestore={() => {
                        setArchived(viewing, false);
                        setViewing(null);
                    }}
                />
            )}
            {archiving && (
                <ConfirmDialog
                    title={`Archive ${archiving.name}?`}
                    confirmLabel="Archive offering"
                    busy={busy}
                    onClose={() => setArchiving(null)}
                    onConfirm={() => setArchived(archiving, true)}
                >
                    Members will no longer see it, and it stops counting towards your member benefits. You can restore it later from the Archived filter.
                </ConfirmDialog>
            )}
        </div>
    );
}

/** The kinds the Add buttons offer: the business's own, else its type's usual one, else both. */
function addKinds(offerTypes, profile) {
    if (offerTypes.length) return offerTypes;
    return profile.primary ? [profile.primary] : ["product", "service"];
}

function addKindLabel(kind, profile) {
    const words = kind === "service" ? profile.service : profile.product;
    return `Add ${words.name.replace(/ name$/, "").toLowerCase()}`;
}

const TAB_EMPTY = {
    all: ["No offerings match", "Try another search, type, status or availability."],
    most_purchased: [
        "No completed purchases yet",
        "Products rank here by units sold in completed orders, and services by completed bookings, over the last 90 days. Rankings start once members order or book through RAVU.",
    ],
    new_arrivals: ["Nothing new in the last 30 days", "Products and services you add appear here for 30 days."],
    best_deals: ["No live member deals", "Approved products and services covered by a live member benefit appear here, with the member price."],
};

function TabEmpty({ tab, filtered }) {
    const [title, text] = filtered && tab !== "all" ? ["Nothing here matches", "Try another search or type."] : TAB_EMPTY[tab];
    return (
        <section className={`${cardClass} px-6 py-12 text-center`}>
            <p className="text-sm font-semibold text-slate-900">{title}</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{text}</p>
        </section>
    );
}

const relative = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });
const daysAgo = (iso) => relative.format(-Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 86400000)), "day");

/** What a card or row says under the price: the deal on Best deals, when it was added on New arrivals, else its status. */
function cardFooter(offering, tab, deal, status) {
    if (tab === "best_deals" && deal) {
        return (
            <span className="text-sm text-slate-600">
                <span className="font-semibold text-[#040D35]">{deal.label}</span> with code <span className="font-semibold text-slate-950">{deal.code}</span>
            </span>
        );
    } else if (tab === "new_arrivals") {
        return (
            <span className="text-sm text-slate-600">
                Added <span className="font-semibold text-slate-950">{daysAgo(offering.created_at)}</span>
                {offering.reviewed_at && offering.review_status === "approved" && <>, approved {daysAgo(offering.reviewed_at)}</>}
            </span>
        );
    } else {
        return <StatusPill status={status} />;
    }
}

/** Thumbnails or list. */
function ViewSwitch({ value, onChange }) {
    const options = [
        ["grid", "Thumbnails", LayoutGrid],
        ["list", "List", List],
    ];
    return (
        <div role="group" aria-label="Show as" className="inline-flex rounded-lg bg-slate-100 p-1">
            {options.map(([key, label, Icon]) => (
                <button
                    key={key}
                    type="button"
                    onClick={() => onChange(key)}
                    aria-pressed={value === key}
                    aria-label={label}
                    title={label}
                    className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1864E8] ${
                        value === key ? "bg-white text-[#040D35] shadow-sm" : "text-slate-500 hover:text-slate-900"
                    }`}
                >
                    <Icon size={17} />
                </button>
            ))}
        </div>
    );
}

/** One offering as a list row: a small picture, name and category, price, then status or deal. */
function OfferingRow({ offering, tab, deal, onView }) {
    const Icon = KINDS[offering.kind]?.icon || Package;
    const archived = offering.status === "archived";
    const status = displayStatus(offering);
    const price = tab === "best_deals" && deal?.member_price ? `TZS ${deal.member_price.toLocaleString("en-GB")}` : offering.price_label || "No price listed";

    return (
        <li className={`group relative flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-slate-50 sm:gap-4 sm:px-4 ${archived ? "opacity-75" : ""}`}>
            <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#F3F4F6] text-slate-300">
                {offering.image_url ? <img src={offering.image_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Icon size={22} strokeWidth={1.5} />}
            </span>
            <div className="min-w-0 flex-1">
                <h3 className="truncate text-[15px] font-medium text-slate-950">{offering.name}</h3>
                <p className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] text-slate-500">
                    <Icon size={12} aria-hidden="true" className="shrink-0" />
                    {KINDS[offering.kind]?.label}, {offering.category}
                </p>
                <p className="mt-0.5 text-[13px] font-medium text-slate-700 sm:hidden">{price}</p>
            </div>
            <p className="hidden w-40 shrink-0 text-right text-[15px] text-slate-700 sm:block">{price}</p>
            <div className="hidden w-48 shrink-0 md:block">{cardFooter(offering, tab, deal, status)}</div>
            <button
                type="button"
                onClick={onView}
                aria-label={`Open ${offering.name}`}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors after:absolute after:inset-0 after:content-[''] hover:bg-[#040D35] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] group-hover:bg-[#040D35] group-hover:text-white"
            >
                <ArrowUpRight size={18} />
            </button>
        </li>
    );
}

/** A catalogue card: the picture first, then the name and price, then what the open view is about. */
function OfferingCard({ offering, tab, deal, onView }) {
    const Icon = KINDS[offering.kind]?.icon || Package;
    const archived = offering.status === "archived";
    const status = displayStatus(offering);

    const footer = cardFooter(offering, tab, deal, status);

    return (
        <li className={`${cardClass} group relative flex flex-col p-3 transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${archived ? "opacity-75" : ""}`}>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#F3F4F6]">
                {offering.image_url ? (
                    <img src={offering.image_url} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none" />
                ) : (
                    <span className="flex h-full w-full items-center justify-center text-slate-300">
                        <Icon size={40} strokeWidth={1.5} />
                    </span>
                )}
                <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                    <Icon size={12} aria-hidden="true" /> {KINDS[offering.kind]?.label}
                </span>
            </div>
            <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3.5">
                <h3 className="truncate text-[17px] font-medium text-slate-950">{offering.name}</h3>
                {tab === "best_deals" && deal?.member_price ? (
                    <p className="mt-1 text-[15px] text-slate-500">
                        <span className="font-semibold text-slate-950">TZS {deal.member_price.toLocaleString("en-GB")}</span>{" "}
                        <span className="line-through">TZS {deal.original.toLocaleString("en-GB")}</span>
                    </p>
                ) : (
                    <p className="mt-1 text-[15px] text-slate-500">{offering.price_label || "No price listed"}</p>
                )}
                <div className="mt-3 flex min-h-[44px] items-center justify-between gap-3">
                    <div className="min-w-0">{footer}</div>
                    {/* The whole card opens the details; the arrow is its visible affordance. */}
                    <button
                        type="button"
                        onClick={onView}
                        aria-label={`Open ${offering.name}`}
                        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F3F4F6] text-slate-700 transition-colors after:absolute after:inset-0 after:rounded-xl after:content-[''] hover:bg-[#040D35] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] group-hover:bg-[#040D35] group-hover:text-white"
                    >
                        <ArrowUpRight size={18} />
                    </button>
                </div>
                {offering.review_status === "rejected" && offering.review_reason && !archived && tab === "all" && (
                    <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-800">
                        <span className="font-semibold">RAVU&apos;s note: </span>
                        {offering.review_reason}
                    </p>
                )}
            </div>
        </li>
    );
}

function OfferingDetails({ offering, branches = [], deal, canManage, onClose, onEdit, onArchive, onRestore }) {
    const availability = AVAILABILITY[offering.availability] || AVAILABILITY.available;
    const pricing = PRICING_MODELS.find(([key]) => key === offering.pricing_model)?.[1];
    const status = displayStatus(offering);
    const notes = {
        pending: "RAVU is reviewing this offering. Members will see it once it is approved.",
        approved: "Approved. Members can see this offering in the RAVU benefits directory when it has a RAVU discount.",
        rejected: "RAVU did not approve this offering. Edit it and save to send it for review again.",
        archived: "Archived. Members do not see it. Restore it to use it again.",
    };

    return (
        <Dialog
            title={offering.name}
            description={`${KINDS[offering.kind]?.label} · ${offering.category}`}
            onClose={onClose}
            footer={
                <>
                    <button type="button" onClick={onClose} className={secondaryButton}>
                        Close
                    </button>
                    {canManage && offering.status === "active" && (
                        <button type="button" onClick={onArchive} className={secondaryButton}>
                            <Archive size={15} /> Archive
                        </button>
                    )}
                    {canManage && offering.status === "archived" && (
                        <button type="button" onClick={onRestore} className={primaryButton}>
                            <ArchiveRestore size={15} /> Restore
                        </button>
                    )}
                    {canManage && offering.status === "active" && (
                        <button type="button" onClick={onEdit} className={primaryButton}>
                            <Pencil size={15} /> Edit offering
                        </button>
                    )}
                </>
            }
        >
            {offering.image_url && <img src={offering.image_url} alt={offering.name} className="mb-5 aspect-[16/9] w-full rounded-xl object-cover" />}
            <div className="flex flex-wrap items-center gap-2">
                <StatusPill status={status} />
                <span className="text-xs text-slate-500">{notes[status]}</span>
            </div>
            {offering.review_reason && status === "rejected" && (
                <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-800">
                    <span className="font-semibold">RAVU&apos;s note: </span>
                    {offering.review_reason}
                </p>
            )}
            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                <Detail label="Price" value={offering.price_label || "No price listed"} />
                {offering.kind === "service" && <Detail label="Pricing model" value={pricing} />}
                <Detail label="Availability" value={availability.label} />
                {branches.length > 1 && <Detail label="Branches" value={branchSummary(offering, branches)} />}
                {deal && offering.review_status === "approved" && (
                    <Detail
                        label="Best member deal"
                        value={`${deal.label} with code ${deal.code}${deal.member_price ? `: TZS ${deal.member_price.toLocaleString("en-GB")}` : ""}`}
                    />
                )}
                <Detail label="Added" value={offering.created_at ? new Date(offering.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"} />
                <Detail label="Last updated" value={offering.updated_at ? new Date(offering.updated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"} />
                <div className="sm:col-span-2">
                    <Detail label="Description" value={offering.description || "No description"} />
                </div>
            </dl>
        </Dialog>
    );
}

/** "All branches", or the branches it is sold at, with any stock or booking limit counted there. */
function branchSummary(offering, branches) {
    const rows = offering.branches;
    if (!rows || rows.length === 0) return "All branches";
    const byId = Object.fromEntries(rows.map((r) => [r.location_id, r]));
    const lines = branches
        .filter((b) => byId[b.id]?.available ?? true)
        .map((b) => {
            const r = byId[b.id];
            if (r?.stock_quantity != null) return `${b.label}: ${r.stock_quantity} in stock`;
            if (r?.capacity != null) return `${b.label}: ${r.capacity} at a time`;
            return b.label;
        });
    return lines.length ? lines.join("\n") : "No branch";
}

function Detail({ label, value }) {
    return (
        <div>
            <dt className="text-xs font-medium text-slate-500">{label}</dt>
            <dd className="mt-1 whitespace-pre-line font-medium text-slate-900">{value}</dd>
        </div>
    );
}

function OfferingForm({ offering, newKind, categories, branches = [], offerTypes = [], profile, onClose }) {
    const editing = Boolean(offering);
    // A business that offers only products (or only services) starts there, then its type's usual kind;
    // it can still pick the other.
    const startKind = newKind || (offerTypes.length === 1 ? offerTypes[0] : profile.primary || "");
    const form = useForm({
        kind: offering?.kind || startKind,
        name: offering?.name || "",
        category: offering?.category || "",
        description: offering?.description || "",
        pricing_model: offering?.pricing_model || profile.service.defaultPricing,
        price_tzs: offering?.price_tzs ?? "",
        price_max_tzs: offering?.price_max_tzs ?? "",
        availability: offering?.availability || "available",
        image: null,
        remove_image: false,
        version: offering?.version,
        branches: branches.map((b) => {
            const row = offering?.branches?.find((r) => r.location_id === b.id);
            return { location_id: b.id, available: row ? row.available : true, stock_quantity: row?.stock_quantity ?? "", capacity: row?.capacity ?? "" };
        }),
    });
    const setBranch = (i, patch) => form.setData((data) => ({ ...data, branches: data.branches.map((b, j) => (j === i ? { ...b, ...patch } : b)) }));
    const [preview, setPreview] = useState(offering?.image_url || null);
    const isService = form.data.kind === "service";
    const words = isService ? profile.service : profile.product;
    // The business type's pricing models, plus whatever an offering being edited already uses.
    const pricingModels = PRICING_MODELS.filter(([key]) => profile.service.pricing.includes(key) || key === offering?.pricing_model);
    // RAVU's product categories (and the partner's own); the business type's usual ones only when RAVU has none.
    const categoryList = categories.length ? categories : words.categories;
    const categoryOptions = categoryList.map((c) => [c, c]);
    const model = isService ? form.data.pricing_model : "fixed";
    const needsPrice = model === "fixed" || model === "starting_from" || model === "range";
    const set = (field) => (e) => form.setData(field, e.target.value);
    const chooseKind = (e) => {
        const kind = e.target.value;
        // A pricing model the new kind's type doesn't use goes back to that type's default.
        form.setData((data) => ({ ...data, kind, pricing_model: profile.service.pricing.includes(data.pricing_model) ? data.pricing_model : profile.service.defaultPricing }));
    };
    const err = (field) => form.errors[field];
    const aria = (field) => ({ "aria-invalid": Boolean(err(field)) || undefined, "aria-describedby": err(field) ? `offering-${field}-error` : undefined });

    const submit = (e) => {
        e.preventDefault();
        form.transform((data) => ({
            ...data,
            pricing_model: model,
            price_tzs: needsPrice ? data.price_tzs : "",
            price_max_tzs: model === "range" ? data.price_max_tzs : "",
            remove_image: data.remove_image ? 1 : 0,
            branches: data.branches.map((b) => ({ ...b, available: b.available ? 1 : 0 })),
        }));
        form.post(editing ? `/partner/offerings/${offering.id}` : "/partner/offerings", {
            preserveScroll: true,
            forceFormData: true,
            onSuccess: onClose,
        });
    };

    const chooseImage = (e) => {
        const file = e.target.files?.[0] || null;
        form.setData((data) => ({ ...data, image: file, remove_image: false }));
        setPreview(file ? URL.createObjectURL(file) : offering?.image_url || null);
    };

    return (
        <Dialog
            title={editing ? `Edit ${offering.name}` : (newKind ? addKindLabel(newKind, profile) : "Add product or service")}
            info={editing ? "Changes to what members see go back to RAVU for review." : "Choose whether this is a product or a service. RAVU reviews it before members see it."}
            onClose={onClose}
            footer={
                <>
                    <button type="button" onClick={onClose} className={secondaryButton}>
                        Cancel
                    </button>
                    <button type="submit" form="offering-form" disabled={form.processing || !form.data.kind} className={primaryButton}>
                        {form.processing ? "Saving…" : editing ? "Save changes" : isService ? `Add ${profile.service.name.replace(/ name$/, "").toLowerCase()}` : form.data.kind ? `Add ${profile.product.name.replace(/ name$/, "").toLowerCase()}` : "Add"}
                    </button>
                </>
            }
        >
            <form id="offering-form" onSubmit={submit} noValidate className="space-y-5">
                {(err("business") || err("offering")) && (
                    <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                        <CircleAlert size={16} className="mt-0.5 shrink-0" /> {err("business") || err("offering")}
                    </p>
                )}

                <fieldset>
                    <legend className="mb-2 text-xs font-semibold text-slate-700">What are you adding?</legend>
                    <div className="grid grid-cols-2 gap-3">
                        {Object.entries(KINDS)
                            .sort(([a], [b]) => (b === profile.primary) - (a === profile.primary))
                            .map(([key, { label, icon: Icon }]) => (
                            <label
                                key={key}
                                className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3.5 transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-[#040D35]/10 ${
                                    form.data.kind === key ? "border-[#040D35] bg-[#EBF3FE]" : "border-slate-200 hover:border-slate-300"
                                }`}
                            >
                                <input type="radio" name="kind" aria-label={label} value={key} checked={form.data.kind === key} onChange={chooseKind} className="sr-only" data-autofocus={!editing && key === (profile.primary || "product") ? true : undefined} />
                                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${form.data.kind === key ? "bg-[#040D35] text-white" : "bg-slate-100 text-slate-500"}`}>
                                    <Icon size={17} />
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="text-sm font-semibold text-slate-950">{label}</span>
                                    <InfoTip label={`About ${label}`}>{key === "product" ? "Something you sell." : "Work you do for a customer."}</InfoTip>
                                </span>
                            </label>
                        ))}
                    </div>
                    {err("kind") && <p role="alert" className="mt-1.5 text-xs font-medium text-rose-700">{err("kind")}</p>}
                </fieldset>

                {form.data.kind && (
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field id="offering-name" label={words.name} error={err("name")} wide>
                            <input id="offering-name" type="text" maxLength={160} value={form.data.name} onChange={set("name")} placeholder={words.namePlaceholder} className={inputClass} {...aria("name")} />
                        </Field>
                        <Field id="offering-category" label="Category" hint="Group similar offerings under the same category." error={err("category")}>
                            <Select
                                id="offering-category"
                                creatable
                                value={form.data.category}
                                onChange={(v) => form.setData("category", v)}
                                placeholder="Choose or add a category"
                                options={categoryOptions}
                                invalid={Boolean(err("category"))}
                                describedBy={err("category") ? "offering-category-error" : undefined}
                            />
                        </Field>
                        <Field id="offering-availability" label="Availability" error={err("availability")}>
                            <Select
                                id="offering-availability"
                                value={form.data.availability}
                                onChange={(v) => form.setData("availability", v)}
                                invalid={Boolean(err("availability"))}
                                describedBy={err("availability") ? "offering-availability-error" : undefined}
                                options={Object.entries(AVAILABILITY).map(([key, { label }]) => [key, label])}
                            />
                        </Field>
                        <Field id="offering-description" label="Description" optional error={err("description")} wide>
                            <textarea id="offering-description" rows={3} maxLength={2000} value={form.data.description} onChange={set("description")} placeholder={words.description} className={inputClass} {...aria("description")} />
                        </Field>

                        {isService && (
                            <Field
                                id="offering-pricing"
                                label="Pricing model"
                                hint={
                                    model === "quote"
                                        ? "Members ask you for a price. Discounts on this service show as a percentage, not a final price."
                                        : model === "free"
                                          ? "This service is free for customers."
                                          : undefined
                                }
                                error={err("pricing_model")} wide>
                                <Select
                                    id="offering-pricing"
                                    value={form.data.pricing_model}
                                    onChange={(v) => form.setData("pricing_model", v)}
                                    invalid={Boolean(err("pricing_model"))}
                                    describedBy={err("pricing_model") ? "offering-pricing_model-error" : undefined}
                                    options={pricingModels}
                                />
                            </Field>
                        )}
                        {needsPrice && (
                            <Field
                                id="offering-price"
                                label={model === "range" ? `Lowest ${words.price.toLowerCase()} (TZS)` : model === "starting_from" ? `Starting ${words.price.toLowerCase()} (TZS)` : `${words.price} (TZS)`}
                                optional={model === "fixed"}
                                error={err("price_tzs")}
                            >
                                <input id="offering-price" type="number" inputMode="numeric" min={1} step={1} value={form.data.price_tzs} onChange={set("price_tzs")} placeholder="e.g. 50000" className={inputClass} {...aria("price_tzs")} />
                            </Field>
                        )}
                        {model === "range" && (
                            <Field id="offering-price-max" label={`Highest ${words.price.toLowerCase()} (TZS)`} error={err("price_max_tzs")}>
                                <input id="offering-price-max" type="number" inputMode="numeric" min={1} step={1} value={form.data.price_max_tzs} onChange={set("price_max_tzs")} placeholder="e.g. 120000" className={inputClass} {...aria("price_max_tzs")} />
                            </Field>
                        )}

                        {branches.length > 0 && (
                            <BranchAvailability
                                branches={branches}
                                rows={form.data.branches}
                                isService={isService}
                                onChange={setBranch}
                                errors={form.errors}
                            />
                        )}

                        <Field id="offering-image" label={`${words.name.replace(/ name$/, "")} image`} optional hint="JPG, PNG or WebP, up to 2 MB." error={err("image")} wide>
                            <div className="flex items-center gap-4">
                                <span className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-slate-300">
                                    {preview && !form.data.remove_image ? <img src={preview} alt="" className="h-full w-full object-cover" /> : <ImagePlus size={20} />}
                                </span>
                                <div className="flex flex-wrap gap-2">
                                    <label className={`${secondaryButton} has-[:focus-visible]:outline-2`}>
                                        <ImagePlus size={15} /> {preview && !form.data.remove_image ? "Change photo" : "Choose photo"}
                                        <input id="offering-image" type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} className="sr-only" />
                                    </label>
                                    {editing && offering.image_url && !form.data.image && !form.data.remove_image && (
                                        <button type="button" onClick={() => form.setData("remove_image", true)} className="text-xs font-semibold text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline">
                                            Remove photo
                                        </button>
                                    )}
                                </div>
                            </div>
                        </Field>
                    </div>
                )}
            </form>
        </Dialog>
    );
}

/** Which branches sell this offering, with stock (products) or how many bookings fit at once (services) per branch. */
function BranchAvailability({ branches, rows, isService, onChange, errors }) {
    const countLabel = isService ? "Bookings at once" : "In stock";
    const groupError = errors.branches;

    return (
        <fieldset className="sm:col-span-2">
            <legend className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                Branches
                <InfoTip label="About branches">
                    {isService
                        ? "Untick a branch that doesn't offer this service. Bookings at once limits overlapping bookings at that branch; leave it empty for one at a time."
                        : "Untick a branch that doesn't sell this product. In stock is counted at that branch and goes down with each order; leave it empty if you don't count stock there."}
                </InfoTip>
            </legend>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {branches.map((branch, i) => {
                    const row = rows[i] || {};
                    const field = isService ? "capacity" : "stock_quantity";
                    const error = errors[`branches.${i}.${field}`] || errors[`branches.${i}.location_id`];
                    const id = `offering-branch-${branch.id}`;
                    return (
                        <li key={branch.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5">
                            <label htmlFor={id} className="flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm text-slate-900">
                                <input
                                    id={id}
                                    type="checkbox"
                                    checked={Boolean(row.available)}
                                    onChange={(e) => onChange(i, { available: e.target.checked })}
                                    className="h-4 w-4 shrink-0 accent-[#040D35]"
                                />
                                <span className="truncate">{branch.label}</span>
                            </label>
                            {row.available && (
                                <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                                    {countLabel}
                                    <input
                                        type="number"
                                        inputMode="numeric"
                                        min={isService ? 1 : 0}
                                        step={1}
                                        value={row[field] ?? ""}
                                        onChange={(e) => onChange(i, { [field]: e.target.value })}
                                        placeholder={isService ? "1" : "Not counted"}
                                        aria-invalid={Boolean(error) || undefined}
                                        aria-label={`${countLabel} at ${branch.label}`}
                                        className={`${inputClass} !h-10 w-28 text-right tabular-nums`}
                                    />
                                </label>
                            )}
                            {error && <p role="alert" className="basis-full text-xs font-medium text-rose-700">{error}</p>}
                        </li>
                    );
                })}
            </ul>
            {groupError && <p role="alert" className="mt-1.5 text-xs font-medium text-rose-700">{groupError}</p>}
        </fieldset>
    );
}
