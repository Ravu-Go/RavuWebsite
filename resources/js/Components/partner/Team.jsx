import { Check, CircleAlert, Loader2, Pencil, Plus, UserCog } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import InfoTip from "../InfoTip";
import Select from "../Select";
import { cardClass, ConfirmDialog, Dialog, Field, inputClass, primaryButton, secondaryButton } from "./portalUi";
import { firstError } from "./workspaceUi";

// Permissions grouped the way the work is, so the list reads like the sidebar.
const GROUPS = [
    ["Products and orders", ["products.view", "products.create", "products.update", "orders.view", "orders.accept", "orders.complete"]],
    ["Bookings and money", ["bookings.confirm", "bookings.quotation", "payments.record", "returns.manage"]],
    ["Members", ["customers.view", "reviews.respond", "benefits.redeem", "benefits.manage"]],
    ["Business", ["branches.manage", "reports.view", "payment_methods.manage", "team.manage"]],
];

/**
 * Team Members & Permissions: people with their own RAVU account who work in this business. Each has
 * a role, the things they may do, and optionally the branches they work at.
 */
export default function Team({ branches = [] }) {
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [editing, setEditing] = useState(null); // "new" | member
    const [confirm, setConfirm] = useState(null); // { member, status }
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        setError(null);
        try {
            const { data: result } = await window.axios.get("/partner/team");
            setData(result);
        } catch (e) {
            setError(firstError(e));
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const setStatus = async () => {
        setBusy(true);
        try {
            const { data: result } = await window.axios.post(`/partner/team/${confirm.member.id}/status`, { status: confirm.status, version: confirm.member.version });
            setData(result);
            toast.success({ active: "Access restored", suspended: "Access paused", removed: "Removed from the team" }[confirm.status]);
            setConfirm(null);
        } catch (e) {
            toast.error(firstError(e));
        } finally {
            setBusy(false);
        }
    };

    const branchLabel = (ids) => (ids.length === 0 ? "All branches" : ids.map((id) => branches.find((b) => b.id === id)?.label).filter(Boolean).join(", "));

    return (
        <div className="space-y-5">
            <section className={`${cardClass} p-4 sm:p-6`}>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-2">
                        <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Team Members</h2>
                        <InfoTip label="About team members">
                            Add people who already have a RAVU account by their email or Member ID. They sign in to this portal with their own account and see
                            only what you allow, at the branches you choose. Everything they do is recorded under their name. Pausing or removing someone
                            takes effect straight away.
                        </InfoTip>
                    </div>
                    {data && (
                        <button type="button" onClick={() => setEditing("new")} className={primaryButton}>
                            <Plus size={16} /> Add team member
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
                <div className="space-y-2" aria-busy="true" aria-label="Loading team">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-200/60" />
                    ))}
                </div>
            ) : (
                <section className={`${cardClass} overflow-hidden`}>
                    <ul className="divide-y divide-slate-100">
                        <li className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                            <Avatar name={data.owner.name} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold text-slate-950">
                                    {data.owner.name}
                                    {data.owner.is_you && <span className="font-normal text-slate-500"> (you)</span>}
                                </span>
                                <span className="block truncate text-xs text-slate-500">Owner, everything at every branch</span>
                            </span>
                        </li>
                        {data.members.map((m) => (
                            <li key={m.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
                                <span className="flex min-w-0 flex-1 items-center gap-3">
                                    <Avatar name={m.name} muted={m.status !== "active"} />
                                    <span className="min-w-0">
                                        <span className="block truncate text-sm font-semibold text-slate-950">
                                            {m.name}
                                            {m.is_you && <span className="font-normal text-slate-500"> (you)</span>}
                                            {m.status === "suspended" && (
                                                <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 align-middle text-xs font-semibold text-amber-900 ring-1 ring-inset ring-amber-200">Paused</span>
                                            )}
                                        </span>
                                        <span className="block truncate text-xs text-slate-500">
                                            {m.role_label}, {branchLabel(m.location_ids)}, {m.permissions.length} {m.permissions.length === 1 ? "permission" : "permissions"}
                                        </span>
                                    </span>
                                </span>
                                <span className="flex flex-wrap items-center gap-2 pl-12 sm:pl-0">
                                    {!m.is_you && (
                                        <>
                                            <button type="button" onClick={() => setEditing(m)} className={secondaryButton}>
                                                <Pencil size={15} /> Edit
                                            </button>
                                            <button type="button" onClick={() => setConfirm({ member: m, status: m.status === "active" ? "suspended" : "active" })} className={secondaryButton}>
                                                {m.status === "active" ? "Pause" : "Restore"}
                                            </button>
                                            <button type="button" onClick={() => setConfirm({ member: m, status: "removed" })} className={`${secondaryButton} !text-rose-700 hover:!border-rose-200 hover:!bg-rose-50`}>
                                                Remove
                                            </button>
                                        </>
                                    )}
                                </span>
                            </li>
                        ))}
                    </ul>
                    {data.members.length === 0 && (
                        <div className="flex flex-col items-center border-t border-slate-100 px-6 py-10 text-center">
                            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBF3FE] text-[#040D35]">
                                <UserCog size={20} />
                            </span>
                            <p className="mt-4 text-sm font-semibold text-slate-900">Only you for now</p>
                            <p className="mt-1 max-w-sm text-sm text-slate-500">Add a manager or staff so they can take orders, confirm bookings or check members without your password.</p>
                        </div>
                    )}
                </section>
            )}

            {editing && data && (
                <MemberDialog
                    member={editing === "new" ? null : editing}
                    catalogue={data}
                    branches={data.own_branches ? branches.filter((b) => data.own_branches.includes(b.id)) : branches}
                    onClose={() => setEditing(null)}
                    onSaved={(result, name) => {
                        setData(result);
                        setEditing(null);
                        toast.success(editing === "new" ? `${name} added to your team` : "Changes saved");
                    }}
                />
            )}
            {confirm && (
                <ConfirmDialog
                    title={{ active: "Restore access?", suspended: "Pause access?", removed: "Remove from the team?" }[confirm.status]}
                    confirmLabel={{ active: "Restore access", suspended: "Pause access", removed: "Remove" }[confirm.status]}
                    danger={confirm.status === "removed"}
                    busy={busy}
                    onConfirm={setStatus}
                    onClose={() => setConfirm(null)}
                >
                    {confirm.status === "removed"
                        ? `${confirm.member.name} loses access straight away. What they did stays in your history. You can add them again later.`
                        : confirm.status === "suspended"
                        ? `${confirm.member.name} cannot open the portal until you restore their access.`
                        : `${confirm.member.name} can sign in again with the same role and permissions.`}
                </ConfirmDialog>
            )}
        </div>
    );
}

function Avatar({ name, muted = false }) {
    return (
        <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${muted ? "bg-slate-100 text-slate-400" : "bg-[#EBF3FE] text-[#040D35]"}`}>
            {(name || "?").charAt(0).toUpperCase()}
        </span>
    );
}

function MemberDialog({ member, catalogue, branches, onClose, onSaved }) {
    const roleDefaults = (id) => catalogue.roles.find((r) => r.id === id)?.permissions.filter((p) => catalogue.grantable.includes(p)) || [];
    const [form, setForm] = useState(() => ({
        account: "",
        role: member?.role || "sales_staff",
        permissions: member ? member.permissions : roleDefaults("sales_staff"),
        location_ids: member ? member.location_ids : catalogue.own_branches || [],
    }));
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const labels = Object.fromEntries(catalogue.permissions.map((p) => [p.id, p.label]));

    const toggle = (key, value) =>
        setForm((f) => {
            const list = f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value];
            return { ...f, [key]: list, ...(key === "permissions" ? { role: f.role === "custom" ? "custom" : matchesRole(list) ? f.role : "custom" } : {}) };
        });
    const matchesRole = (list) => {
        const defaults = roleDefaults(form.role);
        return defaults.length === list.length && defaults.every((p) => list.includes(p));
    };

    const submit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setErrors({});
        try {
            const body = { role: form.role, permissions: form.permissions, location_ids: form.location_ids };
            const { data } = member
                ? await window.axios.put(`/partner/team/${member.id}`, { ...body, version: member.version })
                : await window.axios.post("/partner/team", { ...body, account: form.account.trim() });
            onSaved(data, member?.name || form.account.trim());
        } catch (err) {
            const fieldErrors = err?.response?.data?.errors;
            if (fieldErrors) setErrors(Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [k.split(".")[0], v[0]])));
            else toast.error(firstError(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog
            title={member ? `Edit ${member.name}` : "Add a team member"}
            onClose={onClose}
            footer={
                <>
                    <button type="button" onClick={onClose} className={secondaryButton}>
                        Cancel
                    </button>
                    <button type="submit" form="member-form" disabled={saving || form.permissions.length === 0} className={primaryButton}>
                        {saving && <Loader2 size={15} className="animate-spin" />} {member ? "Save changes" : "Add to team"}
                    </button>
                </>
            }
        >
            <form id="member-form" onSubmit={submit} noValidate className="space-y-5">
                {!member && (
                    <Field id="team-account" label="Email or Member ID" error={errors.account} hint="They need a RAVU account first. They sign in with it; you never see their password.">
                        <input id="team-account" value={form.account} onChange={(e) => setForm((f) => ({ ...f, account: e.target.value }))} placeholder="name@example.com or RAVU-00042" className={inputClass} autoComplete="off" data-autofocus />
                    </Field>
                )}
                <Field id="team-role" label="Role" error={errors.role} hint="A role ticks a starting set of permissions. Change any of them below.">
                    <Select
                        id="team-role"
                        value={form.role}
                        onChange={(role) => setForm((f) => ({ ...f, role, permissions: role === "custom" ? f.permissions : roleDefaults(role) }))}
                        options={catalogue.roles.map((r) => [r.id, r.label])}
                    />
                </Field>

                <fieldset>
                    <legend className="text-sm font-medium text-slate-900">What they can do</legend>
                    {errors.permissions && <p className="mt-1 text-sm text-rose-700">{errors.permissions}</p>}
                    <div className="mt-2 grid gap-4 sm:grid-cols-2">
                        {GROUPS.map(([group, ids]) => (
                            <div key={group}>
                                <p className="text-xs font-medium text-slate-500">{group}</p>
                                <ul className="mt-1.5 space-y-1">
                                    {ids.map((id) => {
                                        const allowed = catalogue.grantable.includes(id);
                                        const on = form.permissions.includes(id);
                                        return (
                                            <li key={id}>
                                                <label className={`flex min-h-[36px] items-center gap-2.5 rounded-md px-1.5 text-sm ${allowed ? "cursor-pointer text-slate-800 hover:bg-slate-50" : "cursor-not-allowed text-slate-400"}`}>
                                                    <input type="checkbox" className="peer sr-only" checked={on} disabled={!allowed} onChange={() => toggle("permissions", id)} />
                                                    <span
                                                        aria-hidden="true"
                                                        className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#1864E8] ${
                                                            on ? "border-[#040D35] bg-[#040D35] text-white" : "border-slate-300 bg-white"
                                                        }`}
                                                    >
                                                        {on && <Check size={13} strokeWidth={3} />}
                                                    </span>
                                                    {labels[id]}
                                                </label>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        ))}
                    </div>
                </fieldset>

                {branches.length > 1 && (
                    <fieldset>
                        <div className="flex items-center gap-1.5">
                            <legend className="text-sm font-medium text-slate-900">Branches</legend>
                            <InfoTip label="About branches">{catalogue.own_branches ? "Choose at least one of the branches you manage." : "None ticked: every branch, including new ones."}</InfoTip>
                        </div>
                        {errors.location_ids && <p className="mt-1 text-sm text-rose-700">{errors.location_ids}</p>}
                        <ul className="mt-2 flex flex-wrap gap-2">
                            {branches.map((b) => {
                                const on = form.location_ids.includes(b.id);
                                return (
                                    <li key={b.id}>
                                        <button
                                            type="button"
                                            aria-pressed={on}
                                            onClick={() => toggle("location_ids", b.id)}
                                            className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] ${
                                                on ? "border-[#040D35] bg-[#040D35] text-white" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                                            }`}
                                        >
                                            {on && <Check size={14} />} {b.label}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </fieldset>
                )}
            </form>
        </Dialog>
    );
}
