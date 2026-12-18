import { Check, ChevronDown, Plus, Search } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/*
 * The one dropdown used across the website's forms (partner portal and Super Admin), styled like the
 * Business category picker: a field-style button with a chevron, and a white list card with the
 * chosen row ticked. Long lists get a search box. The list is drawn above the page (a portal) so a
 * dialog's scrolling body never clips it, and it opens upwards when there is no room below.
 *
 * options: [{ value, label, disabled? }] or [[value, label]]. onChange receives the value.
 * creatable: the list always has its search box, and typing a name that isn't listed offers
 * "Add “name”" (as the Business category picker does); the value is then that typed text.
 */

const SIZES = {
    md: "min-h-[44px] rounded-xl px-3.5 py-2.5 text-base sm:text-sm",
    sm: "min-h-[36px] rounded-lg px-3 py-1.5 text-[13px]",
};

const SEARCH_FROM = 8;

export default function Select({
    id,
    value,
    onChange,
    options,
    placeholder = "Choose…",
    invalid = false,
    describedBy,
    disabled = false,
    size = "md",
    creatable = false,
    className = "",
    "aria-label": ariaLabel,
}) {
    const items = options.map((o) => (Array.isArray(o) ? { value: o[0], label: o[1] } : o));
    const selected = items.find((o) => String(o.value) === String(value ?? ""));
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(0);
    const [place, setPlace] = useState(null);
    const buttonRef = useRef(null);
    const listRef = useRef(null);
    const searchRef = useRef(null);
    const listId = useId();
    const searchable = creatable || items.length >= SEARCH_FROM;

    const q = query.trim().toLowerCase();
    const matches = q ? items.filter((o) => String(o.label).toLowerCase().includes(q)) : items;
    const canAdd = creatable && q.length > 0 && !items.some((o) => String(o.label).toLowerCase() === q);
    const rows = canAdd ? [...matches, { value: query.trim(), label: query.trim(), isAdd: true }] : matches;
    // A typed value that isn't on the list still shows in the field.
    const shownLabel = selected ? selected.label : creatable && value ? String(value) : null;

    const measure = () => {
        const rect = buttonRef.current?.getBoundingClientRect();
        if (!rect) return;
        const below = window.innerHeight - rect.bottom;
        const up = below < 280 && rect.top > below;
        setPlace({ left: rect.left, width: Math.max(rect.width, 180), top: up ? undefined : rect.bottom + 6, bottom: up ? window.innerHeight - rect.top + 6 : undefined, max: Math.max(160, Math.min(320, (up ? rect.top : below) - 16)) });
    };

    useLayoutEffect(() => {
        if (open) measure();
    }, [open]);

    useEffect(() => {
        if (!open) {
            setQuery("");
            setPlace(null);
            return undefined;
        }
        const onDoc = (e) => {
            if (!buttonRef.current?.contains(e.target) && !listRef.current?.closest("[data-select-pop]")?.contains(e.target)) setOpen(false);
        };
        const onMove = () => measure();
        document.addEventListener("mousedown", onDoc);
        window.addEventListener("resize", onMove);
        window.addEventListener("scroll", onMove, true);
        return () => {
            document.removeEventListener("mousedown", onDoc);
            window.removeEventListener("resize", onMove);
            window.removeEventListener("scroll", onMove, true);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    // Once the list is on screen: start on the chosen row and move focus into the list.
    const shown = open && place !== null;
    useEffect(() => {
        if (!shown) return;
        setActive(Math.max(0, rows.findIndex((o) => o === selected)));
        (searchable ? searchRef.current : listRef.current)?.focus();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shown]);

    useEffect(() => {
        if (open) listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
    }, [active, open]);

    const close = (focusButton = true) => {
        setOpen(false);
        if (focusButton) buttonRef.current?.focus();
    };

    const choose = (row) => {
        if (!row || row.disabled) return;
        onChange(row.value);
        close();
    };

    const step = (from, dir) => {
        for (let i = from + dir; i >= 0 && i < rows.length; i += dir) if (!rows[i].disabled) return i;
        return from;
    };

    const onListKey = (e) => {
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => step(i, 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => step(i, -1));
        } else if (e.key === "Home") {
            e.preventDefault();
            setActive(step(-1, 1));
        } else if (e.key === "End") {
            e.preventDefault();
            setActive(step(rows.length, -1));
        } else if (e.key === "Enter" || (e.key === " " && !searchable)) {
            e.preventDefault();
            choose(rows[active]);
        } else if (e.key === "Escape" || e.key === "Tab") {
            // Close only the list (not a dialog around it), and keep focus on the field.
            e.preventDefault();
            e.stopPropagation();
            close();
        }
    };

    const onButtonKey = (e) => {
        if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
            e.preventDefault();
            setOpen(true);
        }
    };

    return (
        <div className={`relative ${className}`}>
            <button
                ref={buttonRef}
                type="button"
                id={id}
                disabled={disabled}
                onClick={() => setOpen((o) => !o)}
                onKeyDown={onButtonKey}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={open ? listId : undefined}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
                aria-label={ariaLabel}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 border border-slate-200 bg-slate-50/70 text-left font-medium text-slate-900 transition focus:border-[#040D35] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#040D35]/10 disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-rose-300 ${SIZES[size] || SIZES.md}`}
            >
                <span className={shownLabel ? "truncate" : "truncate font-normal text-slate-400"}>{shownLabel ?? placeholder}</span>
                <ChevronDown size={16} className={`shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>

            {open &&
                place &&
                createPortal(
                    <div
                        data-select-pop
                        className="fixed z-[200] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_12px_32px_rgba(16,24,40,0.12)]"
                        style={{ left: place.left, width: place.width, top: place.top, bottom: place.bottom }}
                    >
                        {searchable && (
                            <div className="flex items-center gap-2 border-b border-slate-100 px-3">
                                <Search size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
                                <input
                                    ref={searchRef}
                                    type="text"
                                    value={query}
                                    onChange={(e) => {
                                        setQuery(e.target.value);
                                        setActive(0);
                                    }}
                                    onKeyDown={onListKey}
                                    placeholder={creatable ? "Search or type your own…" : "Search…"}
                                    aria-label="Search the list"
                                    aria-controls={listId}
                                    aria-activedescendant={rows[active] ? `${listId}-${active}` : undefined}
                                    className="min-h-[42px] w-full bg-transparent text-sm font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
                                />
                            </div>
                        )}
                        <ul
                            ref={listRef}
                            id={listId}
                            role="listbox"
                            tabIndex={searchable ? -1 : 0}
                            aria-labelledby={id}
                            aria-activedescendant={!searchable && rows[active] ? `${listId}-${active}` : undefined}
                            onKeyDown={searchable ? undefined : onListKey}
                            className="overflow-auto p-1.5 focus:outline-none"
                            style={{ maxHeight: place.max }}
                        >
                            {rows.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-400">{creatable ? "Type to add your own." : "Nothing matches."}</li>}
                            {rows.map((row, index) => {
                                const isSelected = row === selected;
                                return (
                                    <li
                                        key={row.isAdd ? "__add__" : String(row.value)}
                                        id={`${listId}-${index}`}
                                        data-index={index}
                                        role="option"
                                        aria-selected={isSelected}
                                        aria-disabled={row.disabled || undefined}
                                        onMouseEnter={() => !row.disabled && setActive(index)}
                                        onMouseDown={(e) => e.preventDefault()}
                                        onClick={() => choose(row)}
                                        className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                                            row.disabled ? "cursor-not-allowed text-slate-300" : index === active ? "cursor-pointer bg-[#040D35]/[0.07] text-[#040D35]" : "cursor-pointer text-slate-700"
                                        }`}
                                    >
                                        <span className="truncate">
                                            {row.isAdd ? (
                                                <>
                                                    Add <span className="font-semibold">“{row.label}”</span>
                                                </>
                                            ) : (
                                                row.label
                                            )}
                                        </span>
                                        {row.isAdd ? (
                                            <Plus size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
                                        ) : (
                                            isSelected && <Check size={15} className="shrink-0 text-[#040D35]" aria-hidden="true" />
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </div>,
                    document.body,
                )}
        </div>
    );
}
