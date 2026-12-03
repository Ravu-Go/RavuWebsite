import { router, useForm, usePage } from "@inertiajs/react";
import {
    Building2,
    CheckCircle2,
    CircleAlert,
    Eye,
    FileText,
    Loader2,
    Lock,
    MapPin,
    Plus,
    Save,
    Star,
    Trash2,
    Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import toast from "react-hot-toast";

export const card = "rounded-2xl border border-slate-200 bg-white p-6 shadow-xs";
export const inputClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-[#00289a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00289a]/15 disabled:cursor-not-allowed disabled:opacity-60";
export const primaryButton =
    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#00289a] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#001f78] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButton =
    "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const formatDate = (iso) => (iso ? dateFormat.format(new Date(iso)) : "");
const formatSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((bytes || 0) / 1024))} KB`);
// Photos are made smaller in the browser before upload: a phone photo of a certificate is often
// several MB, more than many web servers accept by default (nginx: 1 MB). 2400px stays readable.
const PHOTO_TARGET_BYTES = 900 * 1024;
const PHOTO_MAX_SIDE = 2400;

async function shrinkPhoto(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size <= PHOTO_TARGET_BYTES || typeof createImageBitmap !== "function") return file;
    let bitmap;
    try {
        bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
        return file;
    }
    let scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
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
        if (blob && blob.size <= PHOTO_TARGET_BYTES) break;
        if (quality > 0.66) quality -= 0.1;
        else scale *= 0.8;
    }
    bitmap.close?.();
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "document"}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
}

function uploadError(err, limitKb) {
    const status = err?.response?.status;
    const errors = err?.response?.data?.errors;
    if (status === 422 && errors) return (errors.file || errors.business || Object.values(errors)[0])?.[0] || "The file could not be uploaded.";
    if (status === 413) {
        return `The server would not accept a file this large. Upload a photo of the document (it is made smaller automatically) or a PDF smaller than ${formatSize(Math.min(limitKb, 1024) * 1024)}.`;
    }
    if (status === 419) return "Your session has expired. Refresh the page and try again.";
    if (status === 401 || status === 403) return "You are signed out. Sign in again, then upload the file.";
    if (!err?.response) return "Could not reach RAVU. Check your connection and try again.";
    return "The upload did not go through. Please try again.";
}

const tomorrow = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);

/** Review states, as RAVU staff set them in the RAVU Admin console. */
export const BUSINESS_STATUS = {
    none: { label: "Not registered", short: "To do", pill: "bg-slate-100 text-slate-700", box: "border-slate-200 bg-slate-50", text: "Register your business so RAVU can review it and set up your member offers." },
    incomplete: { label: "Documents needed", short: "Add documents", pill: "bg-sky-100 text-sky-800", box: "border-sky-200 bg-sky-50/60", text: "Your details are saved. Upload every required document and RAVU will start the review." },
    pending: { label: "Waiting for RAVU review", short: "In review", pill: "bg-amber-100 text-amber-800", box: "border-amber-200 bg-amber-50/60", text: "RAVU is checking your details and documents. Keep them up to date: any change goes back for review." },
    approved: { label: "Approved", short: "Approved", pill: "bg-emerald-100 text-emerald-800", box: "border-emerald-200 bg-emerald-50/60", text: "Your business is approved. RAVU will agree your member offers with you." },
    rejected: { label: "Changes needed", short: "Changes needed", pill: "bg-rose-100 text-rose-800", box: "border-rose-200 bg-rose-50/60", text: "RAVU could not approve the business yet. Fix what is noted below, then save to send it for review again." },
    suspended: { label: "Suspended", short: "Suspended", pill: "bg-slate-200 text-slate-800", box: "border-slate-300 bg-slate-100", text: "This business is suspended. Contact RAVU to make changes." },
    archived: { label: "Archived", short: "Archived", pill: "bg-slate-200 text-slate-800", box: "border-slate-300 bg-slate-100", text: "This business is archived. Contact RAVU to make changes." },
};

/** How far the partner is: details saved, documents uploaded, branches listed, RAVU's decision. */
export function registrationProgress(business, documents) {
    const required = documents.filter((d) => d.required);
    const uploaded = required.filter((d) => d.file).length;
    const documentsDone = Boolean(business) && uploaded === required.length;
    // A pending business is only really with RAVU once every required document is in.
    const status = !business ? "none" : business.status === "pending" && !documentsDone ? "incomplete" : business.status;
    return {
        status,
        detailsDone: Boolean(business),
        uploaded,
        requiredCount: required.length,
        documentsDone,
        branches: business?.locations?.length || 0,
    };
}

export function BusinessPanel({ business, documents, categories, areas, documentLimitKb = 5120, goToBranches }) {
    const progress = registrationProgress(business, documents);
    const status = BUSINESS_STATUS[progress.status] || BUSINESS_STATUS.pending;
    const locked = Boolean(business?.locked);

    const steps = [
        { label: "Business details", note: progress.detailsDone ? "Saved" : "Name, TIN and licence", done: progress.detailsDone },
        { label: "Documents", note: `${progress.uploaded} of ${progress.requiredCount} uploaded`, done: progress.documentsDone },
        { label: "Branches", note: progress.branches ? `${progress.branches} listed` : "Where members can visit", done: progress.branches > 0 },
        { label: "RAVU review", note: status.short, done: progress.status === "approved" },
    ];

    return (
        <div className="space-y-6">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-xs">
                <ol className="grid grid-cols-2 gap-px lg:grid-cols-4">
                    {steps.map((step, i) => (
                        <li key={step.label} className="flex min-w-0 items-center gap-3 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
                            <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                                    step.done ? "bg-emerald-600 text-white" : "bg-[#00289a]/10 text-[#00289a]"
                                }`}
                            >
                                {step.done ? <CheckCircle2 size={16} /> : i + 1}
                            </span>
                            <div className="min-w-0">
                                <p className="text-xs font-black text-slate-950">{step.label}</p>
                                <p className="truncate text-[11px] font-semibold text-slate-500">{step.note}</p>
                            </div>
                        </li>
                    ))}
                </ol>
            </div>

            <div className={`flex flex-col gap-2 rounded-2xl border p-5 sm:flex-row sm:items-start sm:gap-4 ${status.box}`}>
                <span className={`inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-2.5 py-1 text-[11px] font-bold ${status.pill}`}>
                    {locked ? <Lock size={12} /> : <Building2 size={12} />}
                    {status.label}
                </span>
                <div className="min-w-0 text-xs leading-relaxed text-slate-700">
                    <p>{status.text}</p>
                    {business?.review_reason && (
                        <p className="mt-2 rounded-lg bg-white/80 p-3 text-slate-800">
                            <span className="font-bold">RAVU&apos;s note: </span>
                            {business.review_reason}
                        </p>
                    )}
                </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-12">
                <BusinessDetailsForm business={business} categories={categories} areas={areas} locked={locked} />
                <DocumentsCard business={business} documents={documents} locked={locked} progress={progress} limitKb={documentLimitKb} goToBranches={goToBranches} />
            </div>
        </div>
    );
}

function BusinessDetailsForm({ business, categories, areas, locked }) {
    const form = useForm({
        name: business?.name || "",
        business_category: business?.business_category || "",
        description: business?.description || "",
        phone: business?.phone || "",
        address: business?.address || "",
        area_code: business?.area_code || "",
        tin: business?.tin || "",
        business_licence_number: business?.business_licence_number || "",
        business_licence_expires_on: business?.business_licence_expires_on || "",
        consent_confirmed: Boolean(business),
    });
    const { errors } = usePage().props;
    const set = (field) => (e) => form.setData(field, e.target.type === "checkbox" ? e.target.checked : e.target.value);
    const submit = (e) => {
        e.preventDefault();
        form.post("/partner/business", { preserveScroll: true });
    };

    return (
        <form onSubmit={submit} noValidate className={`${card} min-w-0 space-y-6 sm:p-8 xl:col-span-7`}>
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                <div>
                    <h2 className="text-lg font-black text-slate-950">Business details</h2>
                    <p className="text-xs text-slate-500">As registered with TRA and your licensing authority.</p>
                </div>
                <button type="submit" disabled={locked || form.processing} className={`${primaryButton} self-start sm:self-auto`}>
                    {form.processing ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>{business ? "Save changes" : "Register business"}</span>
                </button>
            </div>
            {errors?.business && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-700">{errors.business}</p>}

            <fieldset disabled={locked} className="space-y-6">
                <FormSection title="About the business">
                    <Field id="biz-name" label="Business name" error={form.errors.name}>
                        <input id="biz-name" type="text" autoComplete="organization" value={form.data.name} onChange={set("name")} className={inputClass} />
                    </Field>
                    <Field id="biz-category" label="Business type" error={form.errors.business_category}>
                        <input
                            id="biz-category"
                            type="text"
                            list="biz-categories"
                            placeholder="e.g. Garage and repairs"
                            value={form.data.business_category}
                            onChange={set("business_category")}
                            className={inputClass}
                        />
                        <datalist id="biz-categories">
                            {categories.map((c) => (
                                <option key={c} value={c} />
                            ))}
                        </datalist>
                    </Field>
                    <Field id="biz-description" label="What you offer (optional)" error={form.errors.description} wide>
                        <textarea
                            id="biz-description"
                            rows={3}
                            placeholder="e.g. Boda boda servicing, brakes and tyres"
                            value={form.data.description}
                            onChange={set("description")}
                            className={inputClass}
                        />
                    </Field>
                </FormSection>

                <FormSection title="Registration">
                    <Field id="biz-tin" label="TIN" hint="9 digits from your TRA certificate" error={form.errors.tin}>
                        <input id="biz-tin" type="text" inputMode="numeric" placeholder="123-456-789" value={form.data.tin} onChange={set("tin")} className={`${inputClass} font-mono`} />
                    </Field>
                    <Field id="biz-licence" label="Business licence number" error={form.errors.business_licence_number}>
                        <input id="biz-licence" type="text" value={form.data.business_licence_number} onChange={set("business_licence_number")} className={`${inputClass} font-mono`} />
                    </Field>
                    <Field id="biz-licence-expiry" label="Licence expiry date" error={form.errors.business_licence_expires_on}>
                        <input
                            id="biz-licence-expiry"
                            type="date"
                            min={tomorrow()}
                            value={form.data.business_licence_expires_on}
                            onChange={set("business_licence_expires_on")}
                            className={inputClass}
                        />
                    </Field>
                </FormSection>

                <FormSection title="Contact and location">
                    <Field id="biz-phone" label="Business phone" error={form.errors.phone}>
                        <input id="biz-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" value={form.data.phone} onChange={set("phone")} className={inputClass} />
                    </Field>
                    <AreaField id="biz-area" areas={areas} value={form.data.area_code} onChange={set("area_code")} error={form.errors.area_code} />
                    <Field id="biz-address" label="Street address" error={form.errors.address} wide>
                        <input id="biz-address" type="text" autoComplete="street-address" placeholder="e.g. Kawawa Road, near Morocco" value={form.data.address} onChange={set("address")} className={inputClass} />
                    </Field>
                </FormSection>

                <div>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs leading-relaxed text-slate-700">
                        <input type="checkbox" checked={form.data.consent_confirmed} onChange={set("consent_confirmed")} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-[#00289a]" />
                        <span>These details are correct, and RAVU may check them and my documents with the issuing authorities.</span>
                    </label>
                    {form.errors.consent_confirmed && <p role="alert" className="mt-1.5 text-xs text-rose-700">{form.errors.consent_confirmed}</p>}
                </div>
            </fieldset>
        </form>
    );
}

function DocumentsCard({ business, documents, locked, progress, limitKb, goToBranches }) {
    return (
        <div className={`${card} min-w-0 space-y-4 sm:p-7 xl:col-span-5 xl:self-start`}>
            <div>
                <div className="flex items-center justify-between gap-3">
                    <h2 className="text-lg font-black text-slate-950">Documents</h2>
                    <span className="rounded-full bg-[#00289a]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#00289a] tabular-nums">
                        {progress.uploaded}/{progress.requiredCount}
                    </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">PDF or a clear photo (JPG, PNG, WebP), up to {formatSize(limitKb * 1024)} each. Large photos are made smaller for you. Only you and RAVU can open them.</p>
            </div>

            {!business ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center">
                    <FileText size={24} className="mx-auto text-slate-300" />
                    <p className="mt-2 text-xs font-semibold text-slate-600">Register your business details first, then upload your documents here.</p>
                </div>
            ) : (
                <ul className="space-y-3">
                    {documents.map((doc) => (
                        <DocumentRow key={doc.type} doc={doc} locked={locked} limitKb={limitKb} />
                    ))}
                </ul>
            )}

            {business && progress.documentsDone && progress.branches <= 1 && (
                <button type="button" onClick={goToBranches} className="w-full cursor-pointer rounded-xl border border-sky-100 bg-sky-50/70 p-3.5 text-left text-xs text-slate-700 hover:bg-sky-50">
                    <span className="font-bold text-slate-900">More than one branch or station?</span> Add them under Branches &amp; Stations →
                </button>
            )}
        </div>
    );
}

function DocumentRow({ doc, locked, limitKb }) {
    const input = useRef(null);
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
                setError(`This file is ${formatSize(file.size)}; the limit is ${formatSize(limitKb * 1024)}. Upload a smaller PDF, or a photo of the document instead.`);
                return;
            }
            const body = new FormData();
            body.append("file", file);
            const { data } = await window.axios.post(`/partner/business/documents/${doc.type}`, body, {
                headers: { Accept: "application/json" },
                onUploadProgress: (p) => setProgress(p.total ? Math.round((p.loaded / p.total) * 100) : 0),
            });
            toast.success(data?.message || `${doc.label} uploaded.`);
            router.reload({ only: ["business", "documents"] });
        } catch (err) {
            setError(uploadError(err, limitKb));
        } finally {
            setProgress(null);
        }
    };
    const uploading = progress !== null;

    return (
        <li className={`rounded-xl border p-4 ${doc.file ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200 bg-slate-50/60"}`}>
            <div className="flex items-start gap-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${doc.file ? "bg-emerald-600 text-white" : "bg-white text-slate-400 ring-1 ring-slate-200"}`}>
                    {doc.file ? <CheckCircle2 size={18} /> : <FileText size={18} />}
                </span>
                <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 text-sm font-bold text-slate-950">
                        {doc.label}
                        {doc.required && !doc.file && <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Required</span>}
                    </p>
                    {doc.file ? (
                        <p className="truncate text-[11px] text-slate-600">
                            {doc.file.name} · {formatSize(doc.file.size)} · {formatDate(doc.file.uploaded_at)}
                        </p>
                    ) : (
                        <p className="text-[11px] leading-relaxed text-slate-500">{doc.hint}</p>
                    )}
                </div>
            </div>

            {uploading && (
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${doc.label}`}>
                    <div className="h-full rounded-full bg-[#00289a] transition-all" style={{ width: `${progress || 5}%` }} />
                </div>
            )}
            {error && <p role="alert" className="mt-2 text-xs text-rose-700">{error}</p>}

            <div className="mt-3 flex flex-wrap gap-2">
                <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={upload} aria-label={`Upload ${doc.label}`} tabIndex={-1} />
                <button type="button" disabled={locked || uploading} onClick={() => input.current?.click()} className={doc.file ? secondaryButton : `${primaryButton} py-2`}>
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
    phone: "",
    is_primary: primary,
    uses_business_tin: true,
    tin: "",
    uses_business_licence: true,
    business_licence_number: "",
    business_licence_expires_on: "",
});

export function BranchesPanel({ business, areas, goToBusiness }) {
    if (!business) {
        return (
            <div className={`${card} flex flex-col items-center px-6 py-14 text-center sm:py-20`}>
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#00289a]/10 text-[#00289a]">
                    <MapPin size={26} />
                </span>
                <h2 className="mt-4 text-lg font-black text-slate-950">Register your business first</h2>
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

    return <BranchesForm business={business} areas={areas} />;
}

function BranchesForm({ business, areas }) {
    const initial = business.locations?.length
        ? business.locations.map((l) => ({ ...emptyBranch(), ...Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v ?? ""])) }))
        : [emptyBranch(true)];
    const form = useForm({ locations: initial });
    const { errors } = usePage().props;
    const locked = Boolean(business.locked);

    const update = (index, field, value) =>
        form.setData(
            "locations",
            form.data.locations.map((branch, i) => {
                if (field === "is_primary") return { ...branch, is_primary: i === index };
                return i === index ? { ...branch, [field]: value } : branch;
            }),
        );
    const add = () => form.setData("locations", [...form.data.locations, emptyBranch(false)]);
    const remove = (index) => {
        const next = form.data.locations.filter((_, i) => i !== index);
        if (!next.some((b) => b.is_primary) && next.length) next[0] = { ...next[0], is_primary: true };
        form.setData("locations", next);
    };
    const submit = (e) => {
        e.preventDefault();
        form.put("/partner/business/branches", { preserveScroll: true });
    };
    const err = (i, field) => form.errors[`locations.${i}.${field}`];

    return (
        <form onSubmit={submit} noValidate className="space-y-6">
            <div className={`${card} flex flex-col justify-between gap-3 sm:flex-row sm:items-center`}>
                <div>
                    <h2 className="text-lg font-black text-slate-950">Branches &amp; Stations</h2>
                    <p className="text-xs text-slate-500">
                        Every place where RAVU members can use your offers. Each branch uses the business&apos;s TIN and licence unless it has its own.
                    </p>
                </div>
                <div className="flex shrink-0 gap-2">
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
                <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                    {errors?.business || form.errors.locations}
                </p>
            )}

            <fieldset disabled={locked} className="grid gap-5 lg:grid-cols-2">
                {form.data.locations.map((branch, i) => (
                    <div key={i} className={`${card} min-w-0 space-y-4`}>
                        <div className="flex items-center justify-between gap-3">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
                                <input type="radio" name="primary-branch" checked={branch.is_primary} onChange={() => update(i, "is_primary", true)} className="h-4 w-4 border-slate-300 text-[#00289a]" />
                                {branch.is_primary ? (
                                    <span className="inline-flex items-center gap-1 text-[#00289a]">
                                        <Star size={13} className="fill-current" /> Main location
                                    </span>
                                ) : (
                                    "Make main location"
                                )}
                            </label>
                            {form.data.locations.length > 1 && (
                                <button type="button" onClick={() => remove(i)} className="cursor-pointer rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50" aria-label={`Remove ${branch.label || "branch"}`}>
                                    <Trash2 size={14} />
                                </button>
                            )}
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field id={`b${i}-label`} label="Branch name" error={err(i, "label")}>
                                <input id={`b${i}-label`} type="text" placeholder="e.g. Kariakoo Station" value={branch.label} onChange={(e) => update(i, "label", e.target.value)} className={inputClass} />
                            </Field>
                            <AreaField id={`b${i}-area`} areas={areas} value={branch.area_code} onChange={(e) => update(i, "area_code", e.target.value)} error={err(i, "area_code")} />
                            <Field id={`b${i}-address`} label="Street address" error={err(i, "address")} wide>
                                <input id={`b${i}-address`} type="text" value={branch.address} onChange={(e) => update(i, "address", e.target.value)} className={inputClass} />
                            </Field>
                            <Field id={`b${i}-phone`} label="Branch phone (optional)" error={err(i, "phone")} wide>
                                <input id={`b${i}-phone`} type="tel" inputMode="tel" placeholder="0712 345 678" value={branch.phone} onChange={(e) => update(i, "phone", e.target.value)} className={inputClass} />
                            </Field>
                        </div>

                        <div className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-700">
                                <input type="checkbox" checked={branch.uses_business_tin} onChange={(e) => update(i, "uses_business_tin", e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-[#00289a]" />
                                Same TIN as the business
                            </label>
                            {!branch.uses_business_tin && (
                                <Field id={`b${i}-tin`} label="Branch TIN" error={err(i, "tin")}>
                                    <input id={`b${i}-tin`} type="text" inputMode="numeric" placeholder="123-456-789" value={branch.tin} onChange={(e) => update(i, "tin", e.target.value)} className={`${inputClass} font-mono`} />
                                </Field>
                            )}
                            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-700">
                                <input type="checkbox" checked={branch.uses_business_licence} onChange={(e) => update(i, "uses_business_licence", e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-[#00289a]" />
                                Same licence as the business
                            </label>
                            {!branch.uses_business_licence && (
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Field id={`b${i}-licence`} label="Licence number" error={err(i, "business_licence_number")}>
                                        <input id={`b${i}-licence`} type="text" value={branch.business_licence_number} onChange={(e) => update(i, "business_licence_number", e.target.value)} className={`${inputClass} font-mono`} />
                                    </Field>
                                    <Field id={`b${i}-expiry`} label="Licence expiry" error={err(i, "business_licence_expires_on")}>
                                        <input id={`b${i}-expiry`} type="date" min={tomorrow()} value={branch.business_licence_expires_on} onChange={(e) => update(i, "business_licence_expires_on", e.target.value)} className={inputClass} />
                                    </Field>
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </fieldset>
        </form>
    );
}

function AreaField({ id, areas, value, onChange, error }) {
    return (
        <Field id={id} label="Area" error={error}>
            {areas.length ? (
                <select id={id} value={value} onChange={onChange} className={inputClass}>
                    <option value="">Choose an area</option>
                    {areas.map((a) => (
                        <option key={a.code} value={a.code}>
                            {a.name}
                        </option>
                    ))}
                </select>
            ) : (
                <input id={id} type="text" placeholder="e.g. Kinondoni" value={value} onChange={onChange} className={inputClass} />
            )}
        </Field>
    );
}

function FormSection({ title, children }) {
    return (
        <div>
            <h3 className="mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">{title}</h3>
            <div className="grid gap-4 sm:grid-cols-2">{children}</div>
        </div>
    );
}

function Field({ id, label, hint, error, wide = false, children }) {
    return (
        <div className={wide ? "sm:col-span-2" : undefined}>
            <label htmlFor={id} className="mb-1.5 block text-xs font-bold text-slate-700">
                {label}
                {hint && <span className="ml-1.5 font-normal text-slate-400">{hint}</span>}
            </label>
            {children}
            {error && (
                <p role="alert" className="mt-1.5 flex items-start gap-1 text-xs text-rose-700">
                    <CircleAlert size={13} className="mt-px shrink-0" />
                    {error}
                </p>
            )}
        </div>
    );
}
