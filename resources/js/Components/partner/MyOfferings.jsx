import { router, useForm } from "@inertiajs/react";
import { Archive, ArchiveRestore, Building2, CircleAlert, ImagePlus, Package, Pencil, Plus, Search, Wrench } from "lucide-react";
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
    available: { label: "Available", dot: "bg-[#4f7bff]" },
    limited: { label: "Limited availability", dot: "bg-amber-500" },
    unavailable: { label: "Currently unavailable", dot: "bg-slate-400" },
};

// Approval for an active offering; archived ones show as archived whatever their review said.
const displayStatus = (o) => (o.status === "archived" ? "archived" : o.review_status);

/**
 * "Products & Services": the partner's products and services. Each is added and reviewed on its own; a
 * business can register first and add its catalogue gradually. The wording, suggestions and the add/edit
 * form follow the business type chosen in Business Registration (see offeringProfiles.js).
 */
export default function MyOfferings({ offerings = [], categories = [], available = true, canManage = false, hasBusiness = false, businessStatus, offerTypes = [], businessType, initialQuery = "", goToBusiness }) {
    const profile = offeringProfile(businessType);
    const [query, setQuery] = useState(initialQuery);
    const [kind, setKind] = useState("all");
    const [status, setStatus] = useState("all");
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
        return offerings.filter((o) => {
            if (kind !== "all" && o.kind !== kind) return false;
            if (status === "all" ? o.status === "archived" : displayStatus(o) !== status) return false;
            return !q || [o.name, o.category, o.description].some((v) => (v || "").toLowerCase().includes(q));
        });
    }, [offerings, query, kind, status]);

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
        <div className="space-y-6">
            <section className={`${cardClass} p-5 sm:p-8`}>
                <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
                    <div className="max-w-xl">
                        <div className="flex items-center gap-2">
                            <h2 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">Products &amp; Services</h2>
                            <InfoTip label="About Products & Services">
                                {profile.intro} RAVU reviews each one before members see it. You can then give RAVU members a discount on the ones you
                                choose under Discounts &amp; Offers.
                            </InfoTip>
                        </div>
                        {businessType && <p className="mt-1 text-sm text-slate-500">{businessType}</p>}
                    </div>
                    {canManage && (
                        <button type="button" onClick={() => setEditing("new")} className={`${primaryButton} shrink-0`}>
                            <Plus size={15} /> {addLabel(profile, offerTypes)}
                        </button>
                    )}
                </div>

                {offerings.length > 0 && (
                    <dl className="mt-6 grid grid-cols-3 gap-3 border-t border-slate-100 pt-5 text-sm">
                        <Stat label="Listed" value={counts.all} />
                        <Stat label="Approved" value={counts.approved} />
                        <Stat label="Pending review" value={counts.pending} />
                    </dl>
                )}

                {blocked && (
                    <div className="mt-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="flex items-start gap-2.5 text-sm text-slate-700">
                            <CircleAlert size={16} className="mt-0.5 shrink-0 text-slate-500" />
                            {blocked}
                        </p>
                        {available && !hasBusiness && (
                            <button type="button" onClick={goToBusiness} className={`${secondaryButton} shrink-0`}>
                                <Building2 size={15} /> Business registration
                            </button>
                        )}
                    </div>
                )}
            </section>

            {offerings.length > 0 && (
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <label className="relative block w-full lg:max-w-xs">
                        <span className="sr-only">Search offerings</span>
                        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or category" className={`${inputClass} bg-white pl-10`} />
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                        <Segmented
                            label="Offering type"
                            value={kind}
                            onChange={setKind}
                            options={[["all", "All"], ["product", "Products", counts.product], ["service", "Services", counts.service]]}
                        />
                        <Select
                            id="offering-status"
                            aria-label="Status"
                            value={status}
                            onChange={setStatus}
                            className="w-48"
                            options={[["all", "All statuses"], ["approved", "Approved"], ["pending", "Pending review"], ["rejected", "Not approved"], ["archived", "Archived"]]}
                        />
                    </div>
                </div>
            )}

            {offerings.length === 0 ? (
                <section className={`${cardClass} flex flex-col items-center px-6 py-14 text-center`}>
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#111D38]/10 text-[#111D38]">
                        <Package size={20} />
                    </span>
                    <p className="mt-4 text-sm font-semibold text-slate-900">No products or services yet</p>
                    <p className="mt-1 max-w-sm text-sm text-slate-500">
                        {canManage
                            ? profile.empty
                            : "Once your business is registered, the products and services you add appear here."}
                    </p>
                    {canManage && (
                        <button type="button" onClick={() => setEditing("new")} className={`${primaryButton} mt-5`}>
                            <Plus size={15} /> {addLabel(profile, offerTypes)}
                        </button>
                    )}
                </section>
            ) : shown.length === 0 ? (
                <section className={`${cardClass} px-6 py-10 text-center`}>
                    <p className="text-sm font-semibold text-slate-900">No offerings match</p>
                    <p className="mt-1 text-sm text-slate-500">Try another search, type or status.</p>
                </section>
            ) : (
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {shown.map((offering) => (
                        <OfferingCard
                            key={offering.id}
                            offering={offering}
                            canManage={canManage}
                            onView={() => setViewing(offering)}
                            onEdit={() => setEditing(offering)}
                            onArchive={() => setArchiving(offering)}
                            onRestore={() => setArchived(offering, false)}
                        />
                    ))}
                </ul>
            )}

            {editing && <OfferingForm offering={editing === "new" ? null : editing} categories={categories} offerTypes={offerTypes} profile={profile} onClose={() => setEditing(null)} />}
            {viewing && (
                <OfferingDetails
                    offering={viewing}
                    canManage={canManage}
                    onClose={() => setViewing(null)}
                    onEdit={() => {
                        setEditing(viewing);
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
                    Members will no longer see it, and it stops counting towards your discounts. You can restore it later from the Archived filter.
                </ConfirmDialog>
            )}
        </div>
    );
}

/** "Add service", "Add product" or "Add product or service", from what the business usually adds. */
function addLabel(profile, offerTypes) {
    const only = offerTypes.length === 1 ? offerTypes[0] : profile.primary && offerTypes.length === 0 ? profile.primary : null;
    if (only === "service") return `Add ${profile.service.name.replace(/ name$/, "").toLowerCase()}`;
    if (only === "product") return `Add ${profile.product.name.replace(/ name$/, "").toLowerCase()}`;
    return "Add product or service";
}

function Stat({ label, value }) {
    return (
        <div>
            <dt className="text-xs font-medium text-slate-500">{label}</dt>
            <dd className="mt-1 text-xl font-bold tabular-nums text-slate-950">{value}</dd>
        </div>
    );
}

function OfferingCard({ offering, canManage, onView, onEdit, onArchive, onRestore }) {
    const Icon = KINDS[offering.kind]?.icon || Package;
    const availability = AVAILABILITY[offering.availability] || AVAILABILITY.available;
    const archived = offering.status === "archived";

    return (
        <li className={`${cardClass} flex flex-col overflow-hidden ${archived ? "opacity-75" : ""}`}>
            <button type="button" onClick={onView} className="group flex flex-1 cursor-pointer flex-col text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#111D38]">
                <div className="relative aspect-[16/9] w-full bg-slate-100">
                    {offering.image_url ? (
                        <img src={offering.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                        <span className="flex h-full w-full items-center justify-center text-slate-300">
                            <Icon size={30} />
                        </span>
                    )}
                    <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-bold text-slate-700 shadow-xs">
                        <Icon size={12} /> {KINDS[offering.kind]?.label}
                    </span>
                </div>
                <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 truncate text-sm font-bold text-slate-950 group-hover:underline">{offering.name}</p>
                        <StatusPill status={displayStatus(offering)} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{offering.category}</p>
                    <div className="mt-3 flex items-center justify-between gap-3 text-xs">
                        <span className="font-semibold text-slate-900">{offering.price_label || "No price listed"}</span>
                        <span className="inline-flex items-center gap-1.5 text-slate-500">
                            <span className={`h-1.5 w-1.5 rounded-full ${availability.dot}`} aria-hidden="true" />
                            {availability.label}
                        </span>
                    </div>
                    {offering.review_status === "rejected" && offering.review_reason && !archived && (
                        <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-800">
                            <span className="font-bold">RAVU&apos;s note: </span>
                            {offering.review_reason}
                        </p>
                    )}
                </div>
            </button>
            {canManage && (
                <div className="flex border-t border-slate-100 text-[13px] font-semibold">
                    {archived ? (
                        <button type="button" onClick={onRestore} className="flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 text-slate-700 transition hover:bg-slate-50">
                            <ArchiveRestore size={14} /> Restore
                        </button>
                    ) : (
                        <>
                            <button type="button" onClick={onEdit} className="flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 text-slate-700 transition hover:bg-slate-50">
                                <Pencil size={14} /> Edit
                            </button>
                            <span className="w-px bg-slate-100" aria-hidden="true" />
                            <button type="button" onClick={onArchive} className="flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800">
                                <Archive size={14} /> Archive
                            </button>
                        </>
                    )}
                </div>
            )}
        </li>
    );
}

function OfferingDetails({ offering, canManage, onClose, onEdit }) {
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
                    <span className="font-bold">RAVU&apos;s note: </span>
                    {offering.review_reason}
                </p>
            )}
            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                <Detail label="Price" value={offering.price_label || "No price listed"} />
                {offering.kind === "service" && <Detail label="Pricing model" value={pricing} />}
                <Detail label="Availability" value={availability.label} />
                <Detail label="Last updated" value={offering.updated_at ? new Date(offering.updated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"} />
                <div className="sm:col-span-2">
                    <Detail label="Description" value={offering.description || "No description"} />
                </div>
            </dl>
        </Dialog>
    );
}

function Detail({ label, value }) {
    return (
        <div>
            <dt className="text-xs font-medium text-slate-500">{label}</dt>
            <dd className="mt-1 whitespace-pre-line font-medium text-slate-900">{value}</dd>
        </div>
    );
}

const OTHER_CATEGORY = "__other__";

function OfferingForm({ offering, categories, offerTypes = [], profile, onClose }) {
    const editing = Boolean(offering);
    // A business that offers only products (or only services) starts there, then its type's usual kind;
    // it can still pick the other.
    const startKind = offerTypes.length === 1 ? offerTypes[0] : profile.primary || "";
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
    });
    const [preview, setPreview] = useState(offering?.image_url || null);
    const isService = form.data.kind === "service";
    const words = isService ? profile.service : profile.product;
    // The business type's pricing models, plus whatever an offering being edited already uses.
    const pricingModels = PRICING_MODELS.filter(([key]) => profile.service.pricing.includes(key) || key === offering?.pricing_model);
    // RAVU's product categories (and the partner's own); the business type's usual ones only when RAVU has none.
    const categoryList = categories.length ? categories : words.categories;
    const knownCategory = (name) => categoryList.some((c) => c.toLowerCase() === name.trim().toLowerCase());
    const [customCategory, setCustomCategory] = useState(Boolean(offering?.category) && !knownCategory(offering.category));
    const categoryOptions = [...categoryList.map((c) => [c, c]), [OTHER_CATEGORY, "Other (type your own)"]];
    // A listed category saved in another spelling shows as that list entry.
    const listedCategory = customCategory ? OTHER_CATEGORY : categoryList.find((c) => c.toLowerCase() === form.data.category.trim().toLowerCase()) || form.data.category;
    const chooseCategory = (value) => {
        const other = value === OTHER_CATEGORY;
        setCustomCategory(other);
        form.setData("category", other ? "" : value);
    };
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
            title={editing ? `Edit ${offering.name}` : addLabel(profile, offerTypes)}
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
                    <legend className="mb-2 text-xs font-bold text-slate-700">What are you adding?</legend>
                    <div className="grid grid-cols-2 gap-3">
                        {Object.entries(KINDS)
                            .sort(([a], [b]) => (b === profile.primary) - (a === profile.primary))
                            .map(([key, { label, icon: Icon }]) => (
                            <label
                                key={key}
                                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-[#111D38]/10 ${
                                    form.data.kind === key ? "border-[#111D38] bg-[#111D38]/[0.03]" : "border-slate-200 hover:border-slate-300"
                                }`}
                            >
                                <input type="radio" name="kind" aria-label={label} value={key} checked={form.data.kind === key} onChange={chooseKind} className="sr-only" data-autofocus={!editing && key === (profile.primary || "product") ? true : undefined} />
                                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${form.data.kind === key ? "bg-[#111D38] text-white" : "bg-slate-100 text-slate-500"}`}>
                                    <Icon size={17} />
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="text-sm font-bold text-slate-950">{label}</span>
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
                                value={listedCategory}
                                onChange={chooseCategory}
                                placeholder="Choose a category"
                                options={categoryOptions}
                                invalid={Boolean(err("category")) && !customCategory}
                                describedBy={err("category") ? "offering-category-error" : undefined}
                            />
                            {customCategory && (
                                <input
                                    type="text"
                                    maxLength={60}
                                    value={form.data.category}
                                    onChange={set("category")}
                                    placeholder="Name your category"
                                    aria-label="Your category"
                                    autoFocus
                                    className={`${inputClass} mt-2`}
                                    {...aria("category")}
                                />
                            )}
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
