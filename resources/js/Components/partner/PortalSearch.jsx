import { CornerDownLeft, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

const MAX_RESULTS = 8;

/**
 * The partner portal's search, in the top bar: finds a portal section, one of the partner's
 * products and services, or one of their discounts, and opens it. "/" or Ctrl/⌘+K focuses it.
 *
 * items: [{ key, label, detail?, group, icon, onSelect }]
 */
export default function PortalSearch({ items, placeholder = "Search the portal" }) {
    const [query, setQuery] = useState("");
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const inputRef = useRef(null);
    const rootRef = useRef(null);
    const listId = useId();

    const q = query.trim().toLowerCase();
    const results = useMemo(() => {
        if (!q) return items.filter((item) => item.group === "Go to").slice(0, MAX_RESULTS);
        return items.filter((item) => [item.label, item.detail].some((v) => String(v || "").toLowerCase().includes(q))).slice(0, MAX_RESULTS);
    }, [items, q]);

    useEffect(() => setActive(0), [q]);

    useEffect(() => {
        const onKey = (e) => {
            const typing = /^(input|textarea|select)$/i.test(e.target?.tagName || "") || e.target?.isContentEditable;
            if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
                e.preventDefault();
                inputRef.current?.focus();
                setOpen(true);
            }
        };
        const onClick = (e) => !rootRef.current?.contains(e.target) && setOpen(false);
        window.addEventListener("keydown", onKey);
        document.addEventListener("mousedown", onClick);
        return () => {
            window.removeEventListener("keydown", onKey);
            document.removeEventListener("mousedown", onClick);
        };
    }, []);

    const choose = (item) => {
        if (!item) return;
        item.onSelect();
        setQuery("");
        setOpen(false);
        inputRef.current?.blur();
    };

    const onKeyDown = (e) => {
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((i) => Math.min(i + 1, results.length - 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
        } else if (e.key === "Enter") {
            e.preventDefault();
            choose(results[active]);
        } else if (e.key === "Escape") {
            // Not the browser's own "clear the search box", which would reopen the list.
            e.preventDefault();
            setOpen(false);
            inputRef.current?.blur();
        }
    };

    // Group headings in result order.
    let lastGroup = null;

    return (
        <div ref={rootRef} className="relative w-full max-w-md">
            <label className="relative block">
                <span className="sr-only">{placeholder}</span>
                <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                    ref={inputRef}
                    type="search"
                    role="combobox"
                    aria-expanded={open}
                    aria-controls={listId}
                    aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
                    aria-autocomplete="list"
                    autoComplete="off"
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setOpen(true);
                    }}
                    onFocus={() => setOpen(true)}
                    onKeyDown={onKeyDown}
                    placeholder={placeholder}
                    className="h-10 w-full rounded-xl border border-slate-200/80 bg-slate-50/80 pl-10 pr-12 text-sm font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 transition focus:border-[#040D35] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#040D35]/10"
                />
                <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[10.5px] font-semibold text-slate-400 sm:block">
                    /
                </kbd>
            </label>

            {open && (
                <div className="absolute left-0 top-[calc(100%+6px)] z-40 w-[calc(100vw-2rem)] overflow-hidden sm:w-full rounded-xl border border-slate-200 bg-white shadow-[0_16px_40px_-12px_rgba(16,24,40,0.25)]">
                    <ul id={listId} role="listbox" aria-label="Search results" className="max-h-80 overflow-auto p-1.5">
                        {results.length === 0 ? (
                            <li className="px-3 py-6 text-center text-sm text-slate-500">Nothing matches “{query.trim()}”.</li>
                        ) : (
                            results.map((item, i) => {
                                const heading = item.group !== lastGroup ? item.group : null;
                                lastGroup = item.group;
                                const Icon = item.icon;
                                return (
                                    <li key={item.key} role="presentation">
                                        {heading && <p className="px-2.5 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">{heading}</p>}
                                        <button
                                            id={`${listId}-${i}`}
                                            type="button"
                                            role="option"
                                            aria-selected={i === active}
                                            tabIndex={-1}
                                            onMouseEnter={() => setActive(i)}
                                            onClick={() => choose(item)}
                                            className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-left transition ${i === active ? "bg-slate-100" : ""}`}
                                        >
                                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                                                {Icon && <Icon size={15} />}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-semibold text-slate-900">{item.label}</span>
                                                {item.detail && <span className="block truncate text-xs text-slate-500">{item.detail}</span>}
                                            </span>
                                            {i === active && <CornerDownLeft size={14} className="shrink-0 text-slate-400" aria-hidden="true" />}
                                        </button>
                                    </li>
                                );
                            })
                        )}
                    </ul>
                </div>
            )}
        </div>
    );
}
