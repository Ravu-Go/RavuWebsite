import { router } from "@inertiajs/react";
import { Check, ChevronLeft, ChevronRight, ImageOff, Info, Package, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Dialog, Segmented, StatusPill, dangerButton, inputClass, primaryButton, secondaryButton } from "../partner/portalUi";
import InfoTip from "../InfoTip";

/* ==========================================================================
   Offering reviews — partner products and services, one decision each.
   Approving an offering does not approve the business or any discount, and
   only approved offerings may reach members. A partner's later change to a
   reviewed detail (name, price, picture…) sends it back to this queue.
   ========================================================================== */

const FILTERS = [
    ["pending", "To review"],
    ["approved", "Approved"],
    ["rejected", "Not approved"],
    ["archived", "Archived"],
    ["all", "All"],
];

const BUSINESS_STATUS = {
    approved: "Business approved",
    pending: "Business not approved yet",
    rejected: "Business rejected",
    suspended: "Business suspended",
};

const day = (iso) => (iso ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(iso)) : "—");

function Thumb({ item, size = "h-14 w-14" }) {
    return item.image_url ? (
        <img src={item.image_url} alt="" className={`${size} shrink-0 rounded-xl border border-slate-200 bg-slate-50 object-cover`} loading="lazy" />
    ) : (
        <span className={`${size} grid shrink-0 place-items-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-slate-400`}>
            <Package size={18} aria-hidden="true" />
        </span>
    );
}

function statusOf(item) {
    return item.status === "archived" ? "archived" : item.review_status;
}

export default function OfferingReviews({ data, loading, onChange }) {
    const [query, setQuery] = useState(data?.search || "");
    const [open, setOpen] = useState(null);
    useEffect(() => setQuery(data?.search || ""), [data?.search]);
    // Keep the open dialog in step with the reloaded list (or close it once the item leaves the filter).
    useEffect(() => {
        if (open && data?.items) setOpen((current) => data.items.find((i) => i.id === current?.id) || current);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data?.items]);

    if (!data) {
        return <p className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading offerings…</p>;
    }
    if (data.available === false) {
        return (
            <p className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
                <Info size={16} className="mt-0.5 shrink-0 text-slate-400" />
                Offering reviews start once the RAVU app's database has partner offerings (RAVU API update "partner offerings and discount targeting").
            </p>
        );
    }

    const filter = data.filter;
    const params = (extra) => ({ review: filter, q: data.search || undefined, ...extra });
    const counts = data.counts || {};
    const submit = (e) => {
        e.preventDefault();
        onChange(params({ q: query.trim() || undefined, page: undefined }));
    };

    return (
        <div className={`space-y-5 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="max-w-full overflow-x-auto">
                    <Segmented
                        label="Review status"
                        value={filter}
                        onChange={(key) => onChange(params({ review: key, page: undefined }))}
                        options={FILTERS.map(([key, label]) => [key, label, counts[key]])}
                    />
                </div>
                <form onSubmit={submit} className="relative w-full sm:w-auto">
                    <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Offering, category or business"
                        aria-label="Search offerings"
                        className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[13px] focus:border-[#040D35] focus:outline-none focus:ring-4 focus:ring-[#040D35]/10 sm:w-64"
                    />
                </form>
            </div>

            <section className="rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                <header className="border-b border-slate-100 px-4 py-3.5 sm:px-5">
                    <h3 className="flex items-center gap-1.5 text-[14px] font-semibold tracking-tight text-slate-900">
                        {filter === "pending" ? "Waiting for a decision" : FILTERS.find(([k]) => k === filter)?.[1]}
                        {filter === "pending" && (
                            <InfoTip label="About offering reviews">
                                Oldest first. Each product or service is decided on its own: approving one doesn&apos;t approve the business or a discount, and members only see approved offerings.
                            </InfoTip>
                        )}
                    </h3>
                    {filter !== "pending" && <p className="mt-0.5 text-[12.5px] text-slate-500">{`${data.total} ${data.total === 1 ? "offering" : "offerings"}.`}</p>}
                </header>

                {data.items.length === 0 ? (
                    <p className="px-5 py-12 text-center text-sm text-slate-500">
                        {data.search ? "No offerings match that search." : filter === "pending" ? "Nothing to review. New and changed offerings appear here." : "No offerings here yet."}
                    </p>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {data.items.map((item) => (
                            <li key={item.id}>
                                <button
                                    type="button"
                                    onClick={() => setOpen(item)}
                                    className="flex w-full cursor-pointer items-center gap-3.5 px-4 py-3 text-left transition hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none sm:px-5"
                                >
                                    <Thumb item={item} />
                                    <span className="min-w-0 flex-1">
                                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                            <span className="truncate text-[14px] font-semibold text-slate-900">{item.name}</span>
                                            <StatusPill status={statusOf(item)} />
                                        </span>
                                        <span className="mt-0.5 block truncate text-[12.5px] text-slate-500">
                                            {item.business?.name || "Unknown business"} · {item.kind === "product" ? "Product" : "Service"} · {item.category}
                                        </span>
                                    </span>
                                    <span className="hidden shrink-0 text-right sm:block">
                                        <span className="block text-[13px] font-semibold text-slate-800">{item.price_label || "No price"}</span>
                                        <span className="block text-[12px] text-slate-500">Updated {day(item.updated_at)}</span>
                                    </span>
                                    <ChevronRight size={16} className="shrink-0 text-slate-300" aria-hidden="true" />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}

                {data.last_page > 1 && (
                    <footer className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-[13px] text-slate-600 sm:px-5">
                        <span>
                            Page {data.page} of {data.last_page}
                        </span>
                        <span className="flex gap-2">
                            <button type="button" className={secondaryButton} disabled={data.page <= 1} onClick={() => onChange(params({ page: data.page - 1 }))}>
                                <ChevronLeft size={15} /> Previous
                            </button>
                            <button type="button" className={secondaryButton} disabled={data.page >= data.last_page} onClick={() => onChange(params({ page: data.page + 1 }))}>
                                Next <ChevronRight size={15} />
                            </button>
                        </span>
                    </footer>
                )}
            </section>

            {open && <ReviewDialog item={open} onClose={() => setOpen(null)} />}
        </div>
    );
}

function Detail({ label, children }) {
    return (
        <div>
            <dt className="text-[12px] font-medium text-slate-500">{label}</dt>
            <dd className="mt-0.5 text-[13.5px] font-medium text-slate-900">{children}</dd>
        </div>
    );
}

function ReviewDialog({ item, onClose }) {
    const [rejecting, setRejecting] = useState(false);
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState(false);
    const [errors, setErrors] = useState({});
    const archived = item.status === "archived";

    const decide = (action) => {
        setBusy(true);
        setErrors({});
        router.post(
            `/super-admin/offerings/${item.id}/${action}`,
            { version: item.version, ...(action === "reject" ? { reason } : {}) },
            {
                preserveScroll: true,
                preserveState: true,
                only: ["offeringReviews", "partnerSummary", "flash", "errors"],
                onSuccess: () => onClose(),
                onError: (e) => setErrors(e),
                onFinish: () => setBusy(false),
            },
        );
    };

    const footer = archived ? (
        <button type="button" className={secondaryButton} onClick={onClose}>
            Close
        </button>
    ) : rejecting ? (
        <>
            <button type="button" className={secondaryButton} onClick={() => setRejecting(false)} disabled={busy}>
                Back
            </button>
            <button type="button" className={dangerButton} onClick={() => decide("reject")} disabled={busy || !reason.trim()}>
                <X size={15} /> Don't approve
            </button>
        </>
    ) : (
        <>
            {item.review_status !== "rejected" && (
                <button type="button" className={secondaryButton} onClick={() => setRejecting(true)} disabled={busy}>
                    Don't approve…
                </button>
            )}
            {item.review_status !== "approved" && (
                <button type="button" className={primaryButton} onClick={() => decide("approve")} disabled={busy}>
                    <Check size={15} /> Approve
                </button>
            )}
            {item.review_status === "approved" && (
                <button type="button" className={secondaryButton} onClick={() => setRejecting(true)} disabled={busy}>
                    Withdraw approval…
                </button>
            )}
        </>
    );

    return (
        <Dialog title={item.name} description={`${item.business?.name || "Unknown business"} · ${item.kind === "product" ? "Product" : "Service"}`} onClose={onClose} footer={footer}>
            <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={statusOf(item)} />
                    {item.business && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">{BUSINESS_STATUS[item.business.status] || item.business.status}</span>
                    )}
                </div>

                {item.image_url ? (
                    <a href={item.image_url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                        <img src={item.image_url} alt={`Picture of ${item.name}`} className="max-h-72 w-full object-contain" />
                    </a>
                ) : (
                    <p className="flex items-center gap-2 rounded-xl border border-dashed border-slate-200 px-3.5 py-3 text-[13px] text-slate-500">
                        <ImageOff size={15} aria-hidden="true" /> No picture.
                    </p>
                )}

                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Detail label="Category">{item.category}</Detail>
                    <Detail label="Price">{item.price_label || "No price given"}</Detail>
                    <Detail label="Pricing">{item.pricing_label || "—"}</Detail>
                    <Detail label="Availability">{{ available: "Available", limited: "Limited availability", unavailable: "Currently unavailable" }[item.availability] || "—"}</Detail>
                    <Detail label="Business type">{item.business?.category || "—"}</Detail>
                    <Detail label="Last changed">{day(item.updated_at)}</Detail>
                </dl>

                <div>
                    <p className="text-[12px] font-medium text-slate-500">Description</p>
                    <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-slate-800">{item.description || "No description."}</p>
                </div>

                {item.review_status === "rejected" && item.review_reason && (
                    <p className="rounded-xl bg-rose-50 px-3.5 py-3 text-[13px] text-rose-800">
                        <span className="font-semibold">Reason given {day(item.reviewed_at)}:</span> {item.review_reason}
                    </p>
                )}
                {item.review_status === "approved" && <p className="text-[12.5px] text-slate-500">Approved {day(item.reviewed_at)}.</p>}
                {archived && <p className="text-[12.5px] text-slate-500">The partner archived this offering. It can be reviewed again once they restore it.</p>}

                {errors.offering && (
                    <p role="alert" className="rounded-xl bg-amber-50 px-3.5 py-3 text-[13px] text-amber-900">
                        {errors.offering}
                    </p>
                )}

                {rejecting && (
                    <div>
                        <div className="flex items-center gap-1.5">
                            <label htmlFor="offering-reason" className="text-[13px] font-semibold text-slate-800">
                                What should the partner change?
                            </label>
                            <InfoTip label="About the reason">The partner sees this on the offering. Members never do.</InfoTip>
                        </div>
                        <textarea
                            id="offering-reason"
                            rows={3}
                            maxLength={300}
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            aria-invalid={Boolean(errors.reason)}
                            className={`${inputClass} mt-2`}
                            placeholder="For example: the picture shows a different product."
                            autoFocus
                        />
                        {errors.reason && <p className="mt-1 text-[12.5px] font-medium text-rose-600">{errors.reason}</p>}
                    </div>
                )}
            </div>
        </Dialog>
    );
}
