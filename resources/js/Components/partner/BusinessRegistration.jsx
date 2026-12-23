import { router, useForm, usePage } from "@inertiajs/react";
import {
    ArrowLeft,
    ArrowRight,
    Building2,
    CheckCircle2,
    CircleAlert,
    Clock,
    Copy,
    Crosshair,
    ExternalLink,
    Eye,
    ImageIcon,
    FileText,
    Loader2,
    Lock,
    MapPin,
    Package,
    Plus,
    Save,
    ShieldAlert,
    ShieldCheck,
    Star,
    Trash2,
    Upload,
    Wrench,
} from "lucide-react";
import InfoTip from "../InfoTip";
import { cardClass, Field, inputClass, primaryButton, secondaryButton } from "./portalUi";
import { DeleteBusinessCard } from "./DangerZone";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import TinInput from "./TinInput";
import Select from "../Select";

export const card = `${cardClass} p-5 sm:p-6`;

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const formatDate = (iso) => (iso ? dateFormat.format(new Date(iso)) : "");
const formatSize = (bytes) =>
    bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1).replace(/\.0$/, "")} MB` : `${Math.max(1, Math.round((bytes || 0) / 1024))} KB`;

// Photos are made smaller in the browser before upload: a phone photo of a certificate is often
// several MB, more than many web servers accept by default (nginx: 1 MB). 2400px stays readable.
const PHOTO_TARGET_BYTES = 900 * 1024;
const PHOTO_MAX_SIDE = 2400;

async function shrinkPhoto(file, { targetBytes = PHOTO_TARGET_BYTES, maxSide = PHOTO_MAX_SIDE } = {}) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size <= targetBytes || typeof createImageBitmap !== "function") return file;
    let bitmap;
    try {
        bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
        return file;
    }
    let scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    let quality = 0.85;
    let blob = null;
    for (let attempt = 0; attempt < 6; attempt++) {
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff"; // PNG transparency becomes white, not black
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
        if (blob && blob.size <= targetBytes) break;
        if (quality > 0.66) quality -= 0.1;
        else scale *= 0.8;
    }
    bitmap.close?.();
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "document"}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
}

function uploadError(err) {
    const status = err?.response?.status;
    const errors = err?.response?.data?.errors;
    if (status === 422 && errors) return (errors.file || errors.business || Object.values(errors)[0])?.[0] || "The file could not be uploaded.";
    if (status === 413) {
        return "This file exceeds the maximum upload size. Choose a smaller file, or take a photo of the document.";
    }
    if (status === 419) return "Your session has expired. Refresh the page and try again.";
    if (status === 401 || status === 403) return "You are signed out. Sign in again, then upload the file.";
    if (!err?.response) return "Could not reach RAVU. Check your connection and try again.";
    return "The upload did not go through. Please try again.";
}

const tomorrow = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);

/** Review states, as RAVU staff set them in the RAVU Admin console. */
export const BUSINESS_STATUS = {
    none: { label: "Not registered", short: "To do", pill: "bg-slate-100 text-slate-700 ring-slate-500/15", box: "border-slate-200/90 bg-white", text: "Register your business so RAVU can review it and set up your partner offers." },
    incomplete: { label: "Documents needed", short: "Add docs", pill: "bg-sky-50 text-sky-700 ring-sky-600/20", box: "border-sky-200/80 bg-sky-50/50", text: "Your details are saved. Upload your TIN certificate and business licence, plus the licence of each branch that has its own, for initial verification. Other documents can follow within 7 days." },
    pending: { label: "Waiting for RAVU review", short: "In review", pill: "bg-amber-50 text-amber-800 ring-amber-600/20", box: "border-amber-200/80 bg-amber-50/50", text: "RAVU is checking your details and documents. Keep them up to date: any change goes back for review." },
    approved: { label: "Approved", short: "Approved", pill: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", box: "border-emerald-200/80 bg-emerald-50/50", text: "Your business is approved. RAVU will agree your partner offers with you." },
    rejected: { label: "Changes needed", short: "Changes needed", pill: "bg-rose-50 text-rose-700 ring-rose-600/20", box: "border-rose-200/80 bg-rose-50/50", text: "RAVU could not approve the business yet. Fix what is noted below, then save to send it for review again." },
    suspended: { label: "Suspended", short: "Suspended", pill: "bg-slate-100 text-slate-800 ring-slate-600/20", box: "border-slate-300 bg-slate-100/70", text: "This business is suspended. Contact RAVU to make changes." },
    archived: { label: "Archived", short: "Archived", pill: "bg-slate-100 text-slate-800 ring-slate-600/20", box: "border-slate-300 bg-slate-100/70", text: "This business is archived. Contact RAVU to make changes." },
};

/** How far the partner is: details saved, documents uploaded, branches listed, RAVU's decision. */
export function registrationProgress(business, documents) {
    const required = documents.filter((d) => d.required);
    const uploaded = required.filter((d) => d.file).length;
    // A branch with its own licence needs that licence attached too.
    const ownLicences = (business?.locations || []).filter((l) => !l.uses_business_licence);
    const branchLicencesMissing = ownLicences.filter((l) => !l.licence_file).length;
    const businessDocumentsDone = Boolean(business) && uploaded === required.length;
    const documentsDone = businessDocumentsDone && branchLicencesMissing === 0;
    // A pending business is only really with RAVU once every required document is in.
    const status = !business ? "none" : business.status === "pending" && !documentsDone ? "incomplete" : business.status;
    return {
        status,
        detailsDone: Boolean(business),
        uploaded,
        requiredCount: required.length,
        businessDocumentsDone,
        documentsDone,
        branchLicencesNeeded: ownLicences.length,
        branches: business?.locations?.length || 0,
        branchLicencesMissing,
    };
}

export function BusinessPanel({ business, documents, categories, areas, documentLimitKb = 5120, goToBranches, goToOfferings }) {
    const { business_available: available = true, documents_available: documentsAvailable = true } = usePage().props;
    const progress = registrationProgress(business, documents);
    const status = BUSINESS_STATUS[progress.status] || BUSINESS_STATUS.pending;
    const locked = Boolean(business?.locked);

    const steps = [
        { label: "Business details", note: progress.detailsDone ? "Saved" : "Name, TIN and licence", done: progress.detailsDone },
        { label: "Required documents", note: `${progress.uploaded} of ${progress.requiredCount} uploaded`, done: progress.businessDocumentsDone },
        {
            label: "Branches",
            note: progress.branchLicencesMissing
                ? `${progress.branchLicencesMissing} branch ${progress.branchLicencesMissing === 1 ? "licence" : "licences"} missing`
                : progress.branches
                  ? `${progress.branches} listed`
                  : "Where members can visit",
            done: progress.branches > 0 && progress.branchLicencesMissing === 0,
        },
        { label: "RAVU review", note: status.short, done: progress.status === "approved" },
    ];
    const activeStepIndex = steps.findIndex((s) => !s.done);

    if (!available) return <RegistrationUnavailable />;

    return (
        <div className="space-y-6">
            {/* Step progress strip */}
            <nav aria-label="Registration progress" className="overflow-hidden rounded-xl border border-slate-200 bg-slate-200/70">
                <ol className="grid grid-cols-2 gap-px lg:grid-cols-4">
                    {steps.map((step, i) => {
                        const isCurrent = i === activeStepIndex;
                        return (
                            <li
                                key={step.label}
                                aria-current={isCurrent ? "step" : undefined}
                                className={`flex min-w-0 items-center gap-3 px-4 py-3.5 sm:px-5 sm:py-4 ${
                                    isCurrent ? "bg-[#EBF3FE]" : "bg-white"
                                }`}
                            >
                                <span
                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-semibold ${
                                        step.done
                                            ? "bg-emerald-600 text-white"
                                            : isCurrent
                                              ? "bg-[#040D35] text-white"
                                              : "bg-slate-100 text-slate-500"
                                    }`}
                                >
                                    {step.done ? <CheckCircle2 size={16} /> : i + 1}
                                </span>
                                <div className="min-w-0">
                                    <p className="truncate text-xs font-semibold text-slate-950">{step.label}</p>
                                    <p className="truncate text-[11px] font-medium text-slate-500">{step.note}</p>
                                </div>
                            </li>
                        );
                    })}
                </ol>
            </nav>

            {/* Status banner */}
            <div className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-start sm:gap-4 sm:p-5 ${status.box}`}>
                <span className={`inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-3 py-1 text-[11px] font-semibold ring-1 ring-inset ${status.pill}`}>
                    {locked ? <Lock size={12} /> : <Building2 size={12} />}
                    {status.label}
                </span>
                <div className="min-w-0 flex-1 text-xs leading-relaxed text-slate-700">
                    <p className="font-medium">{status.text}</p>
                    {business?.review_reason && (
                        <div className="mt-2.5 rounded-xl border border-slate-200/80 bg-white/90 p-3.5 text-slate-800 shadow-2xs">
                            <span className="font-semibold text-slate-950">RAVU&apos;s note: </span>
                            {business.review_reason}
                        </div>
                    )}
                </div>
            </div>

            {/* First-time onboarding hero: what to gather before filling in the form */}
            {progress.status === "none" && <OnboardingHero documents={documents} />}

            <div className="grid gap-6 xl:grid-cols-12 xl:items-start">
                <BusinessDetailsForm business={business} categories={categories} areas={areas} locked={locked} goToOfferings={goToOfferings} goToBranches={goToBranches} />
                <DocumentsCard business={business} documents={documents} available={documentsAvailable} locked={locked} progress={progress} limitKb={documentLimitKb} goToBranches={goToBranches} />
            </div>

            <DeleteBusinessCard business={business} />
        </div>
    );
}

export function RegistrationUnavailable() {
    return (
        <div role="alert" className={`${card} p-6 text-sm text-slate-700`}>
            <p className="font-semibold">Business registration could not be loaded.</p>
            <p className="mt-2">Please retry to view your saved details and documents.</p>
            <button type="button" className={`${secondaryButton} mt-4`} onClick={() => router.reload()}>Retry</button>
        </div>
    );
}

function OnboardingHero({ documents }) {
    const requiredDocs = documents.filter((d) => d.required);
    return (
        <section className={`${cardClass} p-6 sm:p-8`}>
            <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
                <div className="lg:col-span-7">
                    <span className="inline-flex items-center rounded-full bg-[#EBF3FE] px-3 py-1.5 text-xs font-semibold text-[#040D35]">
                        Step 1 of 4 · about 5 minutes
                    </span>
                    <h2 className="mt-4 flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
                        Add your business details
                        <InfoTip label="About adding your business details">
                            Fill in the form below with the details exactly as registered with TRA and your licensing authority. Once saved, you upload your documents and RAVU starts the review.
                        </InfoTip>
                    </h2>
                </div>
                <div className="lg:col-span-5 lg:border-l lg:border-slate-200 lg:pl-6">
                    <h3 className="text-sm font-semibold text-slate-900">Have these ready</h3>
                    <ul className="mt-3 space-y-2 text-sm text-slate-700">
                        {["TIN from your TRA certificate", "Business licence number and its expiry date", requiredDocs.length ? requiredDocs.map((d) => d.label).join(", ") : "Your supporting documents"].map((item) => (
                            <li key={item} className="flex items-start gap-2">
                                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-600" />
                                <span>{item}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </section>
    );
}

/** What a business can say it offers: the type a new offering starts on, never a limit on what it can add. */
const OFFER_TYPES = [
    { value: "product", label: "Products", hint: "Things you sell, e.g. tyres or engine oil.", icon: Package },
    { value: "service", label: "Services", hint: "Work you do, e.g. repairs or insurance.", icon: Wrench },
];

/** The business details form, one step at a time. `fields` lists the form keys each step owns, so errors land on the right step. */
const DETAIL_STEPS = [
    { key: "about", title: "About your business", short: "About", fields: ["name", "business_type", "business_category", "offer_types", "description"] },
    { key: "registration", title: "Registration and contact", short: "Registration", fields: ["brela_number", "tin", "phone"] },
    {
        key: "location",
        title: "Location and hours",
        short: "Location",
        fields: ["region", "district", "area_code", "address", "latitude", "longitude", "coverage", "coverage_regions", "operating_hours"],
    },
    { key: "confirm", title: "Check and confirm", short: "Confirm", fields: ["consent_confirmed"] },
];
const stepOfField = (field) => DETAIL_STEPS.findIndex((s) => s.fields.some((f) => field === f || field.startsWith(`${f}.`)));

/** Quick checks before moving on, so a missing field shows on its own step instead of after the last one. The server still checks everything. */
function stepProblems(index, data) {
    const problems = {};
    const blank = (v) => !String(v ?? "").trim();
    if (index === 0) {
        if (blank(data.name)) problems.name = "Enter your business name.";
        if (blank(data.business_type)) problems.business_type = "Choose your business category.";
        if (blank(data.business_category)) problems.business_category = "Choose or add your business type.";
        if (!data.offer_types.length) problems.offer_types = "Choose products, services or both.";
    }
    if (index === 1) {
        if (blank(data.brela_number)) problems.brela_number = "Enter your BRELA registration number.";
        if (String(data.tin).replace(/\D/g, "").length !== 9) problems.tin = "Enter the 9 digits of your TIN.";
        if (blank(data.phone)) problems.phone = "Enter your business phone number.";
    }
    if (index === 2) {
        if (blank(data.region)) problems.region = "Choose your region.";
        if (blank(data.district)) problems.district = "Choose your district.";
        if (blank(data.area_code)) problems.area_code = "Choose your RAVU area.";
        if (blank(data.address)) problems.address = "Enter your physical address.";
        if (data.coverage === "regions" && !data.coverage_regions.length) problems.coverage_regions = "Choose the regions you serve.";
    }
    return problems;
}

function BusinessDetailsForm({ business, categories, areas, locked, goToOfferings, goToBranches }) {
    const form = useForm({
        name: business?.name || "",
        business_type: business?.business_type || "",
        business_category: business?.business_category || "",
        description: business?.description || "",
        offer_types: business?.offer_types || [],
        phone: business?.phone || "",
        address: business?.address || "",
        area_code: business?.area_code || "",
        tin: business?.tin || "",
        brela_number: business?.brela_number || "",
        region: business?.region || "",
        district: business?.district || "",
        latitude: business?.latitude ?? "",
        longitude: business?.longitude ?? "",
        coverage: business?.coverage || "",
        coverage_regions: business?.coverage_regions || [],
        operating_hours: hoursForForm(business?.operating_hours),
        consent_confirmed: Boolean(business),
    });
    const { errors, business_types: businessTypes = [], category_types: categoryTypes = {}, regions = {} } = usePage().props;
    const regionNames = Object.keys(regions);
    const set = (field) => (e) => form.setData(field, e.target.type === "checkbox" ? e.target.checked : e.target.value);
    // A category the RAVU catalogue links to a type is offered under that type only; the rest under every type.
    const typeOf = (category) => categoryTypes[String(category || "").trim().toLowerCase()];
    const categoryOptions = form.data.business_type ? categories.filter((c) => !typeOf(c) || typeOf(c) === form.data.business_type) : categories;
    const chooseType = (e) => {
        const type = e.target.value;
        const linked = typeOf(form.data.business_category);
        form.setData((data) => ({ ...data, business_type: type, business_category: linked && linked !== type ? "" : data.business_category }));
    };
    const toggleType = (value) => (e) =>
        form.setData("offer_types", OFFER_TYPES.map((t) => t.value).filter((v) => (v === value ? e.target.checked : form.data.offer_types.includes(v))));
    const offerTypesError = form.errors.offer_types || form.errors["offer_types.0"] || form.errors["offer_types.1"];
    // One step at a time. A new business moves forward with Next; a saved one can open any step and save from each.
    const lastStep = DETAIL_STEPS.length - 1;
    const [step, setStep] = useState(0);
    const [reached, setReached] = useState(business ? lastStep : 0);
    const formTop = useRef(null);
    const stepErrors = (index) => Object.keys(form.errors).filter((field) => stepOfField(field) === index).length;
    const goTo = (index) => {
        setStep(index);
        setReached((r) => Math.max(r, index));
        requestAnimationFrame(() => {
            const top = formTop.current;
            if (top && top.getBoundingClientRect().top < 64) top.scrollIntoView({ behavior: "smooth", block: "start" });
        });
    };
    const next = () => {
        const problems = stepProblems(step, form.data);
        form.clearErrors(...DETAIL_STEPS[step].fields.filter((f) => !problems[f]));
        if (Object.keys(problems).length) {
            form.setError(problems);
            return;
        }
        goTo(step + 1);
    };
    // Enter in a text field means Next on the steps before the last (those steps have no submit button for the browser to press).
    const enterMovesOn = (e) => {
        if (e.key !== "Enter" || e.defaultPrevented || !(e.target instanceof HTMLInputElement) || ["checkbox", "radio", "file"].includes(e.target.type)) return;
        if (business || step === lastStep) return;
        e.preventDefault();
        next();
    };
    const submit = (e) => {
        e.preventDefault();
        // Enter in a field moves a new registration on rather than sending it half-filled.
        if (!business && step < lastStep) {
            next();
            return;
        }
        form.post("/partner/business", {
            preserveScroll: true,
            onError: (errs) => {
                const first = Math.min(...Object.keys(errs).map(stepOfField).filter((i) => i >= 0));
                if (Number.isFinite(first) && first !== step) goTo(first);
            },
            onSuccess: (page) => {
                if (!business && page.props.business && page.props.business_available !== false) {
                    requestAnimationFrame(() => {
                        document.getElementById('business-documents')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        document.getElementById('business-documents-title')?.focus({ preventScroll: true });
                    });
                }
            },
        });
    };

    return (
        <form ref={formTop} onSubmit={submit} onKeyDown={enterMovesOn} noValidate className={`${card} min-w-0 scroll-mt-20 space-y-7 sm:p-7 xl:col-span-8`}>
            <div className="sticky top-16 z-10 -mx-5 flex flex-col justify-between gap-3 rounded-t-2xl border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur-md sm:-mx-7 sm:flex-row sm:items-center sm:px-7">
                <div>
                    <div className="flex items-center gap-2">
                        <h2 className="text-lg font-semibold tracking-tight text-slate-950">Business details</h2>
                        <InfoTip label="About business details">
                            Enter them as registered with TRA and your licensing authority. Use the details shown on your official registration and licensing documents.
                        </InfoTip>
                        {business && form.isDirty && (
                            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-amber-800 ring-1 ring-inset ring-amber-600/20">
                                Unsaved
                            </span>
                        )}
                    </div>
                </div>
                {business && (
                    <button type="submit" disabled={locked || form.processing} className={`${primaryButton} self-start sm:self-auto`}>
                        {form.processing ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                        <span>Save changes</span>
                    </button>
                )}
            </div>

            <DetailSteps current={step} reached={reached} errorsIn={stepErrors} onSelect={goTo} />
            {errors?.business && (
                <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-700">
                    <CircleAlert size={15} className="mt-0.5 shrink-0" />
                    <span>{errors.business}</span>
                </p>
            )}

            <fieldset disabled={locked} className="space-y-6">
                <legend className="sr-only">Business registration details</legend>

                {step === 0 && (
                <>
                <FormSection title="Business identity">
                    <Field id="biz-name" label="Business name" error={form.errors.name} wide>
                        <input
                            id="biz-name"
                            type="text"
                            autoComplete="organization"
                            value={form.data.name}
                            onChange={set("name")}
                            aria-invalid={Boolean(form.errors.name)}
                            aria-describedby={form.errors.name ? "biz-name-error" : undefined}
                            className={inputClass}
                        />
                    </Field>
                    <LogoField business={business} locked={locked} />
                </FormSection>

                <FormSection title="Category and type">
                    <Field id="biz-type" label="Business category" hint="The broad section members find you under on RAVU, e.g. Maintenance & repairs." error={form.errors.business_type}>
                        <Select
                            id="biz-type"
                            value={form.data.business_type}
                            onChange={(type) => chooseType({ target: { value: type } })}
                            placeholder="Choose a category"
                            invalid={Boolean(form.errors.business_type)}
                            describedBy={form.errors.business_type ? "biz-type-error" : undefined}
                            options={[...(form.data.business_type && !businessTypes.includes(form.data.business_type) ? [form.data.business_type] : []), ...businessTypes].map((type) => [type, type])}
                        />
                    </Field>
                    <Field id="biz-category" label="Business type" hint="The specific kind of business, e.g. Car wash. Type your own if it isn't listed." error={form.errors.business_category}>
                        <Select
                            id="biz-category"
                            creatable
                            value={form.data.business_category}
                            options={categoryOptions.map((c) => [c, c])}
                            onChange={(value) => form.setData("business_category", value)}
                            placeholder="Choose or add your type"
                            invalid={Boolean(form.errors.business_category)}
                            describedBy={form.errors.business_category ? "biz-category-error" : undefined}
                        />
                    </Field>
                    <fieldset className="sm:col-span-2" aria-describedby={offerTypesError ? "biz-offer-types-error" : undefined}>
                        <legend className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                            What does your business offer?
                            <InfoTip label="About what your business offers">Tick both if you do both. You add the actual products and services under Products &amp; Services.</InfoTip>
                        </legend>
                        <div className="grid gap-3 sm:grid-cols-2">
                            {OFFER_TYPES.map(({ value, label, hint, icon: Icon }) => {
                                const checked = form.data.offer_types.includes(value);
                                return (
                                    <label
                                        key={value}
                                        className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition ${
                                            checked ? "border-[#040D35] bg-[#EBF3FE]" : offerTypesError ? "border-rose-300" : "border-slate-200 hover:border-slate-300"
                                        }`}
                                    >
                                        <input type="checkbox" aria-label={label} checked={checked} onChange={toggleType(value)} className="h-4 w-4 shrink-0 rounded border-slate-300 accent-[#040D35]" />
                                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${checked ? "bg-[#040D35] text-white" : "bg-slate-100 text-slate-500"}`}>
                                            <Icon size={17} />
                                        </span>
                                        <span className="flex min-w-0 items-center gap-1.5">
                                            <span className="text-sm font-semibold text-slate-900">{label}</span>
                                            <InfoTip label={`About ${label}`}>{hint}</InfoTip>
                                        </span>
                                    </label>
                                );
                            })}
                        </div>
                        {offerTypesError && (
                            <p id="biz-offer-types-error" role="alert" className="mt-1.5 flex items-start gap-1 text-xs font-medium text-rose-700">
                                <CircleAlert size={13} className="mt-0.5 shrink-0" />
                                <span>{offerTypesError}</span>
                            </p>
                        )}
                    </fieldset>
                    <Field id="biz-description" label="Business Description" optional error={form.errors.description} wide>
                        <textarea
                            id="biz-description"
                            rows={3}
                            placeholder="Briefly describe your business and the products or services you provide."
                            value={form.data.description}
                            onChange={set("description")}
                            aria-invalid={Boolean(form.errors.description)}
                            aria-describedby={form.errors.description ? "biz-description-error" : undefined}
                            className={inputClass}
                        />
                    </Field>
                </FormSection>
                </>
                )}

                {step === 1 && (
                <>
                <FormSection title="Registration & compliance">
                    <Field id="biz-brela" label="BRELA registration number" hint="The number on your BRELA certificate of incorporation or business name registration." error={form.errors.brela_number}>
                        <input
                            id="biz-brela"
                            type="text"
                            autoCapitalize="characters"
                            spellCheck={false}
                            placeholder="e.g. 154321"
                            value={form.data.brela_number}
                            onChange={(e) => form.setData("brela_number", e.target.value.toUpperCase())}
                            aria-invalid={Boolean(form.errors.brela_number)}
                            aria-describedby={form.errors.brela_number ? "biz-brela-error" : undefined}
                            className={`${inputClass} font-mono`}
                        />
                    </Field>
                    <Field id="biz-tin" label="TIN" hint="9 digits, formatted as 123-456-789." error={form.errors.tin}>
                        <TinInput
                            id="biz-tin"
                            value={form.data.tin}
                            onChange={(value) => form.setData('tin', value)}
                            aria-invalid={Boolean(form.errors.tin)}
                            aria-describedby={form.errors.tin ? "biz-tin-error" : undefined}
                            className={`${inputClass} font-mono`}
                        />
                    </Field>
                    {business?.business_licence_number && (
                        <Field id="biz-licence" label="Business licence" hint="Read from your uploaded business licence. Contact RAVU if it needs correcting.">
                            <p className="text-sm font-medium text-slate-800">
                                <span className="font-mono">{business.business_licence_number}</span>
                                {business.business_licence_expires_on ? ` · expires ${business.business_licence_expires_on}` : ""}
                            </p>
                        </Field>
                    )}
                </FormSection>

                <FormSection title="Contact">
                    <Field id="biz-phone" label="Business phone" error={form.errors.phone}>
                        <input
                            id="biz-phone"
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel"
                            placeholder="0712 345 678"
                            value={form.data.phone}
                            onChange={set("phone")}
                            aria-invalid={Boolean(form.errors.phone)}
                            aria-describedby={form.errors.phone ? "biz-phone-error" : undefined}
                            className={inputClass}
                        />
                    </Field>
                </FormSection>
                </>
                )}

                {step === 2 && (
                <FormSection title="Business location">
                    <RegionDistrictFields
                        id="biz"
                        regions={regions}
                        region={form.data.region}
                        district={form.data.district}
                        onChange={(region, district) => form.setData((data) => ({ ...data, region, district }))}
                        errors={{ region: form.errors.region, district: form.errors.district }}
                    />
                    <AreaField id="biz-area" areas={areas} value={form.data.area_code} onChange={set("area_code")} error={form.errors.area_code} />
                    <Field id="biz-address" label="Physical address" hint="Street, building and a landmark members can find, e.g. Kawawa Road, near Morocco." error={form.errors.address} wide>
                        <input
                            id="biz-address"
                            type="text"
                            autoComplete="street-address"
                            placeholder="e.g. Kawawa Road, near Morocco"
                            value={form.data.address}
                            onChange={set("address")}
                            aria-invalid={Boolean(form.errors.address)}
                            aria-describedby={form.errors.address ? "biz-address-error" : undefined}
                            className={inputClass}
                        />
                    </Field>
                    <GpsField
                        id="biz-gps"
                        name={form.data.name || "your business"}
                        latitude={form.data.latitude}
                        longitude={form.data.longitude}
                        onChange={(latitude, longitude) => form.setData((data) => ({ ...data, latitude, longitude }))}
                        error={form.errors.latitude || form.errors.longitude}
                        disabled={locked}
                    />
                    <CoverageField form={form} regionNames={regionNames} />
                    <OperatingHoursField form={form} />
                    <div className="sm:col-span-2">
                        <div className="mb-1.5 flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-slate-700">Branch registration</span>
                            <InfoTip label="About branch registration">Register every other place members can use your offers, each with its own address and, where it has one, its own licence.</InfoTip>
                        </div>
                        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-sm font-medium text-slate-700">
                                {business?.locations?.length > 1
                                    ? `${business.locations.length - 1} other ${business.locations.length === 2 ? "branch" : "branches"} registered`
                                    : "No other branches registered"}
                            </p>
                            {goToBranches && (
                                <button type="button" onClick={goToBranches} disabled={!business} className={`${secondaryButton} shrink-0 self-start sm:self-auto`}>
                                    <MapPin size={14} />
                                    <span>{business ? "Manage branches" : "Save the business first"}</span>
                                </button>
                            )}
                        </div>
                    </div>
                </FormSection>
                )}

                {step === 3 && (
                <>
                <DetailsSummary data={form.data} areas={areas} onEdit={goTo} />
                <div>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs leading-relaxed text-slate-700 transition hover:bg-slate-50">
                        <input
                            type="checkbox"
                            checked={form.data.consent_confirmed}
                            onChange={set("consent_confirmed")}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#040D35]"
                        />
                        <span>These details are correct, and RAVU may check them and my documents with the issuing authorities.</span>
                    </label>
                    {form.errors.consent_confirmed && (
                        <p role="alert" className="mt-1.5 flex items-start gap-1 text-xs font-medium text-rose-700">
                            <CircleAlert size={13} className="mt-0.5 shrink-0" />
                            <span>{form.errors.consent_confirmed}</span>
                        </p>
                    )}
                </div>
                </>
                )}
            </fieldset>
            <StepNav
                step={step}
                last={lastStep}
                isNew={!business}
                locked={locked}
                processing={form.processing}
                onBack={() => goTo(step - 1)}
                onNext={next}
            />

            {/* Once the business is saved, the next step: adding what it sells (documents are in the panel beside). */}
            {business && goToOfferings && step === lastStep && (
                <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-slate-500">
                        {form.isDirty ? "Save your changes first." : "Business saved. Add the products and services members can get a discount on."}
                    </p>
                    <button type="button" onClick={goToOfferings} disabled={form.isDirty} className={`${primaryButton} shrink-0 self-start whitespace-nowrap sm:self-auto`}>
                        <span>Next: Add products &amp; services</span>
                        <ArrowRight size={14} />
                    </button>
                </div>
            )}
        </form>
    );
}

const LOGO_MAX_BYTES = 2 * 1024 * 1024;

/** The business's optional logo: uploaded on its own, straight away, once the business is saved. */
function LogoField({ business, locked }) {
    const input = useRef(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const url = business?.logo_url;

    const upload = async (e) => {
        const picked = e.target.files?.[0];
        e.target.value = "";
        if (!picked) return;
        setError(null);
        if (!/^image\/(jpeg|png|webp)$/.test(picked.type)) {
            setError("Upload the logo as a JPG, PNG or WebP picture.");
            return;
        }
        setBusy(true);
        try {
            // PNG and WebP logos keep their transparency unless they are too big to send as they are.
            const file = picked.size > LOGO_MAX_BYTES ? await shrinkPhoto(picked, { targetBytes: 600 * 1024, maxSide: 1024 }) : picked;
            if (file.size > LOGO_MAX_BYTES) {
                setError(`This picture (${formatSize(file.size)}) is larger than 2 MB. Choose a smaller one.`);
                return;
            }
            const body = new FormData();
            body.append("file", file);
            const { data } = await window.axios.post("/partner/business/logo", body, { headers: { Accept: "application/json" } });
            toast.success(data?.message || "Logo saved.");
            router.reload({ only: ["business"] });
        } catch (err) {
            setError(uploadError(err));
        } finally {
            setBusy(false);
        }
    };

    const remove = () => {
        setError(null);
        router.delete("/partner/business/logo", {
            preserveScroll: true,
            onStart: () => setBusy(true),
            onFinish: () => setBusy(false),
        });
    };

    return (
        <div className="sm:col-span-2">
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                Business logo <span className="font-normal text-slate-400">optional</span>
                <InfoTip label="About the business logo">Shown to RAVU members next to your discounts. A square JPG, PNG or WebP works best, up to 2 MB.</InfoTip>
            </p>
            <div className="flex items-center gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {url ? <img src={url} alt={`${business.name} logo`} className="h-full w-full object-contain" /> : <ImageIcon size={22} className="text-slate-300" aria-hidden="true" />}
                </span>
                <div className="min-w-0 flex-1">
                    {!business && <p className="text-[11.5px] leading-relaxed text-slate-500">Register your business first, then add a logo.</p>}
                    {business && (
                        <div className="flex flex-wrap gap-2">
                            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={upload} aria-label="Upload business logo" tabIndex={-1} />
                            <button type="button" disabled={locked || busy} onClick={() => input.current?.click()} className={`${secondaryButton} min-h-[44px] py-1.5 text-xs`}>
                                {busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                                {url ? "Replace logo" : "Upload logo"}
                            </button>
                            {url && (
                                <button type="button" disabled={locked || busy} onClick={remove} className={`${secondaryButton} min-h-[44px] py-1.5 text-xs`}>
                                    <Trash2 size={14} />
                                    Remove
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>
            {error && <UploadError error={error} />}
        </div>
    );
}

function DocumentsCard({ business, documents, available, locked, progress, limitKb, goToBranches }) {
    // Show the TIN certificate first, then the business licence: the TIN is matched against the
    // licence, so the partner uploads it first. (Display order only; the prop order is unchanged.)
    const uploadOrder = { tin_certificate: 0, business_licence: 1 };
    const required = documents
        .filter((doc) => doc.required)
        .sort((a, b) => (uploadOrder[a.type] ?? 99) - (uploadOrder[b.type] ?? 99));
    const supporting = documents.filter((doc) => !doc.required);
    const missingSupporting = supporting.filter((doc) => !doc.file).length;
    const dueAt = business?.supporting_documents_due_at;
    const overdue = dueAt && Date.now() > new Date(dueAt).getTime();
    return (
        <div id="business-documents" className={`${card} scroll-mt-24 min-w-0 space-y-4 sm:p-7 xl:col-span-4 xl:self-start`}>
            <div>
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <h2 id="business-documents-title" tabIndex={-1} className="text-lg font-semibold tracking-tight text-slate-950">Documents</h2>
                        <InfoTip label="About document uploads">
                            PDF or a clear photo (JPG, PNG, WebP), up to {formatSize(limitKb * 1024)} each. Large photos are resized automatically. Only you and RAVU can view them.
                        </InfoTip>
                    </div>
                    <span className="rounded-full bg-[#EBF3FE] px-2.5 py-1 text-xs font-semibold text-[#040D35] tabular-nums">
                        {available ? `${progress.uploaded}/${progress.requiredCount} required uploaded` : 'Temporarily unavailable'}
                    </span>
                </div>
            </div>

            <LicenceHold />

            {!available ? (
                <div role="alert" className="rounded-xl bg-amber-50 p-4 text-xs text-amber-900">
                    <p>Your uploaded documents could not be loaded. Please retry before uploading replacements.</p>
                    <button type="button" className={`${secondaryButton} mt-3`} onClick={() => router.reload()}>Retry</button>
                </div>
            ) : !business ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center">
                    <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400">
                        <FileText size={18} />
                    </span>
                    <p className="mt-3 text-xs font-semibold text-slate-700">Save your business details first</p>
                    <p className="mt-1 text-[11px] text-slate-500">Once registered, you can upload your supporting certificates here.</p>
                </div>
            ) : (
                <div className="space-y-6">
                    <section aria-labelledby="required-documents-title">
                        <div className="mb-3 flex items-center gap-1.5">
                            <h3 id="required-documents-title" className="text-sm font-semibold text-slate-950">Required for initial verification</h3>
                            <InfoTip label="About required documents">
                                Upload your TIN certificate first, then your business licence. Our system reads the licence, matches its TIN to the one you entered, and fills in your licence number and expiry date automatically. RAVU reviews anything that needs a closer look.
                            </InfoTip>
                        </div>
                        <ul className="space-y-3">
                            {required.map((doc) => <DocumentRow key={doc.type} doc={doc} locked={locked} limitKb={limitKb} />)}
                        </ul>
                    </section>
                    {supporting.length > 0 && (
                        <section aria-labelledby="supporting-documents-title" className="border-t border-slate-200 pt-5">
                            <div className="mb-3 flex items-center gap-1.5">
                                <h3 id="supporting-documents-title" className="text-sm font-semibold text-slate-950">Other documents — upload within 7 days</h3>
                                <InfoTip label="About other documents">
                                    Optional for initial verification. You can continue with the required documents now, then add these within one week of registering your business.
                                </InfoTip>
                            </div>
                            {dueAt && missingSupporting > 0 && (
                                <p role="status" className={`mb-3 rounded-xl p-3 text-xs font-medium ${overdue ? "bg-amber-50 text-amber-800" : "bg-sky-50 text-sky-800"}`}>
                                    {overdue ? "Supporting documents overdue" : "Supporting documents due"}: {formatDate(dueAt)}. Please upload the remaining {missingSupporting} {missingSupporting === 1 ? "document" : "documents"}.
                                </p>
                            )}
                            <ul className="space-y-3">
                                {supporting.map((doc) => <DocumentRow key={doc.type} doc={doc} locked={locked} limitKb={limitKb} />)}
                            </ul>
                        </section>
                    )}
                </div>
            )}

            {business && progress.documentsDone && progress.branches <= 1 && (
                <button
                    type="button"
                    onClick={goToBranches}
                    className="w-full cursor-pointer rounded-xl border border-sky-200/80 bg-sky-50/70 p-3.5 text-left text-xs text-slate-700 transition hover:bg-sky-50"
                >
                    <span className="font-semibold text-slate-900">More than one branch or station?</span>{" "}
                    <span className="font-semibold text-[#040D35]">Add them under Branches &amp; Stations →</span>
                </button>
            )}
        </div>
    );
}

/**
 * Upload one document: photos are made smaller first, files over the limit are stopped before
 * sending, and any server error becomes a plain message. Returns the file input's onChange.
 */
function useDocumentUpload(url, limitKb, doneMessage) {
    const [progress, setProgress] = useState(null);
    const [error, setError] = useState(null);

    const upload = async (e) => {
        const picked = e.target.files?.[0];
        e.target.value = "";
        if (!picked) return;
        setError(null);
        setProgress(0);
        try {
            const file = await shrinkPhoto(picked);
            if (file.size > limitKb * 1024) {
                setError(`This file (${formatSize(file.size)}) exceeds the maximum size of ${formatSize(limitKb * 1024)}. Choose a smaller file, or take a photo of the document.`);
                return;
            }
            const body = new FormData();
            body.append("file", file);
            const { data } = await window.axios.post(url, body, {
                headers: { Accept: "application/json" },
                onUploadProgress: (p) => setProgress(p.total ? Math.round((p.loaded / p.total) * 100) : 0),
            });
            toast.success(data?.message || doneMessage);
            router.reload({ only: ["business", "documents", "licence_account"] });
        } catch (err) {
            setError(uploadError(err));
        } finally {
            setProgress(null);
        }
    };

    return { upload, progress, error, uploading: progress !== null };
}

function UploadProgress({ progress, label }) {
    return (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${label}`}>
            <div className="h-full rounded-full bg-[#040D35] transition-all" style={{ width: `${progress || 5}%` }} />
        </div>
    );
}

function UploadError({ error }) {
    return (
        <p role="alert" className="mt-2 flex items-start gap-1 text-xs font-medium text-rose-700">
            <CircleAlert size={13} className="mt-0.5 shrink-0" />
            <span>{error}</span>
        </p>
    );
}

function DocumentRow({ doc, locked, limitKb }) {
    const input = useRef(null);
    const { upload, progress, error, uploading } = useDocumentUpload(`/partner/business/documents/${doc.type}`, limitKb, `${doc.label} uploaded.`);

    return (
        <li className={`rounded-xl border p-4 transition hover:shadow-xs ${doc.file ? "border-emerald-200/80 bg-emerald-50/40 hover:border-emerald-300/80" : "border-slate-200/80 bg-slate-50/50 hover:border-slate-300"}`}>
            <div className="flex items-start gap-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${doc.file ? "bg-emerald-600 text-white" : "bg-white text-slate-400 ring-1 ring-slate-200"}`}>
                    {doc.file ? <CheckCircle2 size={18} /> : <FileText size={18} />}
                </span>
                <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-950 sm:text-sm">
                        <span>{doc.label}</span>
                        {doc.hint && <InfoTip label={`About ${doc.label}`}>{doc.hint}</InfoTip>}
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${doc.required ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
                            {doc.required ? "Required" : "Optional now"}
                        </span>
                    </p>
                    {doc.file ? (
                        <p className="mt-0.5 truncate text-[11.5px] text-slate-600">
                            {doc.file.name} · {formatSize(doc.file.size)} · {formatDate(doc.file.uploaded_at)}
                        </p>
                    ) : null}
                </div>
            </div>

            {doc.file && doc.licence_check && !uploading && <LicenceCheck check={doc.licence_check} />}
            {uploading && <UploadProgress progress={progress} label={doc.label} />}
            {error && <UploadError error={error} />}

            <div className="mt-3 flex flex-wrap gap-2">
                <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={upload} aria-label={`Upload ${doc.label}`} tabIndex={-1} />
                <button type="button" disabled={locked || uploading} onClick={() => input.current?.click()} className={doc.file ? secondaryButton : `${primaryButton} min-h-[44px] px-3.5 py-1.5 text-xs`}>
                    {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                    {uploading ? "Uploading…" : doc.file ? "Replace" : "Upload"}
                </button>
                {doc.file && (
                    <a href={`/partner/business/documents/${doc.type}`} target="_blank" rel="noreferrer" className={secondaryButton}>
                        <Eye size={14} />
                        View
                    </a>
                )}
            </div>
        </li>
    );
}

const emptyBranch = (primary = false) => ({
    label: "",
    address: "",
    area_code: "",
    region: "",
    district: "",
    latitude: "",
    longitude: "",
    phone: "",
    is_primary: primary,
    uses_business_tin: true,
    tin: "",
    uses_business_licence: true,
    business_licence_number: "",
    business_licence_expires_on: "",
});

export function BranchesPanel({ business, areas, documentLimitKb = 5120, goToBusiness }) {
    if (!business) {
        return (
            <div className={`${card} flex flex-col items-center px-6 py-14 text-center sm:py-20`}>
                <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#EBF3FE] text-[#040D35]">
                    <MapPin size={26} />
                </span>
                <h2 className="mt-4 text-lg font-semibold tracking-tight text-slate-950">Register your business first</h2>
                <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-500">
                    Branches belong to your registered business. Add your business details and documents, then list every branch or station where members can visit.
                </p>
                <button type="button" onClick={goToBusiness} className={`${primaryButton} mt-6`}>
                    <Building2 size={15} />
                    Go to Business Registration
                </button>
            </div>
        );
    }

    return <BranchesForm business={business} areas={areas} limitKb={documentLimitKb} />;
}

/** The saved branches as form rows: empty strings for blanks, without the attached file. */
const branchRows = (locations) =>
    locations?.length
        ? locations.map(({ licence_file, licence_check, ...l }) => ({ ...emptyBranch(), ...Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v ?? ""])) }))
        : [emptyBranch(true)];

function BranchesForm({ business, areas, limitKb }) {
    const form = useForm({ locations: branchRows(business.locations) });
    const { errors, regions = {} } = usePage().props;
    const locked = Boolean(business.locked);
    // "same": every location trades under the business licence. "different": some locations
    // (each restaurant of a chain, say) hold their own licence, and attach it.
    const [licenceMode, setLicenceMode] = useState(() => (form.data.locations.some((b) => !b.uses_business_licence) ? "different" : "same"));
    const saved = (id) => business.locations?.find((l) => l.id === id);

    const chooseLicenceMode = (mode) => {
        setLicenceMode(mode);
        const rows = form.data.locations;
        if (mode === "same") {
            form.setData("locations", rows.map((b) => ({ ...b, uses_business_licence: true })));
        } else if (rows.every((b) => b.uses_business_licence)) {
            // Start from the usual case: the main location trades under the business licence, the others hold their own.
            form.setData("locations", rows.map((b) => ({ ...b, uses_business_licence: b.is_primary })));
        }
    };

    const update = (index, field, value) =>
        form.setData(
            "locations",
            form.data.locations.map((branch, i) => {
                if (field === "is_primary") return { ...branch, is_primary: i === index };
                return i === index ? { ...branch, [field]: value } : branch;
            }),
        );
    // Several fields of one branch at once (region with district, latitude with longitude).
    const updateMany = (index, values) => form.setData("locations", form.data.locations.map((branch, i) => (i === index ? { ...branch, ...values } : branch)));
    const add = () => form.setData("locations", [...form.data.locations, { ...emptyBranch(false), uses_business_licence: licenceMode === "same" }]);
    const remove = (index) => {
        const next = form.data.locations.filter((_, i) => i !== index);
        if (!next.some((b) => b.is_primary) && next.length) next[0] = { ...next[0], is_primary: true };
        form.setData("locations", next);
    };
    const submit = (e) => {
        e.preventDefault();
        form.put("/partner/business/branches", {
            preserveScroll: true,
            // New branches get their ids from the server; take the saved rows as the new starting point.
            onSuccess: (page) => {
                const rows = branchRows(page.props.business?.locations);
                form.setDefaults({ locations: rows });
                form.setData({ locations: rows });
            },
        });
    };
    const err = (i, field) => form.errors[`locations.${i}.${field}`];

    return (
        <form onSubmit={submit} noValidate className="space-y-6">
            <div className={`${card} flex flex-col justify-between gap-4 sm:flex-row sm:items-center`}>
                <div>
                    <div className="flex items-center gap-2.5">
                        <h2 className="text-lg font-semibold tracking-tight text-slate-950">Branches &amp; Stations</h2>
                        <InfoTip label="About branches and stations">Every place where RAVU members can use your offers, such as each restaurant, shop or station.</InfoTip>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                            {form.data.locations.length} {form.data.locations.length === 1 ? "location" : "locations"}
                        </span>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                    <button type="button" onClick={add} disabled={locked || form.data.locations.length >= 50} className={secondaryButton}>
                        <Plus size={14} />
                        Add branch
                    </button>
                    <button type="submit" disabled={locked || form.processing || !form.isDirty} className={primaryButton}>
                        {form.processing ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                        Save branches
                    </button>
                </div>
            </div>
            {(errors?.business || form.errors.locations) && (
                <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-700">
                    <CircleAlert size={15} className="mt-0.5 shrink-0" />
                    <span>{errors?.business || form.errors.locations}</span>
                </p>
            )}

            <LicenceQuestion
                business={business}
                mode={licenceMode}
                onChange={chooseLicenceMode}
                locked={locked}
                // Saving a location back onto the business licence removes the licence it had attached.
                dropping={form.data.locations.filter((b) => b.uses_business_licence && saved(b.id)?.licence_file).length}
            />

            <fieldset disabled={locked} className={`grid gap-5 ${form.data.locations.length > 1 ? "lg:grid-cols-2 lg:items-start" : ""}`}>
                <legend className="sr-only">Partner branches and stations</legend>
                {form.data.locations.map((branch, i) => (
                    <div key={i} className={`${card} min-w-0 space-y-4 ${branch.is_primary ? "ring-1 ring-[#040D35]/20" : ""}`}>
                        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                            <div className="flex items-center gap-2.5">
                                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 tabular-nums">
                                    {i + 1}
                                </span>
                                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                                    <input
                                        type="radio"
                                        name="primary-branch"
                                        checked={branch.is_primary}
                                        onChange={() => update(i, "is_primary", true)}
                                        className="h-4 w-4 accent-[#040D35]"
                                    />
                                    {branch.is_primary ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF3FE] px-2.5 py-1 text-xs font-semibold text-[#040D35]">
                                            <Star size={12} className="fill-current" /> Main location
                                        </span>
                                    ) : (
                                        "Make main location"
                                    )}
                                </label>
                            </div>
                            {form.data.locations.length > 1 && (
                                <button
                                    type="button"
                                    onClick={() => remove(i)}
                                    className="cursor-pointer rounded-lg border border-slate-200 p-2 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                                    aria-label={`Remove ${branch.label || `branch ${i + 1}`}`}
                                >
                                    <Trash2 size={14} />
                                </button>
                            )}
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field id={`b${i}-label`} label="Branch name" error={err(i, "label")}>
                                <input id={`b${i}-label`} type="text" placeholder="e.g. Kariakoo Station" value={branch.label} onChange={(e) => update(i, "label", e.target.value)} aria-invalid={Boolean(err(i, "label"))} className={inputClass} />
                            </Field>
                            <Field id={`b${i}-phone`} label="Branch phone" optional error={err(i, "phone")}>
                                <input id={`b${i}-phone`} type="tel" inputMode="tel" placeholder="0712 345 678" value={branch.phone} onChange={(e) => update(i, "phone", e.target.value)} aria-invalid={Boolean(err(i, "phone"))} className={inputClass} />
                            </Field>
                            <RegionDistrictFields
                                id={`b${i}`}
                                regions={regions}
                                region={branch.region}
                                district={branch.district}
                                onChange={(region, district) => updateMany(i, { region, district })}
                                errors={{ region: err(i, "region"), district: err(i, "district") }}
                            />
                            <AreaField id={`b${i}-area`} areas={areas} value={branch.area_code} onChange={(e) => update(i, "area_code", e.target.value)} error={err(i, "area_code")} />
                            <Field id={`b${i}-address`} label="Physical address" hint="Street, building and a landmark members can find, e.g. Kawawa Road, near Morocco." error={err(i, "address")} wide>
                                <input id={`b${i}-address`} type="text" placeholder="e.g. Kawawa Road, near Morocco" value={branch.address} onChange={(e) => update(i, "address", e.target.value)} aria-invalid={Boolean(err(i, "address"))} className={inputClass} />
                            </Field>
                            <GpsField
                                id={`b${i}-gps`}
                                name={branch.label || `branch ${i + 1}`}
                                latitude={branch.latitude}
                                longitude={branch.longitude}
                                onChange={(latitude, longitude) => updateMany(i, { latitude, longitude })}
                                error={err(i, "latitude") || err(i, "longitude")}
                                disabled={locked}
                            />
                        </div>

                        <div className="space-y-3 rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5">
                            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-700">
                                <input type="checkbox" checked={branch.uses_business_tin} onChange={(e) => update(i, "uses_business_tin", e.target.checked)} className="h-4 w-4 rounded accent-[#040D35]" />
                                Same TIN as the business
                            </label>
                            {!branch.uses_business_tin && (
                                <Field id={`b${i}-tin`} label="Branch TIN" error={err(i, "tin")}>
                                    <TinInput id={`b${i}-tin`} value={branch.tin} onChange={(value) => update(i, "tin", value)} className={`${inputClass} font-mono`} />
                                </Field>
                            )}
                            {licenceMode === "same" ? (
                                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                                    <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
                                    Uses the business licence
                                    {business.business_licence_number && <span className="break-all font-mono text-slate-500">{business.business_licence_number}</span>}
                                </p>
                            ) : (
                                <BranchLicence
                                    index={i}
                                    branch={branch}
                                    saved={saved(branch.id)}
                                    business={business}
                                    locked={locked}
                                    limitKb={limitKb}
                                    onChoose={(own) => update(i, "uses_business_licence", !own)}
                                    onChange={update}
                                    err={err}
                                />
                            )}
                        </div>
                    </div>
                ))}
            </fieldset>
        </form>
    );
}

function LicenceQuestion({ business, mode, onChange, locked, dropping = 0 }) {
    const options = [
        {
            value: "same",
            title: "Yes, one licence for every location",
            text: business.business_licence_number
                ? `All locations trade under the business licence ${business.business_licence_number}.`
                : "All locations trade under the business licence.",
        },
        {
            value: "different",
            title: "No, some locations have their own licence",
            text: "For example, each restaurant of a chain licensed on its own. Enter each one and attach it.",
        },
    ];
    return (
        <fieldset disabled={locked} className={card}>
            <legend className="sr-only">Business licence for your locations</legend>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-950">
                Do all your locations use the same business licence?
                <InfoTip label="About location licences">RAVU checks the licence of every place members visit.</InfoTip>
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {options.map((option) => {
                    const active = mode === option.value;
                    return (
                        <label
                            key={option.value}
                            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                                active ? "border-[#040D35]/40 bg-[#EBF3FE] ring-1 ring-[#040D35]/20" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                            }`}
                        >
                            <input type="radio" name="licence-mode" aria-label={option.title} value={option.value} checked={active} onChange={() => onChange(option.value)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#040D35]" />
                            <span className="flex min-w-0 items-start gap-1.5">
                                <span className="text-xs font-semibold text-slate-900 sm:text-[13px]">{option.title}</span>
                                <InfoTip label="More about this option" className="mt-px">{option.text}</InfoTip>
                            </span>
                        </label>
                    );
                })}
            </div>
            {dropping > 0 && (
                <p role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <CircleAlert size={15} className="mt-0.5 shrink-0" />
                    <span>
                        {dropping === 1
                            ? "1 location has its own licence attached. Saving now removes that licence, and the location uses the business licence instead."
                            : `${dropping} locations have their own licences attached. Saving now removes those licences, and the locations use the business licence instead.`}
                    </span>
                </p>
            )}
        </fieldset>
    );
}

function BranchLicence({ index: i, branch, saved, business, locked, limitKb, onChoose, onChange, err }) {
    const own = !branch.uses_business_licence;
    const choices = [
        { own: false, label: "Business licence" },
        { own: true, label: "Own licence" },
    ];
    return (
        <div className="space-y-3">
            <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-700">Licence for this location</p>
                <div role="radiogroup" aria-label={`Licence for ${branch.label || `branch ${i + 1}`}`} className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
                    {choices.map((choice) => (
                        <button
                            key={choice.label}
                            type="button"
                            role="radio"
                            aria-checked={own === choice.own}
                            onClick={() => onChoose(choice.own)}
                            className={`min-h-[34px] cursor-pointer rounded-[10px] px-3 text-xs font-semibold transition ${
                                own === choice.own ? "bg-[#040D35] text-white" : "text-slate-600 hover:text-slate-950"
                            }`}
                        >
                            {choice.label}
                        </button>
                    ))}
                </div>
                {!own && business.business_licence_number && (
                    <p className="mt-1.5 text-[11.5px] text-slate-500">
                        Uses <span className="font-mono">{business.business_licence_number}</span>.
                    </p>
                )}
            </div>
            {own && (
                <>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field id={`b${i}-licence`} label="Licence number" error={err(i, "business_licence_number")}>
                            <input id={`b${i}-licence`} type="text" autoCorrect="off" spellCheck={false} value={branch.business_licence_number} onChange={(e) => onChange(i, "business_licence_number", e.target.value)} className={`${inputClass} font-mono`} />
                        </Field>
                        <Field id={`b${i}-expiry`} label="Licence expiry" error={err(i, "business_licence_expires_on")}>
                            <input id={`b${i}-expiry`} type="date" min={tomorrow()} value={branch.business_licence_expires_on} onChange={(e) => onChange(i, "business_licence_expires_on", e.target.value)} className={inputClass} />
                        </Field>
                    </div>
                    <BranchLicenceFile branch={branch} saved={saved} locked={locked} limitKb={limitKb} />
                </>
            )}
        </div>
    );
}

/** The licence document of a branch with its own licence; it can be attached once that choice is saved. */
const daysUntil = (isoDate) => Math.round((new Date(`${isoDate}T00:00:00`) - new Date(new Date().toDateString())) / 86400000);

/**
 * The automatic check of an uploaded licence. While it runs (a few seconds to a minute) the
 * portal looks again every few seconds.
 */
function LicenceCheck({ check }) {
    const account = usePage().props.licence_account;
    const pending = check.status === "PENDING";

    useEffect(() => {
        if (!pending) return undefined;
        let tries = 0;
        const timer = setInterval(() => {
            tries += 1;
            if (tries > 24) clearInterval(timer);
            router.reload({ only: ["business", "documents", "licence_account"] });
        }, 5000);
        return () => clearInterval(timer);
    }, [pending]);

    const expiresIn = check.expiry_date ? daysUntil(check.expiry_date) : null;
    const view = {
        PENDING: {
            tone: "border-slate-200 bg-white text-slate-700",
            icon: check.reason_code === "DOCUMENT_FILE_UNAVAILABLE"
                ? <CircleAlert size={14} className="mt-0.5 shrink-0 text-amber-600" />
                : <Loader2 size={14} className="mt-0.5 shrink-0 animate-spin text-[#040D35]" />,
            title: check.reason_code === "DOCUMENT_FILE_UNAVAILABLE" ? "Upload the licence again" : check.retrying ? "Verification delayed" : "Checking the licence…",
            text: check.reason_code === "DOCUMENT_FILE_UNAVAILABLE" ? check.reason : check.retrying
                ? "Your document is saved. The automatic check will retry. You do not need to upload it again."
                : "We read the licence and match it with your business. This usually takes up to a minute.",
        },
        VERIFIED:
            expiresIn !== null && expiresIn <= 30
                ? {
                      tone: "border-amber-200 bg-amber-50 text-amber-900",
                      icon: <ShieldAlert size={14} className="mt-0.5 shrink-0 text-amber-600" />,
                      title: `Verified · expires ${expiresIn === 0 ? "today" : `in ${expiresIn} day${expiresIn === 1 ? "" : "s"}`}`,
                      text: "Renew it and upload the new licence here.",
                  }
                : {
                      tone: "border-emerald-200 bg-white text-emerald-900",
                      icon: <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" />,
                      title: `Verified${check.expiry_date ? ` · valid until ${formatDate(check.expiry_date)}` : ""}`,
                      text: check.license_number ? `Licence ${check.license_number}` : null,
                  },
        REJECTED: {
            tone: "border-rose-200 bg-rose-50 text-rose-900",
            icon: <ShieldAlert size={14} className="mt-0.5 shrink-0 text-rose-600" />,
            title: "Not accepted",
            text: [
                check.reason,
                account && account.state !== "ON_HOLD" && check.reason_code !== "REJECTED_BY_REVIEWER"
                    ? account.attempts_left === 1
                        ? "One more failed check puts your account on hold."
                        : `${account.attempts_left} more failed checks put your account on hold.`
                    : null,
            ]
                .filter(Boolean)
                .join(" "),
        },
        MANUAL_REVIEW: {
            tone: "border-sky-200 bg-sky-50 text-sky-950",
            icon: <Clock size={14} className="mt-0.5 shrink-0 text-sky-700" />,
            title: "With a RAVU reviewer",
            text: check.reason,
        },
        EXPIRED: {
            tone: "border-rose-200 bg-rose-50 text-rose-900",
            icon: <ShieldAlert size={14} className="mt-0.5 shrink-0 text-rose-600" />,
            title: `Expired${check.expiry_date ? ` on ${formatDate(check.expiry_date)}` : ""}`,
            text: "Upload your renewed licence.",
        },
    }[check.status];
    if (!view) return null;

    return (
        <div className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[11.5px] leading-relaxed ${view.tone}`} role="status">
            {view.icon}
            <p className="min-w-0">
                <span className="font-semibold">{view.title}</span>
                {view.text && <span className="block opacity-90">{view.text}</span>}
            </p>
        </div>
    );
}

/** Shown while too many failed checks have put the account on hold. */
function LicenceHold() {
    const account = usePage().props.licence_account;
    if (account?.state !== "ON_HOLD") return null;

    return (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs leading-relaxed text-rose-900">
            <Lock size={15} className="mt-0.5 shrink-0 text-rose-600" />
            <p>
                <span className="font-semibold">Licence checks on hold.</span> Your licence failed the automatic check too many times. A RAVU reviewer will look at it and contact you. You can still upload a corrected licence for them.
            </p>
        </div>
    );
}

function BranchLicenceFile({ branch, saved, locked, limitKb }) {
    const input = useRef(null);
    const name = branch.label || saved?.label || "this location";
    const { upload, progress, error, uploading } = useDocumentUpload(`/partner/business/branches/${saved?.id}/licence`, limitKb, `Licence for ${name} uploaded.`);
    const file = saved?.licence_file;

    if (!saved || saved.uses_business_licence) {
        return (
            <p className="flex items-start gap-2 rounded-xl border border-dashed border-slate-300 bg-white p-3 text-[11.5px] leading-relaxed text-slate-600">
                <FileText size={15} className="mt-0.5 shrink-0 text-slate-400" />
                <span>
                    <span className="font-semibold text-slate-800">Licence document:</span> save branches, then attach this location&apos;s licence here.
                </span>
            </p>
        );
    }

    return (
        <div className={`rounded-xl border p-3 ${file ? "border-emerald-200/80 bg-emerald-50/40" : "border-amber-200/80 bg-amber-50/40"}`}>
            <div className="flex items-start gap-2.5">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${file ? "bg-emerald-600 text-white" : "bg-white text-amber-600 ring-1 ring-amber-200"}`}>
                    {file ? <CheckCircle2 size={16} /> : <FileText size={16} />}
                </span>
                <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-950">
                        Licence document
                        {!file && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-800">Required</span>}
                    </p>
                    <p className="mt-0.5 truncate text-[11.5px] text-slate-600">
                        {file ? `${file.name} · ${formatSize(file.size)} · ${formatDate(file.uploaded_at)}` : "A PDF or a clear photo of this location's licence."}
                    </p>
                </div>
            </div>
            {file && saved.licence_check && !uploading && <LicenceCheck check={saved.licence_check} />}
            {uploading && <UploadProgress progress={progress} label={`licence for ${name}`} />}
            {error && <UploadError error={error} />}
            <div className="mt-3 flex flex-wrap gap-2">
                <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={upload} aria-label={`Upload the licence for ${name}`} tabIndex={-1} />
                <button type="button" disabled={locked || uploading} onClick={() => input.current?.click()} className={file ? secondaryButton : `${primaryButton} min-h-[44px] px-3.5 py-1.5 text-xs`}>
                    {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                    {uploading ? "Uploading…" : file ? "Replace" : "Attach licence"}
                </button>
                {file && (
                    <a href={`/partner/business/branches/${saved.id}/licence`} target="_blank" rel="noreferrer" className={secondaryButton}>
                        <Eye size={14} />
                        View
                    </a>
                )}
            </div>
        </div>
    );
}

const DAYS = [
    ["mon", "Monday"],
    ["tue", "Tuesday"],
    ["wed", "Wednesday"],
    ["thu", "Thursday"],
    ["fri", "Friday"],
    ["sat", "Saturday"],
    ["sun", "Sunday"],
];
const DAY_MODES = [
    ["", "Not set"],
    ["closed", "Closed"],
    ["open", "Open"],
    ["24h", "Open 24 hours"],
];
const COVERAGE = [
    ["premises", "At our premises only"],
    ["district", "Across our district"],
    ["region", "Across our region"],
    ["regions", "In selected regions"],
    ["nationwide", "Nationwide"],
];

/** Saved hours (only the days that are set) as the form's full week. */
function hoursForForm(saved) {
    return Object.fromEntries(
        DAYS.map(([day]) => {
            const value = saved?.[day] || {};
            return [day, { mode: value.mode || "", opens: value.opens || "", closes: value.closes || "" }];
        }),
    );
}

// Rough bounding box of Tanzania (as config/tanzania.php), so the map only shows a point that can be right.
const TZ_BOUNDS = { lat: [-11.8, -0.9], lng: [29.2, 40.6] };
const pointIn = (lat, lng) => {
    const a = Number(lat);
    const b = Number(lng);
    if (lat === "" || lng === "" || lat == null || lng == null || !Number.isFinite(a) || !Number.isFinite(b)) return null;
    return a >= TZ_BOUNDS.lat[0] && a <= TZ_BOUNDS.lat[1] && b >= TZ_BOUNDS.lng[0] && b <= TZ_BOUNDS.lng[1] ? [a, b] : null;
};

/** A map (OpenStreetMap) with a pin on the location acquired. */
function LocationMap({ point, title }) {
    const [lat, lng] = point;
    const d = 0.004;
    const src = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d * 1.6},${lat - d},${lng + d * 1.6},${lat + d}&layer=mapnik&marker=${lat},${lng}`;
    return (
        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
            <iframe title={title} src={src} loading="lazy" referrerPolicy="no-referrer" className="block h-56 w-full sm:h-64" />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-2">
                <span className="font-mono text-[11px] text-slate-500">
                    {lat.toFixed(5)}, {lng.toFixed(5)}
                </span>
                <a
                    href={`https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#040D35] hover:underline"
                >
                    Open in Google Maps
                    <ExternalLink size={12} />
                </a>
            </div>
        </div>
    );
}

/** A GPS point: typed, or taken from the device's location, then shown on a map. */
function GpsField({ id, latitude, longitude, onChange, error, disabled, name = "your business" }) {
    const [locating, setLocating] = useState(false);
    const point = error ? null : pointIn(latitude, longitude);
    const locate = () => {
        if (!navigator.geolocation) {
            toast.error("This browser can't share its location. Type the coordinates instead.");
            return;
        }
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                setLocating(false);
                onChange(Number(position.coords.latitude.toFixed(6)), Number(position.coords.longitude.toFixed(6)));
            },
            () => {
                setLocating(false);
                toast.error("Couldn't get your location. Allow location access, or type the coordinates.");
            },
            { enableHighAccuracy: true, timeout: 15000 },
        );
    };

    return (
        <div className="sm:col-span-2">
            <div className="mb-1.5 flex items-center gap-1.5">
                <span id={`${id}-label`} className="text-xs font-semibold text-slate-700">
                    GPS location<span className="ml-1.5 font-normal text-slate-400">optional</span>
                </span>
                <InfoTip label="About GPS location">
                    Shows members where to find you on a map. Standing at the location, tap Use my location, or copy the coordinates from Google Maps (press and hold on the spot).
                </InfoTip>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                <input
                    id={`${id}-latitude`}
                    type="text"
                    inputMode="decimal"
                    aria-label="Latitude"
                    aria-describedby={`${id}-label`}
                    placeholder="Latitude, e.g. -6.7924"
                    value={latitude ?? ""}
                    onChange={(e) => onChange(e.target.value.trim(), longitude ?? "")}
                    aria-invalid={Boolean(error)}
                    className={`${inputClass} font-mono`}
                />
                <input
                    id={`${id}-longitude`}
                    type="text"
                    inputMode="decimal"
                    aria-label="Longitude"
                    aria-describedby={`${id}-label`}
                    placeholder="Longitude, e.g. 39.2083"
                    value={longitude ?? ""}
                    onChange={(e) => onChange(latitude ?? "", e.target.value.trim())}
                    aria-invalid={Boolean(error)}
                    className={`${inputClass} font-mono`}
                />
                <button type="button" onClick={locate} disabled={disabled || locating} className={`${secondaryButton} min-h-[44px] whitespace-nowrap`}>
                    {locating ? <Loader2 size={14} className="animate-spin" /> : <Crosshair size={14} />}
                    <span>Use my location</span>
                </button>
            </div>
            {error && (
                <p role="alert" className="mt-1.5 flex items-start gap-1 text-xs font-medium text-rose-700">
                    <CircleAlert size={13} className="mt-0.5 shrink-0" />
                    <span>{error}</span>
                </p>
            )}
            {point && <LocationMap point={point} title={`Map of ${name}`} />}
        </div>
    );
}

/** Region and district: the district list follows the region chosen. */
function RegionDistrictFields({ id, regions, region, district, onChange, errors = {} }) {
    const districts = regions[region] || [];
    return (
        <>
            <Field id={`${id}-region`} label="Region" error={errors.region}>
                <Select
                    id={`${id}-region`}
                    value={region}
                    onChange={(value) => onChange(value, value === region ? district : "")}
                    placeholder="Choose a region"
                    invalid={Boolean(errors.region)}
                    describedBy={errors.region ? `${id}-region-error` : undefined}
                    options={Object.keys(regions).map((r) => [r, r])}
                />
            </Field>
            <Field id={`${id}-district`} label="District" error={errors.district}>
                <Select
                    id={`${id}-district`}
                    value={district}
                    onChange={(value) => onChange(region, value)}
                    placeholder={region ? "Choose a district" : "Choose a region first"}
                    disabled={!region}
                    invalid={Boolean(errors.district)}
                    describedBy={errors.district ? `${id}-district-error` : undefined}
                    options={districts.map((d) => [d, d])}
                />
            </Field>
        </>
    );
}

/** Where the business serves members, and which regions when it is more than one. */
function CoverageField({ form, regionNames }) {
    const chosen = form.data.coverage_regions || [];
    const toggle = (region) => (e) =>
        form.setData("coverage_regions", regionNames.filter((r) => (r === region ? e.target.checked : chosen.includes(r))));
    const regionsError = form.errors.coverage_regions || Object.entries(form.errors).find(([key]) => key.startsWith("coverage_regions."))?.[1];

    return (
        <>
            <Field id="biz-coverage" label="Service coverage area" optional hint="How far you serve members: only at your premises, or out to them (deliveries, call-outs, mobile services)." error={form.errors.coverage}>
                <Select
                    id="biz-coverage"
                    value={form.data.coverage}
                    onChange={(coverage) => form.setData("coverage", coverage)}
                    placeholder="Choose your coverage"
                    invalid={Boolean(form.errors.coverage)}
                    describedBy={form.errors.coverage ? "biz-coverage-error" : undefined}
                    options={COVERAGE}
                />
            </Field>
            {form.data.coverage === "regions" && (
                <fieldset className="sm:col-span-2" aria-describedby={regionsError ? "biz-coverage-regions-error" : undefined}>
                    <legend className="mb-1.5 text-xs font-semibold text-slate-700">
                        Regions you serve <span className="ml-1 font-normal text-slate-400">{chosen.length} chosen</span>
                    </legend>
                    <div className={`grid max-h-56 grid-cols-2 gap-x-3 gap-y-1 overflow-y-auto rounded-xl border p-3 sm:grid-cols-3 ${regionsError ? "border-rose-300" : "border-slate-200"}`}>
                        {regionNames.map((region) => (
                            <label key={region} className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
                                <input type="checkbox" checked={chosen.includes(region)} onChange={toggle(region)} className="h-4 w-4 shrink-0 rounded border-slate-300 accent-[#040D35]" />
                                <span className="min-w-0 truncate">{region}</span>
                            </label>
                        ))}
                    </div>
                    {regionsError && (
                        <p id="biz-coverage-regions-error" role="alert" className="mt-1.5 flex items-start gap-1 text-xs font-medium text-rose-700">
                            <CircleAlert size={13} className="mt-0.5 shrink-0" />
                            <span>{regionsError}</span>
                        </p>
                    )}
                </fieldset>
            )}
        </>
    );
}

/** Opening hours for each day of the week: closed, open between two times, or open 24 hours. */
function OperatingHoursField({ form }) {
    const hours = form.data.operating_hours;
    const setDay = (day, field, value) => form.setData("operating_hours", { ...hours, [day]: { ...hours[day], [field]: value } });
    const copyMonday = () => form.setData("operating_hours", Object.fromEntries(DAYS.map(([day]) => [day, { ...hours.mon }])));
    const dayError = (day) => form.errors[`operating_hours.${day}.opens`] || form.errors[`operating_hours.${day}.closes`] || form.errors[`operating_hours.${day}.mode`];
    const timeClass = "min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-900 focus:border-[#040D35] focus:outline-none focus:ring-4 focus:ring-[#040D35]/10";

    return (
        <div className="sm:col-span-2">
            <div className="mb-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                    <span className="whitespace-nowrap text-xs font-semibold text-slate-700">
                        Operating hours<span className="ml-1.5 font-normal text-slate-400">optional</span>
                    </span>
                    <InfoTip label="About operating hours">Shown to members so they know when to visit. A day you leave as Not set isn&apos;t shown.</InfoTip>
                </div>
                <button
                    type="button"
                    onClick={copyMonday}
                    disabled={!hours.mon.mode}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold text-[#040D35] hover:bg-[#1A2563]/[0.06] disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent"
                >
                    <Copy size={12} />
                    Copy Monday to all
                </button>
            </div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {DAYS.map(([day, name]) => {
                    const value = hours[day];
                    const error = dayError(day);
                    return (
                        <div key={day} className="px-3 py-2.5">
                            <div className="grid grid-cols-[5.5rem_1fr] items-center gap-x-3 gap-y-2 sm:grid-cols-[6.5rem_11rem_1fr]">
                                <span className="text-[13px] font-semibold text-slate-800">{name}</span>
                                <Select
                                    id={`biz-hours-${day}`}
                                    size="sm"
                                    aria-label={`${name} hours`}
                                    value={value.mode}
                                    onChange={(mode) => setDay(day, "mode", mode)}
                                    invalid={Boolean(error)}
                                    options={DAY_MODES}
                                />
                                {value.mode === "open" && (
                                    <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
                                        <input type="time" aria-label={`${name} opens`} value={value.opens} onChange={(e) => setDay(day, "opens", e.target.value)} className={timeClass} />
                                        <span className="text-xs text-slate-400">to</span>
                                        <input type="time" aria-label={`${name} closes`} value={value.closes} onChange={(e) => setDay(day, "closes", e.target.value)} className={timeClass} />
                                    </div>
                                )}
                            </div>
                            {error && (
                                <p role="alert" className="mt-1.5 flex items-start gap-1 text-xs font-medium text-rose-700">
                                    <CircleAlert size={13} className="mt-0.5 shrink-0" />
                                    <span>{error}</span>
                                </p>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

function AreaField({ id, areas, value, onChange, error }) {
    return (
        <Field id={id} label="RAVU area" hint="The RAVU operating area members browse by." error={error}>
            {areas.length ? (
                <Select
                    id={id}
                    value={value}
                    onChange={(code) => onChange({ target: { value: code, type: "select" } })}
                    placeholder="Choose an area"
                    invalid={Boolean(error)}
                    describedBy={error ? `${id}-error` : undefined}
                    options={areas.map((a) => [a.code, a.name])}
                />
            ) : (
                <input id={id} type="text" placeholder="e.g. Kinondoni" value={value} onChange={onChange} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} className={inputClass} />
            )}
        </Field>
    );
}

function FormSection({ title, children }) {
    return (
        <div className="border-b border-slate-100 pb-6 last:border-0 last:pb-0">
            <h3 className="mb-4 text-sm font-semibold tracking-tight text-slate-900">{title}</h3>
            <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">{children}</div>
        </div>
    );
}


/** Which step of the details form is showing. Steps already reached can be opened again; a step with errors says so. */
function DetailSteps({ current, reached, errorsIn, onSelect }) {
    return (
        <nav aria-label="Business details steps">
            <ol className="grid grid-cols-4 gap-2">
                {DETAIL_STEPS.map((s, i) => {
                    const isCurrent = i === current;
                    const done = i < reached && !isCurrent;
                    const errors = errorsIn(i);
                    const open = i <= reached;
                    return (
                        <li key={s.key} className="min-w-0">
                            <button
                                type="button"
                                onClick={() => onSelect(i)}
                                disabled={!open}
                                aria-current={isCurrent ? "step" : undefined}
                                aria-label={`Step ${i + 1}: ${s.title}${errors ? `, ${errors} to fix` : done ? ", done" : ""}`}
                                className="group flex w-full min-w-0 flex-col gap-2 text-left disabled:cursor-not-allowed"
                            >
                                <span
                                    className={`h-1 w-full rounded-full transition-colors ${
                                        errors ? "bg-rose-500" : isCurrent ? "bg-[#040D35]" : done ? "bg-emerald-500" : "bg-slate-200"
                                    }`}
                                />
                                <span className="flex min-w-0 items-center gap-1.5">
                                    <span
                                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-semibold ${
                                            errors
                                                ? "bg-rose-100 text-rose-700"
                                                : isCurrent
                                                  ? "bg-[#040D35] text-white"
                                                  : done
                                                    ? "bg-emerald-100 text-emerald-700"
                                                    : "bg-slate-100 text-slate-500"
                                        }`}
                                    >
                                        {errors ? "!" : done ? <CheckCircle2 size={12} /> : i + 1}
                                    </span>
                                    <span
                                        className={`hidden truncate text-xs font-semibold sm:inline ${isCurrent ? "text-slate-950" : open ? "text-slate-600 group-hover:text-slate-900" : "text-slate-400"}`}
                                    >
                                        {s.title}
                                    </span>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ol>
            <p className="mt-3 text-sm font-semibold tracking-tight text-slate-900 sm:hidden">
                <span className="font-semibold text-slate-500">
                    Step {current + 1} of {DETAIL_STEPS.length}:{" "}
                </span>
                {DETAIL_STEPS[current].title}
            </p>
        </nav>
    );
}

/** Back and Next under each step; the last step sends the form. */
function StepNav({ step, last, isNew, locked, processing, onBack, onNext }) {
    return (
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
            {step > 0 ? (
                <button type="button" onClick={onBack} className={secondaryButton}>
                    <ArrowLeft size={14} />
                    <span>Back</span>
                </button>
            ) : (
                <span className="text-xs font-medium text-slate-500">
                    Step {step + 1} of {last + 1}
                </span>
            )}
            {step < last ? (
                // Keyed apart from the submit button: React would otherwise reuse this element, and the click that
                // reaches the last step would also send the form.
                <button key="next" type="button" onClick={onNext} className={primaryButton}>
                    <span>Next: {DETAIL_STEPS[step + 1].short}</span>
                    <ArrowRight size={14} />
                </button>
            ) : (
                <button key="submit" type="submit" disabled={locked || processing} className={primaryButton}>
                    {processing ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>{isNew ? "Register business" : "Save changes"}</span>
                </button>
            )}
        </div>
    );
}

/** What will be sent, grouped by step, each with a way back to change it. */
function DetailsSummary({ data, areas, onEdit }) {
    const tin = String(data.tin || "").replace(/\D/g, "");
    const area = areas.find((a) => a.code === data.area_code)?.name || data.area_code;
    const coverage = COVERAGE.find(([value]) => value === data.coverage)?.[1];
    const groups = [
        [
            ["Business name", data.name],
            ["Category", [data.business_type, data.business_category].filter(Boolean).join(" · ")],
            ["Offers", OFFER_TYPES.filter((t) => data.offer_types.includes(t.value)).map((t) => t.label).join(" and ")],
        ],
        [
            ["BRELA number", data.brela_number],
            ["TIN", tin.length === 9 ? `${tin.slice(0, 3)}-${tin.slice(3, 6)}-${tin.slice(6)}` : data.tin],
            ["Phone", data.phone],
        ],
        [
            ["Region", [data.region, data.district].filter(Boolean).join(" · ")],
            ["RAVU area", area],
            ["Address", data.address],
            ["Map location", data.latitude !== "" && data.longitude !== "" ? `${data.latitude}, ${data.longitude}` : ""],
            ["Serves", data.coverage === "regions" && data.coverage_regions.length ? data.coverage_regions.join(", ") : coverage],
        ],
    ];

    return (
        <div className="space-y-3">
            {groups.map((rows, i) => (
                <section key={DETAIL_STEPS[i].key} className="rounded-xl border border-slate-200 p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold tracking-tight text-slate-900">{DETAIL_STEPS[i].title}</h3>
                        <button type="button" onClick={() => onEdit(i)} className="rounded-md px-1.5 py-0.5 text-xs font-semibold text-[#040D35] underline-offset-2 hover:underline">
                            Edit
                        </button>
                    </div>
                    <dl className="grid gap-x-5 gap-y-2.5 sm:grid-cols-2">
                        {rows.map(([label, value]) => (
                            <div key={label} className="min-w-0">
                                <dt className="text-[11px] font-semibold text-slate-500">{label}</dt>
                                <dd className={`break-words text-sm ${value ? "font-medium text-slate-900" : "text-slate-400"}`}>{value || "Not given"}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
            ))}
        </div>
    );
}
