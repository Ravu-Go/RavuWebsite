import { ChevronLeft, ChevronRight, CircleAlert, Flag, Loader2, MessageSquareText, Star } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import InfoTip from "../InfoTip";
import Select from "../Select";
import { cardClass, Dialog, Field, inputClass, primaryButton, secondaryButton } from "./portalUi";
import { firstError, when } from "./workspaceUi";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Dar_es_Salaam" });

function Stars({ rating, size = 15 }) {
    return (
        <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
            {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} size={size} aria-hidden="true" className={n <= rating ? "fill-[#1864E8] text-[#1864E8]" : "fill-slate-200 text-slate-200"} />
            ))}
        </span>
    );
}

/**
 * Reviews members wrote about the business in the RAVU app. Partners read them, reply in public and
 * report one to RAVU when it breaks the rules; they never edit or delete a member's words.
 */
export default function Reviews({ branches = [], onChanged }) {
    const [filters, setFilters] = useState({ rating: "", response: "", location_id: "" });
    const [page, setPage] = useState(1);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [reporting, setReporting] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = Object.fromEntries(Object.entries({ ...filters, page }).filter(([, v]) => v !== "" && v != null));
            const { data: result } = await window.axios.get("/partner/reviews", { params });
            setData(result);
        } catch (e) {
            setError(firstError(e));
        } finally {
            setLoading(false);
        }
    }, [filters, page]);

    useEffect(() => {
        load();
    }, [load]);

    const set = (key) => (value) => {
        setFilters((f) => ({ ...f, [key]: value }));
        setPage(1);
    };
    const changed = () => {
        load();
        onChanged?.();
    };

    const summary = data?.summary;
    const pages = data ? Math.max(1, Math.ceil(data.total / data.per_page)) : 1;
    const filtered = Object.values(filters).some(Boolean);

    return (
        <div className="space-y-5">
            <section className={`${cardClass} p-4 sm:p-6`}>
                <div className="flex items-center gap-2">
                    <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Reviews</h2>
                    <InfoTip label="About reviews">
                        Members rate your business in the RAVU app after an order, booking or visit. Your reply is public under their review. If a review
                        is abusive, false or not about your business, report it and RAVU will look at it. You cannot change or remove a member's review.
                    </InfoTip>
                </div>

                {summary && summary.count > 0 && (
                    <div className="mt-5 grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
                        <div>
                            <p className="text-5xl font-semibold tabular-nums tracking-tight text-slate-950">{summary.average.toFixed(1)}</p>
                            <div className="mt-1.5">
                                <Stars rating={Math.round(summary.average)} size={17} />
                            </div>
                            <p className="mt-1 text-sm text-slate-500">
                                {summary.count.toLocaleString("en-GB")} {summary.count === 1 ? "review" : "reviews"}
                                {summary.unanswered > 0 && <>, {summary.unanswered.toLocaleString("en-GB")} without a reply</>}
                            </p>
                        </div>
                        <ul className="space-y-1.5 sm:max-w-md sm:justify-self-end sm:w-full" aria-label="Ratings">
                            {Object.entries(summary.distribution)
                                .sort(([a], [b]) => b - a)
                                .map(([rating, count]) => (
                                    <li key={rating} className="grid grid-cols-[3.25rem_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm">
                                        <span className="text-slate-600">{rating} star</span>
                                        <span className="h-2 overflow-hidden rounded-full bg-slate-100">
                                            <span className="block h-full rounded-full bg-[#1864E8]" style={{ width: `${summary.count ? (count / summary.count) * 100 : 0}%` }} />
                                        </span>
                                        <span className="text-right tabular-nums text-slate-500">{count}</span>
                                    </li>
                                ))}
                        </ul>
                    </div>
                )}
            </section>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <Select id="rev-rating" aria-label="Rating" size="sm" className="sm:w-40" value={filters.rating} onChange={set("rating")} options={[["", "Any rating"], ...[5, 4, 3, 2, 1].map((r) => [String(r), `${r} star`])]} />
                <Select id="rev-response" aria-label="Reply" size="sm" className="sm:w-44" value={filters.response} onChange={set("response")} options={[["", "Replied or not"], ["unanswered", "Needs a reply"], ["answered", "Replied"]]} />
                {branches.length > 1 && (
                    <Select id="rev-branch" aria-label="Branch" size="sm" className="col-span-2 sm:col-span-1 sm:w-44" value={filters.location_id} onChange={set("location_id")} options={[["", "All branches"], ...branches.map((b) => [String(b.id), b.label])]} />
                )}
            </div>

            {error ? (
                <section className={`${cardClass} flex flex-col items-center gap-3 px-6 py-10 text-center`}>
                    <CircleAlert size={20} className="text-rose-600" />
                    <p className="text-sm text-slate-700">{error}</p>
                    <button type="button" onClick={load} className={secondaryButton}>
                        Try again
                    </button>
                </section>
            ) : loading && !data ? (
                <div className="space-y-2" aria-busy="true" aria-label="Loading reviews">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200/60" />
                    ))}
                </div>
            ) : data.rows.length === 0 ? (
                <section className={`${cardClass} flex flex-col items-center px-6 py-14 text-center`}>
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBF3FE] text-[#040D35]">
                        <Star size={20} />
                    </span>
                    <p className="mt-4 text-sm font-semibold text-slate-900">{filtered ? "No reviews match these filters" : "No reviews yet"}</p>
                    <p className="mt-1 max-w-sm text-sm text-slate-500">{filtered ? "Try another rating or branch." : "Members can review you in the RAVU app after they buy, book or use a benefit. Their reviews appear here."}</p>
                </section>
            ) : (
                <ul className={`space-y-3 ${loading ? "opacity-60" : ""}`}>
                    {data.rows.map((review) => (
                        <ReviewCard key={review.id} review={review} onChanged={changed} onReport={() => setReporting(review)} />
                    ))}
                </ul>
            )}

            {pages > 1 && (
                <div className="flex items-center justify-between gap-3 text-sm text-slate-600">
                    <span className="tabular-nums">
                        Page {data.page} of {pages}
                    </span>
                    <div className="flex gap-1">
                        <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={`${secondaryButton} px-2.5`} aria-label="Previous page">
                            <ChevronLeft size={16} />
                        </button>
                        <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className={`${secondaryButton} px-2.5`} aria-label="Next page">
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
            )}

            {reporting && (
                <ReportDialog
                    review={reporting}
                    onClose={() => setReporting(null)}
                    onDone={() => {
                        setReporting(null);
                        toast.success("Review sent to RAVU");
                        changed();
                    }}
                />
            )}
        </div>
    );
}

function ReviewCard({ review, onChanged, onReport }) {
    const [editing, setEditing] = useState(false);
    const [text, setText] = useState(review.response || "");
    const [saving, setSaving] = useState(false);

    const save = async (value) => {
        setSaving(true);
        try {
            await window.axios.post(`/partner/reviews/${review.id}/response`, { response: value });
            setEditing(false);
            toast.success(value ? "Reply posted" : "Reply removed");
            onChanged();
        } catch (e) {
            toast.error(firstError(e));
        } finally {
            setSaving(false);
        }
    };

    const about = [review.offering, review.location, review.transaction_reference].filter(Boolean).join(", ");

    return (
        <li className={`${cardClass} p-4 sm:p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <Stars rating={review.rating} />
                        <span className="text-sm font-semibold text-slate-950">{review.member}</span>
                    </div>
                    {about && <p className="mt-0.5 truncate text-xs text-slate-500">{about}</p>}
                </div>
                <div className="flex items-center gap-2">
                    {review.moderation_status !== "published" && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">{review.moderation_label}</span>
                    )}
                    <span className="text-xs text-slate-500">{review.created_at ? day.format(new Date(review.created_at)) : ""}</span>
                </div>
            </div>
            {review.body ? <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-slate-800">{review.body}</p> : <p className="mt-3 text-sm text-slate-500">Rating only, no written review.</p>}

            {review.response && !editing && (
                <div className="mt-4 border-l-2 border-[#1864E8] pl-3.5">
                    <p className="text-xs font-semibold text-slate-900">Your reply{review.responded_by && <span className="font-normal text-slate-500"> by {review.responded_by}, {when(review.responded_at)}</span>}</p>
                    <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{review.response}</p>
                </div>
            )}

            {editing ? (
                <form
                    className="mt-4 space-y-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        save(text.trim());
                    }}
                >
                    <Field id={`reply-${review.id}`} label="Your reply" hint="Shown publicly under the review in the RAVU app.">
                        <textarea id={`reply-${review.id}`} rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} className={inputClass} autoFocus />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                        <button type="submit" disabled={!text.trim() || saving} className={primaryButton}>
                            {saving && <Loader2 size={15} className="animate-spin" />} {review.response ? "Save reply" : "Post reply"}
                        </button>
                        {review.response && (
                            <button type="button" disabled={saving} onClick={() => save(null)} className={secondaryButton}>
                                Remove reply
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => {
                                setEditing(false);
                                setText(review.response || "");
                            }}
                            className={secondaryButton}
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            ) : (
                review.can_respond && (
                    <div className="mt-4 flex flex-wrap gap-2">
                        <button type="button" onClick={() => setEditing(true)} className={secondaryButton}>
                            <MessageSquareText size={16} /> {review.response ? "Edit reply" : "Reply"}
                        </button>
                        {review.moderation_status === "published" && (
                            <button type="button" onClick={onReport} className={secondaryButton}>
                                <Flag size={16} /> Report
                            </button>
                        )}
                    </div>
                )
            )}
        </li>
    );
}

function ReportDialog({ review, onClose, onDone }) {
    const [reason, setReason] = useState("");
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await window.axios.post(`/partner/reviews/${review.id}/report`, { reason });
            onDone();
        } catch (err) {
            setError(err?.response?.data?.errors?.reason?.[0] || firstError(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog
            title="Report this review"
            size="sm"
            info="RAVU checks reported reviews against its review rules. A review that breaks them is hidden; one that does not stays up. The member is not told who reported it."
            onClose={onClose}
            footer={
                <>
                    <button type="button" onClick={onClose} className={secondaryButton}>
                        Cancel
                    </button>
                    <button type="submit" form="report-form" disabled={busy || reason.trim().length < 5} className={primaryButton}>
                        {busy && <Loader2 size={15} className="animate-spin" />} Send to RAVU
                    </button>
                </>
            }
        >
            <form id="report-form" onSubmit={submit}>
                <Field id="report-reason" label="What is wrong with it?" error={error}>
                    <textarea id="report-reason" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} data-autofocus />
                </Field>
            </form>
        </Dialog>
    );
}
