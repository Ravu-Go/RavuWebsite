import { router, useForm } from "@inertiajs/react";
import { Ban, Building2, CalendarDays, CircleAlert, Pause, Pencil, Play, Plus, Power, Tag, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import InfoTip from "../InfoTip";

const inputClass =
    "min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-base font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 transition focus:border-[#111D38] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#111D38]/10 sm:text-sm";
const cardClass = "rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]";
const primaryButton =
    "inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#111D38] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_1px_2px_rgba(17,29,56,0.25),inset_0_1px_0_rgba(255,255,255,0.14)] transition hover:bg-[#1c2d57] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111D38] disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButton =
    "inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111D38] disabled:cursor-not-allowed disabled:opacity-50";

// Where an offer stands, in the partner's words.
export const OFFER_STATE = {
    submitted: { label: "Waiting for RAVU", tone: "bg-amber-50 text-amber-800 ring-amber-200", note: "RAVU checks the wording in English and Swahili before it goes to members." },
    in_review: { label: "In review", tone: "bg-blue-50 text-blue-800 ring-blue-200", note: "RAVU is reviewing and approving this offer." },
    live: { label: "Live", tone: "bg-emerald-50 text-emerald-800 ring-emerald-200", note: "Members can use this code in the RAVU app now." },
    paused: { label: "Paused", tone: "bg-amber-50 text-amber-800 ring-amber-200", note: "RAVU paused this offer. Members cannot use it for now. Contact RAVU support to resume it." },
    disabled: { label: "Disabled", tone: "bg-slate-100 text-slate-600 ring-slate-200", note: "You disabled this offer. Members cannot see or use it in the RAVU app." },
    ended: { label: "Ended", tone: "bg-slate-100 text-slate-600 ring-slate-200", note: "The offer reached its end date." },
    declined: { label: "Not accepted", tone: "bg-rose-50 text-rose-800 ring-rose-200", note: null },
    withdrawn: { label: "Withdrawn", tone: "bg-slate-100 text-slate-500 ring-slate-200", note: "You withdrew this offer." },
};

// Offers the partner switched off for good (or withdrew) live under the Disabled tab.
const isDisabled = (offer) => offer.state === "disabled" || offer.state === "withdrawn";

const tzs = (minor) => `TSh ${Math.round((minor || 0) / 100).toLocaleString("en-GB")}`;
const shillings = (amount) => `TZS ${Math.round(Number(amount) || 0).toLocaleString("en-GB")}`;

/** The member price for a known price, worked out like the server's DiscountCalculator (the server's figure is what members see). */
export function memberPrice(price, d) {
    if (!price || price < 1) return null;
    if (d.min_purchase_tzs && price < Number(d.min_purchase_tzs)) return null;
    let saved = d.discount_type === "amount" ? Number(d.discount_amount_tzs) || 0 : Math.floor((price * (Number(d.discount_percent) || 0)) / 100);
    if (d.max_discount_tzs) saved = Math.min(saved, Number(d.max_discount_tzs));
    saved = Math.max(0, Math.min(saved, price));
    return { original: price, saved, member_price: price - saved };
}

/** "Oil change", "Category: Tyres", "Everything except Car wash". */
function targetSummary(discount, offerings) {
    if (!discount) return "Everything you offer";
    const names = (ids) => ids.map((id) => offerings.find((o) => o.id === id)?.name).filter(Boolean);
    const except = names(discount.excluded_offering_ids || []);
    const tail = except.length ? ` except ${except.join(", ")}` : "";
    if (discount.target_type === "offering") return names(discount.target_offering_ids || []).join(", ") || "Chosen offerings";
    if (discount.target_type === "category") return `All ${discount.target_category}${tail}`;
    return `Everything you offer${tail}`;
}
const day = (iso) => (iso ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(iso)) : "");
const todayInDar = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(new Date());
const plusDays = (date, n) => {
    const d = new Date(`${date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};

export default function MemberOffers({
    offers = [],
    plans = [],
    audiences = [],
    vehicleTypes = [],
    canPropose,
    available = true,
    businessStatus,
    goToBusiness,
    offerings = [],
    branches = [],
    targeting = false,
    goToOfferings,
}) {
    const activeOfferings = offerings.filter((o) => o.status === "active");
    const formProps = { plans, audiences, vehicleTypes, offerings: activeOfferings, branches, targeting, goToOfferings };
    const [composing, setComposing] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [chosenTab, setTab] = useState("active");
    const active = offers.filter((o) => !isDisabled(o));
    const disabled = offers.filter(isDisabled);
    // The Disabled tab only shows while there is something in it.
    const tab = disabled.length > 0 ? chosenTab : "active";
    const shown = tab === "disabled" ? disabled : active;
    const live = offers.filter((o) => o.state === "live").length;
    const waiting = offers.filter((o) => o.state === "submitted" || o.state === "in_review").length;

    return (
        <div className="space-y-6">
            <section className={`${cardClass} p-5 sm:p-8`}>
                <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
                    <div className="max-w-xl">
                        <div className="flex items-center gap-2">
                            <h2 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">Discounts &amp; Offers</h2>
                            <InfoTip label="About Discounts and Offers">
                                Choose exactly what RAVU members get a discount on: one product or service, a whole category, or everything you offer. Each
                                discount gets its own code, like <span className="font-semibold">JUMAD10</span> for 10% off at Juma Garage, and members
                                show it at your counter.
                            </InfoTip>
                        </div>
                    </div>
                    {canPropose && !composing && (
                        <button type="button" onClick={() => setComposing(true)} className={`${primaryButton} shrink-0`}>
                            <Plus size={15} /> Create discount
                        </button>
                    )}
                </div>

                {offers.length > 0 && (
                    <dl className="mt-6 grid grid-cols-3 gap-3 border-t border-slate-100 pt-5 text-sm">
                        <Stat label="Live now" value={live} />
                        <Stat label="With RAVU" value={waiting} />
                        <Stat label="All offers" value={offers.length} />
                    </dl>
                )}

                {!canPropose && (
                    <div className="mt-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="flex items-start gap-2.5 text-sm text-slate-700">
                            <CircleAlert size={16} className="mt-0.5 shrink-0 text-slate-500" />
                            {!available
                                ? "Partner offers open here shortly. Talk to the RAVU team in the meantime."
                                : businessStatus === "suspended" || businessStatus === "archived"
                                ? `Your business is ${businessStatus}, so it cannot propose offers. Contact RAVU support.`
                                : "RAVU needs to approve your business registration before you can create discounts for members."}
                        </p>
                        {available && businessStatus !== "suspended" && businessStatus !== "archived" && (
                            <button type="button" onClick={goToBusiness} className={`${secondaryButton} shrink-0`}>
                                <Building2 size={15} /> Business registration
                            </button>
                        )}
                    </div>
                )}
            </section>

            {composing && <OfferForm {...formProps} onClose={() => setComposing(false)} />}

            {disabled.length > 0 && (
                <div role="tablist" aria-label="Offer lists" className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                    {[
                        ["active", "Active", active.length],
                        ["disabled", "Disabled", disabled.length],
                    ].map(([key, label, count]) => (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={tab === key}
                            onClick={() => setTab(key)}
                            className={`inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-lg px-3.5 text-[13px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111D38] ${
                                tab === key ? "bg-[#111D38] text-white" : "text-slate-600 hover:bg-slate-50 hover:text-slate-950"
                            }`}
                        >
                            {label}
                            <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${tab === key ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>{count}</span>
                        </button>
                    ))}
                </div>
            )}

            {offers.length > 0 && shown.length === 0 && !composing ? (
                <section className={`${cardClass} px-6 py-10 text-center`}>
                    <p className="text-sm font-semibold text-slate-900">{tab === "disabled" ? "No disabled offers" : "No active offers"}</p>
                    <p className="mt-1 text-sm text-slate-500">
                        {tab === "disabled" ? "Offers you disable move here. You can turn them back on until they end." : "All your offers are disabled. Turn one back on from the Disabled tab, or propose a new one."}
                    </p>
                </section>
            ) : offers.length === 0 && !composing ? (
                <section className={`${cardClass} flex flex-col items-center px-6 py-14 text-center`}>
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#111D38]/10 text-[#111D38]">
                        <Tag size={20} />
                    </span>
                    <p className="mt-4 text-sm font-semibold text-slate-900">No discounts yet</p>
                    <p className="mt-1 max-w-sm text-sm text-slate-500">
                        {canPropose
                            ? "Create your first member discount, for example 15% off oil changes. You will see its code and how members use it here."
                            : "Once your business is approved, your discounts and their codes appear here."}
                    </p>
                </section>
            ) : (
                <ul className="space-y-3">
                    {shown.map((offer) =>
                        editingId === offer.id ? (
                            <li key={offer.id}>
                                <OfferForm offer={offer} {...formProps} onClose={() => setEditingId(null)} />
                            </li>
                        ) : (
                            <OfferRow key={offer.id} offer={offer} canEdit={canPropose} offerings={offerings} branches={branches} onEdit={() => setEditingId(offer.id)} />
                        ),
                    )}
                </ul>
            )}
        </div>
    );
}

function Stat({ label, value }) {
    return (
        <div>
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="mt-0.5 text-xl font-bold tabular-nums text-slate-950">{value}</dd>
        </div>
    );
}

function OfferRow({ offer, canEdit, onEdit, offerings = [], branches = [] }) {
    const state = OFFER_STATE[offer.state] || OFFER_STATE.submitted;
    const r = offer.redemptions;
    const [busy, setBusy] = useState(false);
    const act = (action, question) => {
        if (question && !window.confirm(question)) return;
        router.post(`/partner/offers/${offer.id}/${action}`, {}, { preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false) });
    };
    const remove = () => {
        if (!window.confirm(`Delete offer ${offer.code}? It is switched off in the RAVU app and removed from your offers. This cannot be undone, and the code will not be used again.`)) return;
        router.delete(`/partner/offers/${offer.id}`, { preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false) });
    };
    // Only an offer no member has used can change or go: used offers keep the terms members were shown.
    const changeable = !offer.used && offer.state !== "withdrawn" && offer.state !== "declined";
    const pausedByPartner = offer.state === "paused" && offer.paused_by === "partner";
    const ended = offer.ends_at && new Date(offer.ends_at) <= new Date();
    const note = pausedByPartner ? "You paused this offer. Members cannot use it until you resume it." : state.note;

    return (
        <li className={`${cardClass} p-5 sm:p-6`}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="flex shrink-0 flex-col items-start gap-1.5 sm:w-40">
                    <span className="rounded-lg bg-[#111D38] px-3 py-1.5 text-base font-bold tracking-wide text-white">{offer.code}</span>
                    <span className="text-xs font-semibold text-slate-500">{offer.discount?.label || `${offer.percent}% off`}</span>
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[15px] font-bold text-slate-950">{offer.title?.en}</h3>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${state.tone}`}>{state.label}</span>
                        {(note || (offer.used && (offer.state === "live" || offer.state === "paused"))) && !(offer.state === "declined" && offer.decline_reason) && (
                            <InfoTip label={`About the ${state.label} status`}>
                                {note}
                                {offer.used && (offer.state === "live" || offer.state === "paused") && (
                                    <span className={note ? "mt-1.5 block" : undefined}>
                                        Members have used this code, so its terms stay as they are. To change them, disable it and propose a new offer.
                                    </span>
                                )}
                            </InfoTip>
                        )}
                    </div>
                    <p className="mt-0.5 text-sm text-slate-500">{offer.title?.sw}</p>
                    <p className="mt-2 text-[13px] text-slate-700">
                        <span className="font-semibold text-slate-900">Covers: </span>
                        {targetSummary(offer.discount, offerings)}
                        {offer.discount?.location_ids?.length > 0 && (
                            <span className="text-slate-500">
                                {" "}· at {offer.discount.location_ids.map((id) => branches.find((b) => b.id === id)?.label).filter(Boolean).join(", ")}
                            </span>
                        )}
                        {offer.discount?.min_purchase_tzs ? <span className="text-slate-500"> · minimum purchase {shillings(offer.discount.min_purchase_tzs)}</span> : null}
                    </p>
                    {offer.targets?.some((t) => t.preview) && (
                        <ul className="mt-2 flex flex-wrap gap-2">
                            {offer.targets.filter((t) => t.preview).slice(0, 3).map((t) => (
                                <li key={t.id} className="rounded-lg bg-slate-50 px-2.5 py-1 text-xs text-slate-600 ring-1 ring-inset ring-slate-200">
                                    {t.name}: <span className="text-slate-400 line-through">{shillings(t.preview.original)}</span>{" "}
                                    <span className="font-bold text-slate-900">{shillings(t.preview.member_price)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                    <p className="mt-2 flex items-center gap-1.5 text-[13px] text-slate-600">
                        <CalendarDays size={14} className="text-slate-400" />
                        {day(offer.starts_at)} to {day(offer.ends_at)}
                        {offer.redemption_limit ? ` · up to ${offer.redemption_limit.toLocaleString("en-GB")} uses` : ""}
                    </p>
                    {offer.state === "declined" && offer.decline_reason && (
                        <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-800">RAVU: {offer.decline_reason}</p>
                    )}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-stretch">
                    {offer.state === "live" && (
                        <button type="button" onClick={() => act("pause")} disabled={busy} className={secondaryButton}>
                            <Pause size={14} /> Pause offer
                        </button>
                    )}
                    {pausedByPartner && !ended && (
                        <button type="button" onClick={() => act("resume")} disabled={busy} className={primaryButton}>
                            <Play size={14} /> Resume offer
                        </button>
                    )}
                    {(offer.state === "live" || offer.state === "paused" || offer.state === "ended") && (
                        <button
                            type="button"
                            onClick={() => act("disable", `Disable offer ${offer.code}? Members will no longer see or use it, and it moves to your Disabled tab. You can turn it back on later.`)}
                            disabled={busy}
                            className={secondaryButton}
                        >
                            <Ban size={14} /> Disable
                        </button>
                    )}
                    {offer.state === "disabled" && !ended && (
                        <button type="button" onClick={() => act("reactivate")} disabled={busy} className={secondaryButton}>
                            <Power size={14} /> Turn back on
                        </button>
                    )}
                    {changeable && canEdit && (
                        <button type="button" onClick={onEdit} disabled={busy} className={secondaryButton}>
                            <Pencil size={14} /> Edit
                        </button>
                    )}
                    {changeable && (
                        <button type="button" onClick={remove} disabled={busy} className={`${secondaryButton} !text-rose-700 hover:!border-rose-200 hover:!bg-rose-50`}>
                            <Trash2 size={14} /> Delete
                        </button>
                    )}
                </div>
            </div>

            {r && (
                <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-4">
                    <Stat label="Confirmed uses" value={r.counts.confirmed} />
                    <Stat label="Waiting for confirmation" value={r.counts.pending + r.counts.disputed} />
                    <div>
                        <dt className="text-xs text-slate-500">Members saved</dt>
                        <dd className="mt-0.5 text-base font-bold tabular-nums text-slate-950">{tzs(r.confirmed.saving_minor)}</dd>
                    </div>
                    <div>
                        <dt className="text-xs text-slate-500">Members paid you</dt>
                        <dd className="mt-0.5 text-base font-bold tabular-nums text-slate-950">{tzs(r.confirmed.paid_minor)}</dd>
                    </div>
                </dl>
            )}
        </li>
    );
}

function Field({ id, label, hint, error, children }) {
    return (
        <div>
            <div className="flex items-center gap-1.5">
                <label htmlFor={id} className="text-[13px] font-semibold text-slate-800">
                    {label}
                </label>
                {hint && <InfoTip label={`About ${label}`}>{hint}</InfoTip>}
            </div>
            <div className="mt-1.5">{children}</div>
            {error && (
                <p className="mt-1.5 text-xs font-medium text-rose-700" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}

// A Dar es Salaam calendar day (YYYY-MM-DD) from an ISO time.
const darDay = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(new Date(iso));

function OfferForm({ offer = null, plans, audiences, vehicleTypes = [], offerings = [], branches = [], targeting = false, goToOfferings, onClose }) {
    const today = todayInDar();
    const editing = offer !== null;
    const d = offer?.discount || {};
    const targetFields = {
        discount_type: d.type || "percent",
        discount_amount_tzs: d.amount_tzs ? String(d.amount_tzs) : "",
        target_type: d.target_type || (targeting && offerings.length ? "offering" : "business"),
        target_offering_ids: d.target_offering_ids || [],
        target_category: d.target_category || "",
        excluded_offering_ids: d.excluded_offering_ids || [],
        location_ids: d.location_ids || [],
        min_purchase_tzs: d.min_purchase_tzs ? String(d.min_purchase_tzs) : "",
        max_discount_tzs: d.max_discount_tzs ? String(d.max_discount_tzs) : "",
    };
    const { data, setData, post, put, transform, processing, errors, reset } = useForm(
        editing
            ? {
                  ...targetFields,
                  discount_percent: offer.percent ? String(offer.percent) : "",
                  title_en: offer.title?.en || "",
                  title_sw: offer.title?.sw || "",
                  terms_en: offer.terms?.en || "",
                  terms_sw: offer.terms?.sw || "",
                  audience: offer.audience || "all",
                  vehicle_types: offer.vehicle_types || [],
                  eligible_plans: offer.eligible_plans || [],
                  starts_on: darDay(offer.starts_at),
                  ends_on: darDay(offer.ends_at),
                  redemption_limit: offer.redemption_limit ? String(offer.redemption_limit) : "",
              }
            : {
                  ...targetFields,
                  discount_percent: "",
                  title_en: "",
                  title_sw: "",
                  terms_en: "",
                  terms_sw: "",
                  audience: "all",
                  vehicle_types: [],
                  eligible_plans: [],
                  starts_on: today,
                  ends_on: plusDays(today, 30),
                  redemption_limit: "",
              },
    );
    // An offer that already started keeps its start date; a new start cannot be in the past.
    const minStart = editing && data.starts_on < today ? data.starts_on : today;
    // Driver targeting only applies when drivers can use the offer.
    const driversTargeted = data.audience === "all" || data.audience === "drivers";
    const [code, setCode] = useState(null);
    const firstField = useRef(null);
    const percent = Number(data.discount_percent);
    const amount = Number(data.discount_amount_tzs);
    const isAmount = data.discount_type === "amount";
    const validPercent = isAmount ? Number.isInteger(amount) && amount >= 1 : Number.isInteger(percent) && percent >= 1 && percent <= 100;
    const codeValue = isAmount ? amount : percent;

    useEffect(() => {
        if (!editing) firstField.current?.focus();
    }, [editing]);

    // The code this offer would get, checked against codes already in use.
    useEffect(() => {
        if (editing) {
            setCode(offer.code);
            return undefined;
        }
        if (!validPercent) {
            setCode(null);
            return undefined;
        }
        const timer = setTimeout(() => {
            window.axios
                .get("/partner/offers/code", { params: { type: data.discount_type, value: codeValue } })
                .then(({ data: body }) => setCode(body.code))
                .catch(() => setCode(null));
        }, 250);
        return () => clearTimeout(timer);
    }, [codeValue, data.discount_type, validPercent, editing, offer]);

    const togglePlan = (codeValue) =>
        setData("eligible_plans", data.eligible_plans.includes(codeValue) ? data.eligible_plans.filter((c) => c !== codeValue) : [...data.eligible_plans, codeValue]);

    const toggleVehicle = (value) =>
        setData("vehicle_types", data.vehicle_types.includes(value) ? data.vehicle_types.filter((v) => v !== value) : [...data.vehicle_types, value]);

    const changeAudience = (value) => {
        setData((current) => ({ ...current, audience: value, vehicle_types: value === "clients" ? [] : current.vehicle_types }));
    };

    const submit = (e) => {
        e.preventDefault();
        const clean = (all) => {
            const { discount_type, discount_percent, discount_amount_tzs, target_type, target_offering_ids, target_category, excluded_offering_ids, location_ids, min_purchase_tzs, max_discount_tzs, ...rest } = all;
            const out = { ...rest };
            // The discount is part of the code, so an edit never sends it.
            if (!editing) {
                out.discount_type = discount_type;
                if (discount_type === "amount") out.discount_amount_tzs = discount_amount_tzs;
                else out.discount_percent = discount_percent;
            }
            if (targeting) {
                out.target_type = target_type;
                if (target_type === "offering") out.target_offering_ids = target_offering_ids;
                if (target_type === "category") out.target_category = target_category;
                if (target_type !== "offering") out.excluded_offering_ids = excluded_offering_ids;
                out.location_ids = location_ids;
                out.min_purchase_tzs = min_purchase_tzs;
                if (discount_type !== "amount") out.max_discount_tzs = max_discount_tzs;
            }
            return out;
        };
        transform(clean);
        if (editing) {
            put(`/partner/offers/${offer.id}`, { preserveScroll: true, onSuccess: () => onClose() });
            return;
        }
        post("/partner/offers", {
            preserveScroll: true,
            onSuccess: () => {
                reset();
                onClose();
            },
        });
    };

    const planHint = useMemo(() => (data.eligible_plans.length === 0 ? "None ticked: every membership plan." : null), [data.eligible_plans]);

    return (
        <form onSubmit={submit} noValidate className={`${cardClass} p-5 sm:p-8`}>
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                    <h3 className="flex items-center gap-2 text-lg font-bold text-slate-950">
                        {editing ? `Edit discount ${offer.code}` : "Create a discount"}
                        <InfoTip label="About this form">
                            {editing
                                ? "Changes go live for members as soon as you save. The discount stays the same because it is part of the code."
                                : "Choose what it covers and how much members save. RAVU shows it in English and Swahili, so both are needed."}
                        </InfoTip>
                    </h3>
                </div>
                <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Close the offer form">
                    <X size={18} />
                </button>
            </div>

            {errors.offer && (
                <p className="mt-5 flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
                    <CircleAlert size={16} className="mt-0.5 shrink-0" /> {errors.offer}
                </p>
            )}

            <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
                <div className="space-y-5">
                    {targeting && (
                        <TargetPicker data={data} setData={setData} errors={errors} offerings={offerings} goToOfferings={goToOfferings} />
                    )}

                    <fieldset>
                        <legend className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                            Discount
                            {editing && <InfoTip label="About the discount">The discount is part of the code. For a different discount, create a new one.</InfoTip>}
                        </legend>
                        {targeting && !editing && (
                            <div className="mt-2 inline-flex rounded-xl border border-slate-200 bg-white p-1" role="radiogroup" aria-label="Kind of discount">
                                {[["percent", "Percentage"], ["amount", "Fixed amount"]].map(([key, label]) => (
                                    <button
                                        key={key}
                                        type="button"
                                        role="radio"
                                        aria-checked={data.discount_type === key}
                                        onClick={() => setData("discount_type", key)}
                                        className={`min-h-[34px] cursor-pointer rounded-lg px-3 text-[13px] font-semibold transition ${data.discount_type === key ? "bg-[#111D38] text-white" : "text-slate-600 hover:bg-slate-50"}`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        )}
                        <div className="mt-2 grid gap-4 sm:grid-cols-3">
                            {isAmount ? (
                                <Field id="offer-amount" label="Amount off (TZS)" error={errors.discount_amount_tzs}>
                                    <input
                                        ref={firstField}
                                        id="offer-amount"
                                        type="number"
                                        inputMode="numeric"
                                        min="1"
                                        value={data.discount_amount_tzs}
                                        onChange={(e) => setData("discount_amount_tzs", e.target.value)}
                                        readOnly={editing}
                                        className={`${inputClass} ${editing ? "cursor-not-allowed text-slate-500" : ""}`}
                                        placeholder="5000"
                                    />
                                </Field>
                            ) : (
                                <Field id="offer-percent" label="Percentage off" error={errors.discount_percent}>
                                    <div className="relative">
                                        <input
                                            ref={firstField}
                                            id="offer-percent"
                                            type="number"
                                            inputMode="numeric"
                                            min="1"
                                            max="100"
                                            value={data.discount_percent}
                                            onChange={(e) => setData("discount_percent", e.target.value)}
                                            readOnly={editing}
                                            className={`${inputClass} pr-9 ${editing ? "cursor-not-allowed text-slate-500" : ""}`}
                                            placeholder="10"
                                        />
                                        <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm font-semibold text-slate-500">%</span>
                                    </div>
                                </Field>
                            )}
                            {targeting && (
                                <Field id="offer-min" label="Minimum purchase (optional)" error={errors.min_purchase_tzs}>
                                    <input id="offer-min" type="number" inputMode="numeric" min="1" value={data.min_purchase_tzs} onChange={(e) => setData("min_purchase_tzs", e.target.value)} className={inputClass} placeholder="No minimum" />
                                </Field>
                            )}
                            {targeting && !isAmount && (
                                <Field id="offer-max" label="Maximum discount (optional)" error={errors.max_discount_tzs}>
                                    <input id="offer-max" type="number" inputMode="numeric" min="1" value={data.max_discount_tzs} onChange={(e) => setData("max_discount_tzs", e.target.value)} className={inputClass} placeholder="No cap" />
                                </Field>
                            )}
                        </div>
                        {validPercent && (
                            <p className="mt-2 text-sm text-slate-600 lg:hidden">
                                Code: <span className="rounded-md bg-[#111D38] px-2 py-0.5 font-bold tracking-wide text-white">{code || "…"}</span>
                            </p>
                        )}
                    </fieldset>

                    {targeting && <DiscountPreview data={data} offerings={offerings} />}

                    {targeting && branches.length > 1 && (
                        <fieldset>
                            <legend className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                                Branches
                                <InfoTip label="About branches">{data.location_ids.length === 0 ? "None ticked: every branch." : "Only the ticked branches give this discount."}</InfoTip>
                            </legend>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {branches.map((b) => {
                                    const on = data.location_ids.includes(b.id);
                                    return (
                                        <label key={b.id} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${on ? "border-[#111D38] bg-[#111D38]/5 font-semibold text-[#111D38]" : "border-slate-200 text-slate-700"}`}>
                                            <input type="checkbox" className="accent-[#111D38]" checked={on} onChange={() => setData("location_ids", on ? data.location_ids.filter((id) => id !== b.id) : [...data.location_ids, b.id])} />
                                            {b.label}
                                        </label>
                                    );
                                })}
                            </div>
                            {errors.location_ids && <p className="mt-1.5 text-xs font-medium text-rose-700">{errors.location_ids}</p>}
                        </fieldset>
                    )}

                    <div className="grid gap-5 sm:grid-cols-2">
                        <Field id="offer-title-en" label="Title in English" error={errors.title_en}>
                            <input id="offer-title-en" value={data.title_en} onChange={(e) => setData("title_en", e.target.value)} maxLength={255} className={inputClass} placeholder="10% off oil changes" />
                        </Field>
                        <Field id="offer-title-sw" label="Title in Swahili" error={errors.title_sw}>
                            <input id="offer-title-sw" value={data.title_sw} onChange={(e) => setData("title_sw", e.target.value)} maxLength={255} className={inputClass} placeholder="Punguzo la 10% kwa kubadilisha oili" />
                        </Field>
                        <Field id="offer-terms-en" label="Terms in English" hint="What it covers and what members must show." error={errors.terms_en}>
                            <textarea id="offer-terms-en" rows={4} value={data.terms_en} onChange={(e) => setData("terms_en", e.target.value)} maxLength={4000} className={inputClass} />
                        </Field>
                        <Field id="offer-terms-sw" label="Terms in Swahili" hint="The same terms, in Swahili." error={errors.terms_sw}>
                            <textarea id="offer-terms-sw" rows={4} value={data.terms_sw} onChange={(e) => setData("terms_sw", e.target.value)} maxLength={4000} className={inputClass} />
                        </Field>
                    </div>

                    <div className="grid gap-5 sm:grid-cols-3">
                        <Field id="offer-starts" label="Starts" error={errors.starts_on}>
                            <input id="offer-starts" type="date" min={minStart} value={data.starts_on} onChange={(e) => setData("starts_on", e.target.value)} className={inputClass} />
                        </Field>
                        <Field id="offer-ends" label="Ends" error={errors.ends_on}>
                            <input id="offer-ends" type="date" min={data.starts_on > today ? data.starts_on : today} value={data.ends_on} onChange={(e) => setData("ends_on", e.target.value)} className={inputClass} />
                        </Field>
                        <Field id="offer-limit" label="Most uses (optional)" error={errors.redemption_limit}>
                            <input id="offer-limit" type="number" inputMode="numeric" min="1" value={data.redemption_limit} onChange={(e) => setData("redemption_limit", e.target.value)} className={inputClass} placeholder="No limit" />
                        </Field>
                    </div>

                    <Field id="offer-audience" label="Who can use it" error={errors.audience}>
                        <select id="offer-audience" value={data.audience} onChange={(e) => changeAudience(e.target.value)} className={`${inputClass} max-w-xs`}>
                            {audiences.map((a) => (
                                <option key={a.value} value={a.value}>
                                    {a.label}
                                </option>
                            ))}
                        </select>
                    </Field>

                    {driversTargeted && vehicleTypes.length > 0 && (
                        <fieldset>
                            <legend className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                                Driver vehicle types
                                <InfoTip label="About driver vehicle types">
                                    {data.vehicle_types.length === 0 ? "None ticked: every driver." : "Only drivers of the ticked types can use this offer."}
                                </InfoTip>
                            </legend>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {vehicleTypes.map((vehicle) => {
                                    const on = data.vehicle_types.includes(vehicle.value);
                                    return (
                                        <label key={vehicle.value} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${on ? "border-[#111D38] bg-[#111D38]/5 font-semibold text-[#111D38]" : "border-slate-200 text-slate-700"}`}>
                                            <input type="checkbox" className="accent-[#111D38]" checked={on} onChange={() => toggleVehicle(vehicle.value)} />
                                            {vehicle.label}
                                        </label>
                                    );
                                })}
                            </div>
                            {errors.vehicle_types && <p className="mt-1.5 text-xs font-medium text-rose-700">{errors.vehicle_types}</p>}
                        </fieldset>
                    )}

                    {plans.length > 0 && (
                        <fieldset>
                            <legend className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                                Membership plans
                                {planHint && <InfoTip label="About membership plans">{planHint}</InfoTip>}
                            </legend>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {plans.map((plan) => {
                                    const on = data.eligible_plans.includes(plan.code);
                                    return (
                                        <label key={plan.code} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${on ? "border-[#111D38] bg-[#111D38]/5 font-semibold text-[#111D38]" : "border-slate-200 text-slate-700"}`}>
                                            <input type="checkbox" className="accent-[#111D38]" checked={on} onChange={() => togglePlan(plan.code)} />
                                            {plan.name}
                                        </label>
                                    );
                                })}
                            </div>
                            {errors.eligible_plans && <p className="mt-1.5 text-xs font-medium text-rose-700">{errors.eligible_plans}</p>}
                        </fieldset>
                    )}
                </div>

                <aside className="hidden h-fit rounded-2xl bg-[#111D38] p-5 text-white lg:sticky lg:top-24 lg:block">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#a9beff]">
                        Discount code
                        <InfoTip tone="dark" label="About the discount code">
                            {editing
                                ? "This code stays the same when you edit the offer."
                                : validPercent
                                ? "Members quote this code at your counter. It is confirmed when you submit and never reused."
                                : isAmount ? "Enter the amount off to see the code." : "Enter a percentage to see the code."}
                        </InfoTip>
                    </p>
                    <p className="mt-2 break-all text-3xl font-bold tracking-wide" aria-live="polite">
                        {code || (validPercent ? "…" : "—")}
                    </p>
                </aside>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
                <button type="submit" disabled={processing} className={primaryButton}>
                    {processing ? (editing ? "Saving…" : "Creating…") : editing ? "Save changes" : "Create discount"}
                </button>
                <button type="button" onClick={onClose} className={secondaryButton}>
                    Cancel
                </button>
            </div>
        </form>
    );
}

const TARGETS = [
    ["offering", "Individual offering", "One or more products or services you choose, e.g. Oil change: 15% off."],
    ["category", "Category", "Every offering in one of your categories, e.g. all maintenance services: 10% off."],
    ["business", "Business-wide", "Everything you offer, with exclusions if needed, e.g. 5% off all products and services."],
];

/** What the discount covers: chosen offerings, a category, or the whole business with exclusions. */
function TargetPicker({ data, setData, errors, offerings, goToOfferings }) {
    const [search, setSearch] = useState("");
    const categories = [...new Set(offerings.map((o) => o.category))].sort((a, b) => a.localeCompare(b));
    const toggle = (field, id) => setData(field, data[field].includes(id) ? data[field].filter((x) => x !== id) : [...data[field], id]);
    const inScope =
        data.target_type === "category" ? offerings.filter((o) => o.category.toLowerCase() === data.target_category.toLowerCase()) : offerings;
    const listed = inScope.filter((o) => !search.trim() || `${o.name} ${o.category}`.toLowerCase().includes(search.trim().toLowerCase()));
    const field = data.target_type === "offering" ? "target_offering_ids" : "excluded_offering_ids";

    return (
        <fieldset>
            <legend className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                What does this discount cover?
                <InfoTip label="About what the discount covers">A discount only applies to what you choose here, never automatically to everything.</InfoTip>
            </legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {TARGETS.map(([key, label, hint]) => {
                    const disabled = key !== "business" && offerings.length === 0;
                    return (
                        <label
                            key={key}
                            className={`flex cursor-pointer flex-col rounded-xl border p-3 transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-[#111D38]/10 ${
                                data.target_type === key ? "border-[#111D38] bg-[#111D38]/[0.03]" : "border-slate-200 hover:border-slate-300"
                            } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
                        >
                            <input
                                type="radio"
                                name="target_type"
                                aria-label={label}
                                value={key}
                                checked={data.target_type === key}
                                disabled={disabled}
                                onChange={() => setData((d) => ({ ...d, target_type: key, excluded_offering_ids: [], target_offering_ids: key === "offering" ? d.target_offering_ids : [] }))}
                                className="sr-only"
                            />
                            <span className="flex items-center gap-1.5">
                                <span className="text-sm font-bold text-slate-950">{label}</span>
                                <InfoTip label={`About ${label}`}>{hint}</InfoTip>
                            </span>
                        </label>
                    );
                })}
            </div>
            {offerings.length === 0 && (
                <p className="mt-2 text-xs text-slate-600">
                    To discount particular products or services, add them first under{" "}
                    <button type="button" onClick={goToOfferings} className="font-semibold text-[#111D38] underline underline-offset-2">
                        My Offerings
                    </button>
                    .
                </p>
            )}
            {errors.target_type && (
                <p className="mt-2 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-800" role="alert">
                    <CircleAlert size={15} className="mt-0.5 shrink-0" /> {errors.target_type}
                </p>
            )}

            {data.target_type === "category" && (
                <div className="mt-3 max-w-xs">
                    <Field id="offer-category" label="Category" error={errors.target_category}>
                        <select id="offer-category" value={data.target_category} onChange={(e) => setData("target_category", e.target.value)} className={inputClass}>
                            <option value="">Choose a category</option>
                            {categories.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </Field>
                </div>
            )}

            {offerings.length > 0 && (data.target_type === "offering" || inScope.length > 0) && (data.target_type !== "category" || data.target_category) && (
                <div className="mt-3 rounded-xl border border-slate-200">
                    <div className="flex flex-col gap-2 border-b border-slate-100 p-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-[13px] font-semibold text-slate-800">
                            {data.target_type === "offering" ? "Choose offerings" : "Exclude offerings (optional)"}
                            <span className="ml-1.5 font-normal text-slate-500">{data[field].length} selected</span>
                        </p>
                        {inScope.length > 6 && (
                            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" aria-label="Search offerings" className={`${inputClass} min-h-[36px] py-1.5 sm:max-w-[200px]`} />
                        )}
                    </div>
                    <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto">
                        {listed.map((o) => (
                            <li key={o.id}>
                                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-slate-50">
                                    <input type="checkbox" className="accent-[#111D38]" checked={data[field].includes(o.id)} onChange={() => toggle(field, o.id)} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate font-medium text-slate-900">{o.name}</span>
                                        <span className="block truncate text-xs text-slate-500">
                                            {o.category} · {o.price_label || "No price listed"}
                                            {o.review_status !== "approved" && " · members see it once RAVU approves it"}
                                        </span>
                                    </span>
                                </label>
                            </li>
                        ))}
                        {listed.length === 0 && <li className="px-3 py-3 text-sm text-slate-500">No offerings match.</li>}
                    </ul>
                    {(errors.target_offering_ids || errors.excluded_offering_ids) && (
                        <p className="px-3 pb-3 text-xs font-medium text-rose-700" role="alert">
                            {errors.target_offering_ids || errors.excluded_offering_ids}
                        </p>
                    )}
                </div>
            )}
        </fieldset>
    );
}

/** A live preview of what members pay. Only fixed prices get a member price; other services say how the discount applies. */
function DiscountPreview({ data, offerings }) {
    const excluded = new Set(data.excluded_offering_ids);
    const covered =
        data.target_type === "offering"
            ? offerings.filter((o) => data.target_offering_ids.includes(o.id))
            : data.target_type === "category"
              ? offerings.filter((o) => data.target_category && o.category.toLowerCase() === data.target_category.toLowerCase() && !excluded.has(o.id))
              : offerings.filter((o) => !excluded.has(o.id));
    const value = data.discount_type === "amount" ? Number(data.discount_amount_tzs) : Number(data.discount_percent);
    if (!value || covered.length === 0) return null;
    const off = data.discount_type === "amount" ? `${shillings(value)} off` : `${value}% off`;

    return (
        <section aria-live="polite" className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <h4 className="text-[13px] font-semibold text-slate-800">What members see</h4>
            <ul className="mt-2 space-y-2">
                {covered.slice(0, 5).map((o) => {
                    const known = o.pricing_model === "fixed" && o.price_tzs ? o.price_tzs : null;
                    const calc = memberPrice(known, data);
                    return (
                        <li key={o.id} className="rounded-lg bg-white p-3 text-[13px] ring-1 ring-inset ring-slate-200">
                            <p className="font-semibold text-slate-900">{o.name}</p>
                            {calc ? (
                                <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-slate-600 sm:grid-cols-4">
                                    <div><dt className="text-[11px] text-slate-500">Original price</dt><dd className="font-medium tabular-nums">{shillings(calc.original)}</dd></div>
                                    <div><dt className="text-[11px] text-slate-500">Discount</dt><dd className="font-medium">{off}</dd></div>
                                    <div><dt className="text-[11px] text-slate-500">RAVU member price</dt><dd className="font-bold tabular-nums text-slate-950">{shillings(calc.member_price)}</dd></div>
                                    <div><dt className="text-[11px] text-slate-500">Amount saved</dt><dd className="font-medium tabular-nums">{shillings(calc.saved)}</dd></div>
                                </dl>
                            ) : (
                                <p className="mt-1 text-slate-600">
                                    {known && data.min_purchase_tzs && known < Number(data.min_purchase_tzs)
                                        ? `Below the minimum purchase, so no discount at ${shillings(known)}.`
                                        : `${off} the final price${o.price_label ? ` (${o.price_label})` : ""}. No member price is shown because the price isn't fixed.`}
                                </p>
                            )}
                        </li>
                    );
                })}
            </ul>
            {covered.length > 5 && <p className="mt-2 text-xs text-slate-500">and {covered.length - 5} more.</p>}
        </section>
    );
}
