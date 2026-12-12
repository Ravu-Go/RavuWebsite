import { CircleAlert, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import InfoTip from "../InfoTip";

// Shared partner-portal building blocks, matching the styles of Business Registration and Partner Offers.
export const inputClass =
    "min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-base font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 transition focus:border-[#111D38] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#111D38]/10 aria-invalid:border-rose-300 sm:text-sm";
export const cardClass = "rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]";
export const primaryButton =
    "inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#111D38] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_1px_2px_rgba(17,29,56,0.25),inset_0_1px_0_rgba(255,255,255,0.14)] transition hover:bg-[#1c2d57] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111D38] disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButton =
    "inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111D38] disabled:cursor-not-allowed disabled:opacity-50";
export const dangerButton =
    "inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:cursor-not-allowed disabled:opacity-50";

// Review status of anything RAVU approves on its own (an offering, a discount).
export const REVIEW_STATUS = {
    pending: { label: "Pending review", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
    approved: { label: "Approved", tone: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
    rejected: { label: "Not approved", tone: "bg-rose-50 text-rose-800 ring-rose-200" },
    archived: { label: "Archived", tone: "bg-slate-100 text-slate-600 ring-slate-200" },
};

export function StatusPill({ status, children }) {
    const style = REVIEW_STATUS[status] || REVIEW_STATUS.pending;
    return (
        <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${style.tone}`}>
            {children || style.label}
        </span>
    );
}

export const tzs = (amount) => `TZS ${Math.round(Number(amount) || 0).toLocaleString("en-GB")}`;

/**
 * A labelled form field with its error, like Business Registration's. `optional` stays next to the
 * label; `hint` (an explanation, a format, a limit) sits behind an (i) icon.
 */
export function Field({ id, label, hint, optional = false, error, wide = false, children }) {
    return (
        <div className={wide ? "sm:col-span-2" : undefined}>
            <div className="mb-1.5 flex items-center gap-1.5">
                <label htmlFor={id} className="text-xs font-bold text-slate-700">
                    {label}
                    {optional && <span className="ml-1.5 font-normal text-slate-400">optional</span>}
                </label>
                {hint && <InfoTip label={`About ${typeof label === "string" ? label : "this field"}`}>{hint}</InfoTip>}
            </div>
            {children}
            {error && (
                <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-start gap-1 text-xs font-medium text-rose-700">
                    <CircleAlert size={13} className="mt-0.5 shrink-0" />
                    <span>{error}</span>
                </p>
            )}
        </div>
    );
}

/**
 * A modal dialog: Escape and the backdrop close it, focus moves into it and back to where it came
 * from, and Tab stays inside. Full-height sheet on phones, centred card from `sm` up.
 */
export function Dialog({ title, description, info, onClose, children, footer, size = "lg" }) {
    const titleId = useId();
    const panel = useRef(null);

    useEffect(() => {
        const opener = document.activeElement;
        const focusable = () => panel.current?.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') || [];
        (panel.current?.querySelector("[data-autofocus]") || [...focusable()].find((el) => !el.hasAttribute("data-infotip")))?.focus();
        const onKey = (e) => {
            if (e.key === "Escape") {
                e.stopPropagation();
                onClose();
            }
            if (e.key === "Tab") {
                const items = [...focusable()].filter((el) => !el.disabled);
                if (!items.length) return;
                const first = items[0];
                const last = items[items.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        };
        const overflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        window.addEventListener("keydown", onKey);
        return () => {
            window.removeEventListener("keydown", onKey);
            document.body.style.overflow = overflow;
            opener?.focus?.();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const widths = { sm: "sm:max-w-md", lg: "sm:max-w-2xl" };

    return (
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6">
            <div className="absolute inset-0 bg-slate-950/50" aria-hidden="true" onClick={onClose} />
            <div
                ref={panel}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className={`relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl ${widths[size] || widths.lg}`}
            >
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <h2 id={titleId} className="text-base font-bold tracking-tight text-slate-950">{title}</h2>
                            {info && <InfoTip label={`About ${title}`}>{info}</InfoTip>}
                        </div>
                        {description && <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">{description}</p>}
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                        <X size={18} />
                    </button>
                </div>
                <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">{children}</div>
                {footer && <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 sm:flex-row sm:justify-end sm:px-6">{footer}</div>}
            </div>
        </div>
    );
}

/** A confirmation before an action members would notice (archiving, pausing...). */
export function ConfirmDialog({ title, children, confirmLabel, onConfirm, onClose, busy = false, danger = false }) {
    return (
        <Dialog
            title={title}
            size="sm"
            onClose={onClose}
            footer={
                <>
                    <button type="button" onClick={onClose} className={secondaryButton} data-autofocus>
                        Cancel
                    </button>
                    <button type="button" onClick={onConfirm} disabled={busy} className={danger ? dangerButton : primaryButton}>
                        {confirmLabel}
                    </button>
                </>
            }
        >
            <div className="text-sm leading-relaxed text-slate-600">{children}</div>
        </Dialog>
    );
}

/** A segmented control (All / Products / Services). */
export function Segmented({ label, options, value, onChange }) {
    return (
        <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            {options.map(([key, text, count]) => (
                <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={value === key}
                    onClick={() => onChange(key)}
                    className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111D38] ${
                        value === key ? "bg-[#111D38] text-white" : "text-slate-600 hover:bg-slate-50 hover:text-slate-950"
                    }`}
                >
                    {text}
                    {count !== undefined && (
                        <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${value === key ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>{count}</span>
                    )}
                </button>
            ))}
        </div>
    );
}
