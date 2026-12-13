import { router, useForm } from "@inertiajs/react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Info, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";

/* ==========================================================================
   Business categories — the list partners choose from when they register a
   business. Partners can still type their own; those show at the bottom so
   an admin can add them to the list. Every change is in the activity log.
   ========================================================================== */

const btn = {
    primary:
        "inline-flex items-center justify-center gap-2 rounded-lg bg-[#111D38] px-3.5 py-2 text-[13px] font-semibold text-white shadow-[0_1px_2px_rgba(17,29,56,0.25)] transition hover:bg-[#1c2d57] disabled:cursor-not-allowed disabled:opacity-45",
    secondary:
        "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition hover:bg-slate-50 disabled:opacity-45",
    icon: "inline-flex size-8 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:pointer-events-none disabled:opacity-30",
};

const input =
    "block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-[0_1px_2px_rgba(16,24,40,0.04)] placeholder:text-slate-400 focus:border-[#111D38] focus:outline-none focus:ring-4 focus:ring-[#111D38]/10";

const plural = (n) => (n === 1 ? "1 business" : `${n} businesses`);

const send = (method, url, data = {}) =>
    router[method](url, data, {
        preserveScroll: true,
        onError: (errors) => toast.error(Object.values(errors)[0] || "That didn't work. Try again."),
    });

function TypeForm({ type, onDone, submitLabel }) {
    const form = useForm({ name: type?.name || "", name_sw: type?.name_sw || "" });
    const submit = (e) => {
        e.preventDefault();
        const options = {
            preserveScroll: true,
                onSuccess: () => {
                if (!type) form.reset();
                onDone?.();
            },
        };
        if (type) form.put(`/super-admin/business-types/${type.id}`, options);
        else form.post("/super-admin/business-types", options);
    };
    const id = type?.id || "new";

    return (
        <form onSubmit={submit} className="flex flex-col gap-2.5 sm:flex-row sm:items-start">
            <div className="flex-1">
                <label htmlFor={`bt-name-${id}`} className="sr-only">Business category</label>
                <input
                    id={`bt-name-${id}`}
                    className={input}
                    placeholder="Business category, e.g. Car wash"
                    value={form.data.name}
                    maxLength={60}
                    onChange={(e) => form.setData("name", e.target.value)}
                    aria-invalid={Boolean(form.errors.name)}
                    autoFocus={Boolean(type)}
                />
                {form.errors.name && <p className="mt-1 text-[12px] text-rose-700">{form.errors.name}</p>}
            </div>
            <div className="flex-1">
                <label htmlFor={`bt-sw-${id}`} className="sr-only">Swahili name (optional)</label>
                <input
                    id={`bt-sw-${id}`}
                    className={input}
                    placeholder="Swahili name (optional)"
                    value={form.data.name_sw}
                    maxLength={60}
                    onChange={(e) => form.setData("name_sw", e.target.value)}
                />
                {form.errors.name_sw && <p className="mt-1 text-[12px] text-rose-700">{form.errors.name_sw}</p>}
            </div>
            <div className="flex gap-2">
                <button type="submit" className={btn.primary} disabled={form.processing || !form.data.name.trim()}>
                    {type ? "Save" : (<><Plus size={14} aria-hidden="true" /> {submitLabel || "Add category"}</>)}
                </button>
                {type && (
                    <button type="button" onClick={onDone} className={`${btn.icon} size-9`} aria-label="Cancel editing">
                        <X size={16} />
                    </button>
                )}
            </div>
        </form>
    );
}

export default function BusinessTypes({ data }) {
    const [editing, setEditing] = useState(null);

    if (!data) {
        return (
            <div className="animate-pulse space-y-4" aria-busy="true">
                <div className="h-10 w-80 rounded-lg bg-slate-200/70" />
                <div className="h-64 rounded-2xl bg-white" />
            </div>
        );
    }

    const types = data.types || [];
    const typed = data.typed || [];
    const shown = types.filter((t) => !t.hidden).length;

    const remove = (type) => {
        if (window.confirm(`Delete “${type.name}”? Partners stop seeing it. You can add it again later.`)) {
            send("delete", `/super-admin/business-types/${type.id}`);
        }
    };

    return (
        <div className="space-y-4">
            <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#111D38]">Partners</p>
                <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-950">Business categories</h2>
                <p className="mt-0.5 max-w-2xl text-[13px] text-slate-500">
                    The list partners choose from when they register a business. If theirs isn't listed they can type it, and it shows below so you can add it.
                </p>
            </div>

            <section className="rounded-xl border border-slate-200 bg-white p-4" aria-labelledby="bt-add">
                <h3 id="bt-add" className="mb-2.5 text-[13px] font-semibold text-slate-900">Add a business category</h3>
                <TypeForm />
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white" aria-labelledby="bt-list">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                    <h3 id="bt-list" className="text-[13px] font-semibold text-slate-900">On the list</h3>
                    <p className="text-[12px] text-slate-500">
                        {shown} shown to partners{types.length > shown ? `, ${types.length - shown} hidden` : ""} · in the order partners see them
                    </p>
                </div>
                {!data.saved && (
                    <p className="flex items-start gap-2 border-b border-slate-100 px-4 py-2.5 text-[12px] text-slate-600">
                        <Info size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-[#111D38]" />
                        This is the starting list. It's saved the first time you change it.
                    </p>
                )}
                {types.length === 0 ? (
                    <p className="px-4 py-6 text-center text-[13px] text-slate-500">No business categories yet. Add the first one above.</p>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {types.map((type, index) => (
                            <li key={type.id} className="px-4 py-2.5">
                                {editing === type.id ? (
                                    <TypeForm type={type} onDone={() => setEditing(null)} />
                                ) : (
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                                        <div className="flex shrink-0">
                                            <button type="button" className={btn.icon} disabled={index === 0} onClick={() => send("post", `/super-admin/business-types/${type.id}/move`, { direction: "up" })} aria-label={`Move ${type.name} up`}>
                                                <ArrowUp size={15} />
                                            </button>
                                            <button type="button" className={btn.icon} disabled={index === types.length - 1} onClick={() => send("post", `/super-admin/business-types/${type.id}/move`, { direction: "down" })} aria-label={`Move ${type.name} down`}>
                                                <ArrowDown size={15} />
                                            </button>
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className={`flex flex-wrap items-center gap-2 text-[14px] font-medium ${type.hidden ? "text-slate-500" : "text-slate-900"}`}>
                                                {type.name}
                                                {type.hidden && (
                                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-500/15">Hidden</span>
                                                )}
                                            </p>
                                            <p className="text-[12px] text-slate-500">
                                                {type.name_sw ? `${type.name_sw} · ` : ""}
                                                {type.businesses ? plural(type.businesses) : "Not used yet"}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <button type="button" className={btn.icon} onClick={() => setEditing(type.id)} aria-label={`Edit ${type.name}`} title="Edit">
                                                <Pencil size={15} />
                                            </button>
                                            <button
                                                type="button"
                                                className={btn.icon}
                                                onClick={() => send("post", `/super-admin/business-types/${type.id}/${type.hidden ? "show" : "hide"}`)}
                                                aria-label={type.hidden ? `Show ${type.name} to partners` : `Hide ${type.name} from partners`}
                                                title={type.hidden ? "Show to partners" : "Hide from partners"}
                                            >
                                                {type.hidden ? <Eye size={15} /> : <EyeOff size={15} />}
                                            </button>
                                            <button
                                                type="button"
                                                className={`${btn.icon} hover:bg-rose-50 hover:text-rose-700`}
                                                disabled={type.businesses > 0}
                                                onClick={() => remove(type)}
                                                aria-label={`Delete ${type.name}`}
                                                title={type.businesses > 0 ? "In use: hide it instead" : "Delete"}
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white" aria-labelledby="bt-typed">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                    <h3 id="bt-typed" className="text-[13px] font-semibold text-slate-900">Typed by partners</h3>
                    <p className="text-[12px] text-slate-500">Business categories partners entered that aren't on the list. Other partners don't see these until you add them.</p>
                </div>
                {typed.length === 0 ? (
                    <p className="px-4 py-5 text-center text-[13px] text-slate-500">Every registered business uses a category from the list.</p>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {typed.map((item) => (
                            <li key={item.name} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                                <div>
                                    <p className="text-[14px] font-medium text-slate-900">{item.name}</p>
                                    <p className="text-[12px] text-slate-500">{plural(item.businesses)}</p>
                                </div>
                                <button type="button" className={btn.secondary} onClick={() => send("post", "/super-admin/business-types", { name: item.name })}>
                                    <Plus size={13} aria-hidden="true" /> Add to list
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}
