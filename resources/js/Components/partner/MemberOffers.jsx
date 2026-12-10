import { router, useForm } from "@inertiajs/react";
import { Building2, CalendarDays, CircleAlert, Plus, Tag, Undo2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

const inputClass =
    "min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-base font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 transition focus:border-[#00289a] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#00289a]/10 sm:text-sm";
const cardClass = "rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]";
const primaryButton =
    "inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#00289a] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_1px_2px_rgba(0,40,154,0.25),inset_0_1px_0_rgba(255,255,255,0.14)] transition hover:bg-[#0032bd] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButton =
    "inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] disabled:cursor-not-allowed disabled:opacity-50";

// Where an offer stands, in the partner's words.
export const OFFER_STATE = {
    submitted: { label: "Waiting for RAVU", tone: "bg-amber-50 text-amber-800 ring-amber-200", note: "RAVU checks the wording in English and Swahili before it goes to members." },
    in_review: { label: "In review", tone: "bg-blue-50 text-blue-800 ring-blue-200", note: "RAVU is reviewing and approving this offer." },
    live: { label: "Live", tone: "bg-emerald-50 text-emerald-800 ring-emerald-200", note: "Members can use this code in the RAVU app now." },
    paused: { label: "Paused", tone: "bg-slate-100 text-slate-700 ring-slate-200", note: "RAVU paused this offer. Members cannot use it for now." },
    ended: { label: "Ended", tone: "bg-slate-100 text-slate-600 ring-slate-200", note: "The offer reached its end date." },
    declined: { label: "Not accepted", tone: "bg-rose-50 text-rose-800 ring-rose-200", note: null },
    withdrawn: { label: "Withdrawn", tone: "bg-slate-100 text-slate-500 ring-slate-200", note: "You withdrew this offer." },
};

const tzs = (minor) => `TSh ${Math.round((minor || 0) / 100).toLocaleString("en-GB")}`;
const day = (iso) => (iso ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(iso)) : "");
const todayInDar = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(new Date());
const plusDays = (date, n) => {
    const d = new Date(`${date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};

export default function MemberOffers({ offers = [], plans = [], audiences = [], vehicleTypes = [], canPropose, available = true, businessStatus, goToBusiness }) {
    const [composing, setComposing] = useState(false);
    const live = offers.filter((o) => o.state === "live").length;
    const waiting = offers.filter((o) => o.state === "submitted" || o.state === "in_review").length;

    return (
        <div className="space-y-6">
            <section className={`${cardClass} p-5 sm:p-8`}>
                <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
                    <div className="max-w-xl">
                        <h2 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">Partner offers</h2>
                        <p className="mt-2 text-sm leading-relaxed text-slate-600">
                            Propose a discount for RAVU members. Each offer gets its own code from your business name and the percentage, like{" "}
                            <span className="font-semibold text-slate-900">JUMAD10</span> for 10% off at Juma Garage. RAVU reviews the wording in English
                            and Swahili, then publishes it in the RAVU app.
                        </p>
                    </div>
                    {canPropose && !composing && (
                        <button type="button" onClick={() => setComposing(true)} className={`${primaryButton} shrink-0`}>
                            <Plus size={15} /> Propose an offer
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
                                : "RAVU needs to approve your business registration before you can propose partner offers."}
                        </p>
                        {available && businessStatus !== "suspended" && businessStatus !== "archived" && (
                            <button type="button" onClick={goToBusiness} className={`${secondaryButton} shrink-0`}>
                                <Building2 size={15} /> Business registration
                            </button>
                        )}
                    </div>
                )}
            </section>

            {composing && <OfferForm plans={plans} audiences={audiences} vehicleTypes={vehicleTypes} onClose={() => setComposing(false)} />}

            {offers.length === 0 && !composing ? (
                <section className={`${cardClass} flex flex-col items-center px-6 py-14 text-center`}>
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#00289a]/10 text-[#00289a]">
                        <Tag size={20} />
                    </span>
                    <p className="mt-4 text-sm font-semibold text-slate-900">No offers yet</p>
                    <p className="mt-1 max-w-sm text-sm text-slate-500">
                        {canPropose ? "Propose your first member discount. You will see its code and its progress here." : "Once your business is approved, your offers and their codes appear here."}
                    </p>
                </section>
            ) : (
                <ul className="space-y-3">
                    {offers.map((offer) => (
                        <OfferRow key={offer.id} offer={offer} />
                    ))}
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

function OfferRow({ offer }) {
    const state = OFFER_STATE[offer.state] || OFFER_STATE.submitted;
    const r = offer.redemptions;
    const withdraw = () => {
        if (!window.confirm(`Withdraw offer ${offer.code}? Its code will not be used again.`)) return;
        router.post(`/partner/offers/${offer.id}/withdraw`, {}, { preserveScroll: true });
    };

    return (
        <li className={`${cardClass} p-5 sm:p-6`}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="flex shrink-0 flex-col items-start gap-1.5 sm:w-40">
                    <span className="rounded-lg bg-[#040D35] px-3 py-1.5 text-base font-bold tracking-wide text-white">{offer.code}</span>
                    <span className="text-xs font-semibold text-slate-500">{offer.percent}% off</span>
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[15px] font-bold text-slate-950">{offer.title?.en}</h3>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${state.tone}`}>{state.label}</span>
                    </div>
                    <p className="mt-0.5 text-sm text-slate-500">{offer.title?.sw}</p>
                    <p className="mt-2 flex items-center gap-1.5 text-[13px] text-slate-600">
                        <CalendarDays size={14} className="text-slate-400" />
                        {day(offer.starts_at)} to {day(offer.ends_at)}
                        {offer.redemption_limit ? ` · up to ${offer.redemption_limit.toLocaleString("en-GB")} uses` : ""}
                    </p>
                    {(offer.state === "declined" && offer.decline_reason) ? (
                        <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-800">RAVU: {offer.decline_reason}</p>
                    ) : (
                        state.note && <p className="mt-2 text-[13px] text-slate-500">{state.note}</p>
                    )}
                </div>
                {offer.state === "submitted" && (
                    <button type="button" onClick={withdraw} className={`${secondaryButton} shrink-0`}>
                        <Undo2 size={14} /> Withdraw
                    </button>
                )}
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
            <label htmlFor={id} className="block text-[13px] font-semibold text-slate-800">
                {label}
            </label>
            {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
            <div className="mt-1.5">{children}</div>
            {error && (
                <p className="mt-1.5 text-xs font-medium text-rose-700" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}

function OfferForm({ plans, audiences, vehicleTypes = [], onClose }) {
    const today = todayInDar();
    const { data, setData, post, processing, errors, reset } = useForm({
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
    });
    // Driver targeting only applies when drivers can use the offer.
    const driversTargeted = data.audience === "all" || data.audience === "drivers";
    const [code, setCode] = useState(null);
    const firstField = useRef(null);
    const percent = Number(data.discount_percent);
    const validPercent = Number.isInteger(percent) && percent >= 1 && percent <= 100;

    useEffect(() => firstField.current?.focus(), []);

    // The code this offer would get, checked against codes already in use.
    useEffect(() => {
        if (!validPercent) {
            setCode(null);
            return undefined;
        }
        const timer = setTimeout(() => {
            window.axios.get("/partner/offers/code", { params: { percent } }).then(({ data: body }) => setCode(body.code)).catch(() => setCode(null));
        }, 250);
        return () => clearTimeout(timer);
    }, [percent, validPercent]);

    const togglePlan = (codeValue) =>
        setData("eligible_plans", data.eligible_plans.includes(codeValue) ? data.eligible_plans.filter((c) => c !== codeValue) : [...data.eligible_plans, codeValue]);

    const toggleVehicle = (value) =>
        setData("vehicle_types", data.vehicle_types.includes(value) ? data.vehicle_types.filter((v) => v !== value) : [...data.vehicle_types, value]);

    const changeAudience = (value) => {
        setData((current) => ({ ...current, audience: value, vehicle_types: value === "clients" ? [] : current.vehicle_types }));
    };

    const submit = (e) => {
        e.preventDefault();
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
                    <h3 className="text-lg font-bold text-slate-950">Propose an offer</h3>
                    <p className="mt-1 text-sm text-slate-600">RAVU publishes offers in English and Swahili, so both are needed.</p>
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
                    <Field id="offer-percent" label="Discount" error={errors.discount_percent}>
                        <div className="relative max-w-[180px]">
                            <input
                                ref={firstField}
                                id="offer-percent"
                                type="number"
                                inputMode="numeric"
                                min="1"
                                max="100"
                                value={data.discount_percent}
                                onChange={(e) => setData("discount_percent", e.target.value)}
                                className={`${inputClass} pr-9`}
                                placeholder="10"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm font-semibold text-slate-500">%</span>
                        </div>
                        {validPercent && (
                            <p className="mt-2 text-sm text-slate-600 lg:hidden">
                                Code: <span className="rounded-md bg-[#040D35] px-2 py-0.5 font-bold tracking-wide text-white">{code || "…"}</span>
                            </p>
                        )}
                    </Field>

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
                            <input id="offer-starts" type="date" min={today} value={data.starts_on} onChange={(e) => setData("starts_on", e.target.value)} className={inputClass} />
                        </Field>
                        <Field id="offer-ends" label="Ends" error={errors.ends_on}>
                            <input id="offer-ends" type="date" min={data.starts_on || today} value={data.ends_on} onChange={(e) => setData("ends_on", e.target.value)} className={inputClass} />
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
                            <legend className="text-[13px] font-semibold text-slate-800">Driver vehicle types</legend>
                            <p className="mt-0.5 text-xs text-slate-500">
                                {data.vehicle_types.length === 0 ? "None ticked: every driver." : "Only drivers of the ticked types can use this offer."}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {vehicleTypes.map((vehicle) => {
                                    const on = data.vehicle_types.includes(vehicle.value);
                                    return (
                                        <label key={vehicle.value} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${on ? "border-[#00289a] bg-[#00289a]/5 font-semibold text-[#00289a]" : "border-slate-200 text-slate-700"}`}>
                                            <input type="checkbox" className="accent-[#00289a]" checked={on} onChange={() => toggleVehicle(vehicle.value)} />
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
                            <legend className="text-[13px] font-semibold text-slate-800">Membership plans</legend>
                            {planHint && <p className="mt-0.5 text-xs text-slate-500">{planHint}</p>}
                            <div className="mt-2 flex flex-wrap gap-2">
                                {plans.map((plan) => {
                                    const on = data.eligible_plans.includes(plan.code);
                                    return (
                                        <label key={plan.code} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${on ? "border-[#00289a] bg-[#00289a]/5 font-semibold text-[#00289a]" : "border-slate-200 text-slate-700"}`}>
                                            <input type="checkbox" className="accent-[#00289a]" checked={on} onChange={() => togglePlan(plan.code)} />
                                            {plan.name}
                                        </label>
                                    );
                                })}
                            </div>
                            {errors.eligible_plans && <p className="mt-1.5 text-xs font-medium text-rose-700">{errors.eligible_plans}</p>}
                        </fieldset>
                    )}
                </div>

                <aside className="hidden h-fit rounded-2xl bg-[#040D35] p-5 text-white lg:sticky lg:top-24 lg:block">
                    <p className="text-xs font-semibold text-[#8FA9FF]">Discount code</p>
                    <p className="mt-2 break-all text-3xl font-bold tracking-wide" aria-live="polite">
                        {code || (validPercent ? "…" : "—")}
                    </p>
                    <p className="mt-3 text-[13px] leading-relaxed text-white/75">
                        {validPercent
                            ? "Members quote this code at your counter. It is confirmed when you submit and never reused."
                            : "Enter a percentage to see the code."}
                    </p>
                </aside>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
                <button type="submit" disabled={processing} className={primaryButton}>
                    {processing ? "Sending…" : "Send to RAVU for review"}
                </button>
                <button type="button" onClick={onClose} className={secondaryButton}>
                    Cancel
                </button>
            </div>
        </form>
    );
}
