import { useForm } from "@inertiajs/react";
import { Loader2, Trash2, UserX } from "lucide-react";
import { useState } from "react";
import InfoTip from "../InfoTip";
import { cardClass, dangerButton, Dialog, Field, inputClass, secondaryButton } from "./portalUi";

/**
 * Deleting the business, or the whole partner account. Each opens a dialog where the partner types
 * a name back (the business name, or their email) before the red button unlocks.
 */

function DangerCard({ icon: Icon, title, info, action, onAction, disabled, note }) {
    return (
        <section aria-label={title} className={`${cardClass} flex flex-col gap-4 border-rose-200/80 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
            <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                    <Icon size={18} />
                </span>
                <div className="min-w-0">
                    <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-slate-950">
                        {title}
                        <InfoTip label={`About ${title.toLowerCase()}`}>{info}</InfoTip>
                    </h3>
                    {note && <p className="mt-0.5 text-xs font-medium text-slate-500">{note}</p>}
                </div>
            </div>
            <button type="button" onClick={onAction} disabled={disabled} className={`${secondaryButton} shrink-0 !border-rose-200 !text-rose-700 hover:!bg-rose-50`}>
                <Icon size={15} />
                {action}
            </button>
        </section>
    );
}

function ConfirmByTyping({ title, info, consequences, expected, field, label, url, confirmLabel, onClose }) {
    const form = useForm({ [field]: "" });
    const matches = form.data[field].trim().toLowerCase() === expected.trim().toLowerCase();

    const submit = (e) => {
        e.preventDefault();
        if (!matches || form.processing) return;
        form.delete(url, { preserveScroll: true, onSuccess: () => onClose() });
    };

    return (
        <Dialog
            title={title}
            info={info}
            size="sm"
            onClose={onClose}
            footer={
                <>
                    <button type="button" onClick={onClose} className={secondaryButton}>
                        Cancel
                    </button>
                    <button type="submit" form="confirm-delete" disabled={!matches || form.processing} className={dangerButton}>
                        {form.processing ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                        {form.processing ? "Deleting…" : confirmLabel}
                    </button>
                </>
            }
        >
            <form id="confirm-delete" onSubmit={submit} noValidate className="space-y-4">
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-[13px] leading-relaxed text-rose-900">
                    <p className="font-bold">This can&apos;t be undone.</p>
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                        {consequences.map((line) => (
                            <li key={line}>{line}</li>
                        ))}
                    </ul>
                </div>
                <Field id={`confirm-${field}`} label={label} error={form.errors[field]}>
                    <input
                        id={`confirm-${field}`}
                        data-autofocus
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={expected}
                        value={form.data[field]}
                        onChange={(e) => form.setData(field, e.target.value)}
                        aria-invalid={Boolean(form.errors[field])}
                        aria-describedby={form.errors[field] ? `confirm-${field}-error` : undefined}
                        className={inputClass}
                    />
                </Field>
            </form>
        </Dialog>
    );
}

export function DeleteBusinessCard({ business }) {
    const [open, setOpen] = useState(false);
    if (!business) return null;
    const suspended = business.status === "suspended";

    return (
        <>
            <DangerCard
                icon={Trash2}
                title="Delete business"
                info="Removes this business from RAVU. Your partner account stays, so you can register a new business later."
                note={suspended ? "A suspended business can only be closed by RAVU." : null}
                action="Delete business"
                disabled={suspended}
                onAction={() => setOpen(true)}
            />
            {open && (
                <ConfirmByTyping
                    title={`Delete ${business.name}?`}
                    info="RAVU keeps a record of past member discounts and redemptions, as the law and members' receipts require. Nothing else stays visible."
                    consequences={[
                        "The business leaves the RAVU app and the member directory.",
                        "Its member discounts stop and any waiting for review are withdrawn.",
                        "Its products, services and branches are no longer shown.",
                    ]}
                    expected={business.name}
                    field="confirm_name"
                    label={`Type ${business.name} to confirm`}
                    url="/partner/business"
                    confirmLabel="Delete business"
                    onClose={() => setOpen(false)}
                />
            )}
        </>
    );
}

export function DeleteAccountCard({ account, businessName }) {
    const [open, setOpen] = useState(false);
    const expected = account.email || "DELETE";

    return (
        <>
            <DangerCard
                icon={UserX}
                title="Delete account"
                info="Closes your RAVU partner account and signs you out everywhere, including the RAVU app."
                action="Delete account"
                onAction={() => setOpen(true)}
            />
            {open && (
                <ConfirmByTyping
                    title="Delete your partner account?"
                    info="RAVU keeps a record of past member discounts and redemptions, as the law and members' receipts require."
                    consequences={[
                        businessName ? `${businessName} is deleted too: it leaves the app and its discounts stop.` : null,
                        "You're signed out on every device, including the RAVU app.",
                        "You can't sign in with this account again.",
                    ].filter(Boolean)}
                    expected={expected}
                    field="confirm"
                    label={account.email ? "Type your email address to confirm" : "Type DELETE to confirm"}
                    url="/partner/account"
                    confirmLabel="Delete account"
                    onClose={() => setOpen(false)}
                />
            )}
        </>
    );
}
