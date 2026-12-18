import { Info } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * A small (i) button that shows an explanation in a popover, so helper text stays out of the way.
 *
 * Rule for the portal and admin UI: labels, values and errors stay visible; explanations (hints,
 * rules, limits, "what this does") go in an InfoTip.
 *
 * Hover (mouse) or keyboard focus opens it, a tap or click toggles it, and Escape, a tap outside
 * or scrolling away closes it. The text is rendered in a portal so cards and dialogs with
 * overflow hidden never clip it.
 */
const focusVisible = (el) => {
    try {
        return el.matches(":focus-visible");
    } catch {
        return true;
    }
};

export default function InfoTip({ children, label = "More information", tone = "light", size = 14, className = "" }) {
    const [open, setOpen] = useState(false);
    const [pinned, setPinned] = useState(false);
    const [pos, setPos] = useState(null);
    const button = useRef(null);
    const panel = useRef(null);
    const id = useId();

    const close = useCallback(() => {
        setOpen(false);
        setPinned(false);
    }, []);

    const place = useCallback(() => {
        const btn = button.current;
        const tip = panel.current;
        if (!btn || !tip) return;
        const r = btn.getBoundingClientRect();
        const w = tip.offsetWidth;
        const h = tip.offsetHeight;
        const gap = 8;
        const margin = 8;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const below = r.bottom + gap + h <= vh - margin || r.top - gap - h < margin;
        const top = below ? r.bottom + gap : r.top - gap - h;
        const center = r.left + r.width / 2;
        const left = Math.min(Math.max(center - w / 2, margin), vw - w - margin);
        setPos({ top, left, arrow: Math.min(Math.max(center - left, 12), w - 12), below });
    }, []);

    useLayoutEffect(() => {
        if (open) place();
        else setPos(null);
    }, [open, place]);

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => {
            if (e.key === "Escape") {
                e.stopPropagation();
                close();
                button.current?.focus();
            }
        };
        const onDown = (e) => {
            if (button.current?.contains(e.target) || panel.current?.contains(e.target)) return;
            close();
        };
        const onMove = () => place();
        // Capture phase, so an open dialog's own Escape handler doesn't close the dialog first.
        document.addEventListener("keydown", onKey, true);
        document.addEventListener("pointerdown", onDown);
        window.addEventListener("resize", onMove);
        window.addEventListener("scroll", onMove, true);
        return () => {
            document.removeEventListener("keydown", onKey, true);
            document.removeEventListener("pointerdown", onDown);
            window.removeEventListener("resize", onMove);
            window.removeEventListener("scroll", onMove, true);
        };
    }, [open, close, place]);

    if (!children) return null;

    const iconTone =
        tone === "dark"
            ? "text-slate-400 hover:text-white focus-visible:outline-white/70"
            : "text-slate-400 hover:text-slate-700 focus-visible:outline-[#040D35]";

    return (
        <>
            <button
                ref={button}
                type="button"
                data-infotip=""
                aria-label={label}
                aria-expanded={open}
                aria-describedby={open ? id : undefined}
                onClick={(e) => {
                    // Inside a <label>, don't move focus to the field or toggle a checkbox.
                    e.preventDefault();
                    e.stopPropagation();
                    if (pinned) close();
                    else {
                        setPinned(true);
                        setOpen(true);
                    }
                }}
                onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
                onPointerLeave={(e) => e.pointerType === "mouse" && !pinned && setOpen(false)}
                onFocus={(e) => focusVisible(e.currentTarget) && setOpen(true)}
                onBlur={close}
                className={`relative inline-flex h-4 w-4 shrink-0 cursor-help items-center justify-center rounded-full align-[-2px] transition before:absolute before:-inset-2.5 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-1 ${iconTone} ${className}`}
            >
                <Info size={size} strokeWidth={2.25} aria-hidden="true" />
            </button>
            {open &&
                createPortal(
                    <div
                        ref={panel}
                        id={id}
                        role="tooltip"
                        style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, visibility: pos ? "visible" : "hidden" }}
                        className="fixed z-[90] w-max max-w-[min(18rem,calc(100vw-16px))] rounded-xl bg-slate-900 px-3 py-2 text-left text-[12.5px] font-normal normal-case leading-relaxed tracking-normal text-white shadow-[0_8px_24px_rgba(15,23,42,0.24)]"
                    >
                        {children}
                        {pos && (
                            <span
                                aria-hidden="true"
                                style={{ left: pos.arrow - 5 }}
                                className={`absolute h-2.5 w-2.5 rotate-45 bg-slate-900 ${pos.below ? "-top-1" : "-bottom-1"}`}
                            />
                        )}
                    </div>,
                    document.body,
                )}
        </>
    );
}
