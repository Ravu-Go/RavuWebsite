import { Banknote, Building, CircleAlert, CreditCard, Loader2, Pencil, Plus, Smartphone, Wallet } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import InfoTip from "../InfoTip";
import Select from "../Select";
import { cardClass, ConfirmDialog, Dialog, Field, inputClass, primaryButton, secondaryButton } from "./portalUi";
import { firstError, PAYMENT_METHODS } from "./workspaceUi";

const ICONS = { cash: Banknote, mobile_money: Smartphone, bank_transfer: Building, card: CreditCard, other: Wallet };
const SUGGESTED = { cash: "Cash", mobile_money: "M-Pesa", bank_transfer: "Bank transfer", card: "Card", other: "" };

/**
 * Payment Methods: how members can pay this business, with the instructions to give them. Payments are
 * collected by the partner; nothing here takes money or marks an order as paid.
 */
export default function PaymentMethods({ branches = [] }) {
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [editing, setEditing] = useState(null); // "new" | method
    const [confirm, setConfirm] = useState(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        setError(null);
        try {
            const { data: result } = await window.axios.get("/partner/payment-methods");
            setData(result);
        } catch (e) {
            setError(firstError(e));
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const toggle = async () => {
        setBusy(true);
        try {
            const { data: result } = await window.axios.post(`/partner/payment-methods/${confirm.id}/status`, { active: !confirm.active, version: confirm.version });
            setData(result);
            toast.success(confirm.active ? `${confirm.label} hidden` : `${confirm.label} offered again`);
            setConfirm(null);
        } catch (e) {
            toast.error(firstError(e));
        } finally {
            setBusy(false);
        }
    };

    const ownBranches = data?.own_branches ? branches.filter((b) => data.own_branches.includes(b.id)) : branches;

    return (
        <div className="space-y-5">
            <section className={`${cardClass} p-4 sm:p-6`}>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-2">
                        <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Payment Methods</h2>
                        <InfoTip label="About payment methods">
                            The ways members can pay you, with the till number, account or instructions to give them. You collect payment yourself; RAVU does not
                            take or hold money. Setting up a method never marks an order as paid: record each payment on the order or booking.
                        </InfoTip>
                    </div>
                    {data && (
                        <button type="button" onClick={() => setEditing("new")} className={primaryButton}>
                            <Plus size={16} /> Add payment method
                        </button>
                    )}
                </div>
            </section>

            {error ? (
                <section className={`${cardClass} flex flex-col items-center gap-3 px-6 py-10 text-center`}>
                    <CircleAlert size={20} className="text-rose-600" />
                    <p className="text-sm text-slate-700">{error}</p>
                    <button type="button" onClick={load} className={secondaryButton}>
                        Try again
                    </button>
                </section>
            ) : !data ? (
                <div className="grid gap-3 md:grid-cols-2" aria-busy="true" aria-label="Loading payment methods">
                    {[0, 1].map((i) => (
                        <div key={i} className="h-32 animate-pulse rounded-xl bg-slate-200/60" />
                    ))}
                </div>
            ) : data.methods.length === 0 ? (
                <section className={`${cardClass} flex flex-col items-center px-6 py-12 text-center`}>
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBF3FE] text-[#040D35]">
                        <Wallet size={20} />
                    </span>
                    <p className="mt-4 text-sm font-semibold text-slate-900">No payment methods yet</p>
                    <p className="mt-1 max-w-sm text-sm text-slate-500">Add how members can pay you, such as cash at the counter or your M-Pesa till, so your team gives the same details every time.</p>
                    <button type="button" onClick={() => setEditing("new")} className={`${primaryButton} mt-5`}>
                        <Plus size={16} /> Add payment method
                    </button>
                </section>
            ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                    {data.methods.map((m) => {
                        const Icon = ICONS[m.method] || Wallet;
                        return (
                            <li key={m.id} className={`${cardClass} flex flex-col p-5 ${m.active ? "" : "bg-slate-50"}`}>
                                <div className="flex items-start gap-3">
                                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${m.active ? "bg-[#EBF3FE] text-[#040D35]" : "bg-slate-100 text-slate-400"}`}>
                                        <Icon size={19} />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className="flex flex-wrap items-center gap-x-2 text-base font-semibold text-slate-950">
                                            <span className="truncate">{m.label}</span>
                                            {!m.active && <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-xs font-semibold text-slate-600">Hidden</span>}
                                        </p>
                                        <p className="text-sm text-slate-500">
                                            {m.method_label}, {m.branch || "every branch"}
                                        </p>
                                    </div>
                                </div>
                                {(m.account_reference || m.instructions) && (
                                    <dl className="mt-4 space-y-2 text-sm">
                                        {m.account_reference && (
                                            <div className="flex gap-3">
                                                <dt className="w-24 shrink-0 text-slate-500">Pay to</dt>
                                                <dd className="min-w-0 break-words font-medium tabular-nums text-slate-900">{m.account_reference}</dd>
                                            </div>
                                        )}
                                        {m.instructions && (
                                            <div className="flex gap-3">
                                                <dt className="w-24 shrink-0 text-slate-500">Tell members</dt>
                                                <dd className="min-w-0 whitespace-pre-line break-words text-slate-700">{m.instructions}</dd>
                                            </div>
                                        )}
                                    </dl>
                                )}
                                {m.can_edit && (
                                    <div className="mt-auto flex gap-2 pt-4">
                                        <button type="button" onClick={() => setEditing(m)} className={secondaryButton}>
                                            <Pencil size={15} /> Edit
                                        </button>
                                        <button type="button" onClick={() => setConfirm(m)} className={secondaryButton}>
                                            {m.active ? "Hide" : "Offer again"}
                                        </button>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            {editing && data && (
                <MethodDialog
                    method={editing === "new" ? null : editing}
                    branches={ownBranches}
                    anyBranch={data.own_branches === null}
                    onClose={() => setEditing(null)}
                    onSaved={(result) => {
                        setData(result);
                        toast.success(editing === "new" ? "Payment method added" : "Changes saved");
                        setEditing(null);
                    }}
                />
            )}
            {confirm && (
                <ConfirmDialog
                    title={confirm.active ? `Hide ${confirm.label}?` : `Offer ${confirm.label} again?`}
                    confirmLabel={confirm.active ? "Hide method" : "Offer again"}
                    busy={busy}
                    onConfirm={toggle}
                    onClose={() => setConfirm(null)}
                >
                    {confirm.active
                        ? "Your team stops seeing it as a way to pay. Payments already recorded with it stay as they are."
                        : "Your team sees it again as a way members can pay."}
                </ConfirmDialog>
            )}
        </div>
    );
}

function MethodDialog({ method, branches, anyBranch, onClose, onSaved }) {
    const [form, setForm] = useState(() => ({
        method: method?.method || "mobile_money",
        label: method?.label ?? SUGGESTED.mobile_money,
        account_reference: method?.account_reference || "",
        instructions: method?.instructions || "",
        location_id: method?.location_id ? String(method.location_id) : anyBranch ? "" : String(branches[0]?.id || ""),
    }));
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

    const submit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setErrors({});
        try {
            const body = { ...form, location_id: form.location_id || null };
            const { data } = method
                ? await window.axios.put(`/partner/payment-methods/${method.id}`, { ...body, version: method.version })
                : await window.axios.post("/partner/payment-methods", body);
            onSaved(data);
        } catch (err) {
            const fieldErrors = err?.response?.data?.errors;
            if (fieldErrors) setErrors(Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [k, v[0]])));
            else toast.error(firstError(err));
        } finally {
            setSaving(false);
        }
    };

    const branchOptions = [...(anyBranch ? [["", "Every branch"]] : []), ...branches.map((b) => [String(b.id), b.label])];

    return (
        <Dialog
            title={method ? `Edit ${method.label}` : "Add a payment method"}
            onClose={onClose}
            footer={
                <>
                    <button type="button" onClick={onClose} className={secondaryButton}>
                        Cancel
                    </button>
                    <button type="submit" form="method-form" disabled={saving} className={primaryButton}>
                        {saving && <Loader2 size={15} className="animate-spin" />} {method ? "Save changes" : "Add method"}
                    </button>
                </>
            }
        >
            <form id="method-form" onSubmit={submit} noValidate className="grid gap-5 sm:grid-cols-2">
                <Field id="pm-method" label="Type" error={errors.method}>
                    <Select
                        id="pm-method"
                        value={form.method}
                        onChange={(value) =>
                            setForm((f) => ({ ...f, method: value, label: !f.label || Object.values(SUGGESTED).includes(f.label) ? SUGGESTED[value] : f.label }))
                        }
                        options={PAYMENT_METHODS}
                    />
                </Field>
                <Field id="pm-label" label="Name" error={errors.label} hint="The name your team and members know it by, such as M-Pesa till or CRDB account.">
                    <input id="pm-label" value={form.label} onChange={(e) => set("label")(e.target.value)} maxLength={80} className={inputClass} data-autofocus />
                </Field>
                {form.method !== "cash" && (
                    <Field id="pm-ref" label="Number or account" optional wide error={errors.account_reference} hint="Till or paybill number, phone number, or bank account members pay into.">
                        <input id="pm-ref" value={form.account_reference} onChange={(e) => set("account_reference")(e.target.value)} maxLength={80} className={inputClass} autoComplete="off" />
                    </Field>
                )}
                <Field id="pm-instructions" label="Instructions for members" optional wide error={errors.instructions} hint="What a member should do, for example which name to expect or to share the confirmation message.">
                    <textarea id="pm-instructions" value={form.instructions} onChange={(e) => set("instructions")(e.target.value)} maxLength={500} rows={3} className={`${inputClass} min-h-[88px] py-2.5`} />
                </Field>
                {branchOptions.length > 1 && (
                    <Field id="pm-branch" label="Where it applies" wide error={errors.location_id}>
                        <Select id="pm-branch" value={form.location_id} onChange={set("location_id")} options={branchOptions} />
                    </Field>
                )}
                {errors.version && <p className="text-sm text-rose-700 sm:col-span-2">{errors.version}</p>}
            </form>
        </Dialog>
    );
}
