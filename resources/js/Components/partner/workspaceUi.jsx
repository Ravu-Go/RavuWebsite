/** Pieces shared by the workspace's transaction, return and review screens. */

export const PAYMENT_METHODS = [["cash", "Cash"], ["mobile_money", "Mobile money"], ["bank_transfer", "Bank transfer"], ["card", "Card"], ["other", "Other"]];

// Status colour by what it means for the partner, not by type.
export const tone = (status) => {
    if (["pending", "requested", "awaiting_member_approval", "disputed"].includes(status)) return "bg-amber-50 text-amber-900 ring-amber-200";
    if (["completed", "confirmed_redemption", "paid"].includes(status)) return "bg-emerald-50 text-emerald-800 ring-emerald-200";
    if (["rejected", "cancelled", "failed", "declined", "no_show"].includes(status)) return "bg-slate-100 text-slate-600 ring-slate-200";
    return "bg-[#EBF3FE] text-[#040D35] ring-blue-200";
};

const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Dar_es_Salaam" });

export const when = (iso) => (iso ? dateTime.format(new Date(iso)) : "");

export const firstError = (error) => {
    const errors = error?.response?.data?.errors;
    if (errors) return Object.values(errors).flat()[0];
    if (error?.response?.status === 403) return error.response.data?.message || "You do not have permission to do this.";
    return "That did not go through. Check your connection and try again.";
};

export function Pill({ status, label }) {
    return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${tone(status)}`}>{label}</span>;
}
