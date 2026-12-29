import { useReducedMotion } from "framer-motion";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * Cards on a rubber chain: the active card sits sharp in the middle, the others wait at
 * the sides, smaller and blurred, joined to it by stretchy blue bands. Picking another
 * card springs the chain across. The active card can be dragged sideways: let go early
 * and it snaps back, pull far enough and the next card takes its place.
 *
 * Positions are worked out each animation frame and written straight to the DOM, so
 * React only re-renders when the active card changes.
 */

const ChainContext = createContext({ go: () => {} });
export const useChain = () => useContext(ChainContext);

const HOOK_Y = 96; // where the bands hook on, from the top of each card
const SIDE_SCALE = 0.82;

function geometry(frame, count) {
    const W = frame.clientWidth;
    const phone = W < 640;
    const cw = phone ? Math.min(W - 64, 440) : 440;
    // On phones the side cards peek in at the edges; wider screens show more of them.
    const gap = phone ? W / 2 - 26 + (cw * SIDE_SCALE) / 2 : Math.max(cw * 0.91 + 64, Math.min(W * 0.36, 500));
    return { W, cw, gap, top: phone ? 84 : 104, count };
}

export default function AuthChain({ active, onPick, tabs, tabsLabel, cards, showLabel }) {
    const frame = useRef(null);
    const cardEls = useRef([]);
    const bandEls = useRef([]);
    const reduce = useReducedMotion();
    const reduceRef = useRef(reduce);
    reduceRef.current = reduce;
    const activeRef = useRef(active);
    activeRef.current = active;
    const [height, setHeight] = useState(720);
    const sim = useRef({ cards: cards.map(() => ({ init: false })), dragX: 0, dragging: false, raf: 0, last: 0 });
    const drag = useRef(null);
    const swallowClick = useRef(false);

    const tick = (time) => {
        const S = sim.current;
        const el = frame.current;
        if (!el) return;
        const dt = S.last ? Math.min((time - S.last) / 1000, 0.032) : 1 / 60;
        S.last = time;
        const g = geometry(el, cards.length);
        let moving = false;

        cardEls.current.forEach((card, i) => {
            if (!card) return;
            const s = S.cards[i];
            const d = i - activeRef.current;
            const tx = g.W / 2 - g.cw / 2 + d * g.gap + (d === 0 ? S.dragX : S.dragX * 0.55);
            const ts = d === 0 ? 1 : SIDE_SCALE;
            const to = d === 0 ? 1 : 0.55;
            const tb = d === 0 ? 0 : 3;

            card.style.width = `${g.cw}px`;
            if (reduceRef.current || !s.init) {
                Object.assign(s, { x: tx, v: 0, s: ts, sv: 0, o: to, b: tb, init: true });
            } else {
                const k = S.dragging ? 600 : 190;
                const damp = S.dragging ? 40 : 14;
                s.v += (k * (tx - s.x) - damp * s.v) * dt;
                s.x += s.v * dt;
                s.sv += (220 * (ts - s.s) - 16 * s.sv) * dt;
                s.s += s.sv * dt;
                s.o += (to - s.o) * Math.min(1, dt * 10);
                s.b += (tb - s.b) * Math.min(1, dt * 10);
                if (Math.abs(tx - s.x) > 0.3 || Math.abs(s.v) > 3 || Math.abs(ts - s.s) > 0.002 || Math.abs(s.sv) > 0.02 || Math.abs(to - s.o) > 0.01 || Math.abs(tb - s.b) > 0.05) {
                    moving = true;
                }
            }
            s.y = g.top + (d === 0 ? 0 : 28);
            s.h = card.offsetHeight;
            const tilt = reduceRef.current ? 0 : Math.max(-6, Math.min(6, s.v * 0.004));
            card.style.transform = `translate3d(${s.x}px, ${s.y}px, 0) scale(${s.s}) rotate(${tilt}deg)`;
            card.style.opacity = s.o;
            card.style.filter = s.b > 0.1 ? `blur(${s.b}px)` : "none";
            card.style.zIndex = d === 0 ? 3 : 2;
        });

        // The bands: a curve from one card's right hook to the next card's left hook.
        // Close together they sag and thicken; stretched they pull thin and straight.
        const hook = (s, side) => [s.x + g.cw / 2 + side * (g.cw / 2) * s.s, s.y + s.h / 2 + (HOOK_Y - s.h / 2) * s.s];
        bandEls.current.forEach((band, i) => {
            const a = S.cards[i];
            const b = S.cards[i + 1];
            if (!band || !a?.init || !b?.init) return;
            const [x1, y1] = hook(a, 1);
            const [x2, y2] = hook(b, -1);
            const len = Math.hypot(x2 - x1, y2 - y1);
            const sag = Math.max(0, 70 - Math.max(0, len - 90) * 0.25);
            const width = Math.max(3, 12 - len / 45);
            const d = `M${x1} ${y1} Q ${(x1 + x2) / 2} ${(y1 + y2) / 2 + sag} ${x2} ${y2}`;
            band.main.setAttribute("d", d);
            band.main.setAttribute("stroke-width", width);
            band.dash.setAttribute("d", d);
            band.dash.setAttribute("stroke-width", Math.max(1, width / 4));
        });

        if (moving || S.dragging) S.raf = requestAnimationFrame(tick);
        else S.raf = 0;
    };

    const kick = () => {
        const S = sim.current;
        if (!S.raf) {
            S.last = 0;
            S.raf = requestAnimationFrame(tick);
        }
    };

    useLayoutEffect(() => {
        tick(performance.now());
        kick();
    }, [active, reduce]);

    // Re-run on resize, and size the frame to the active card.
    useEffect(() => {
        const measure = () => {
            const card = cardEls.current[activeRef.current];
            const el = frame.current;
            if (card && el) setHeight(card.offsetHeight + geometry(el, cards.length).top + 56);
            kick();
        };
        measure();
        const observer = new ResizeObserver(measure);
        cardEls.current.forEach((card) => card && observer.observe(card));
        if (frame.current) observer.observe(frame.current);
        return () => {
            observer.disconnect();
            cancelAnimationFrame(sim.current.raf);
            sim.current.raf = 0;
        };
    }, [active]);

    const go = (i) => {
        if (i < 0 || i >= cards.length || i === activeRef.current) return;
        onPick(i);
    };

    /* Dragging the active card. Never starts on a field, button or link. */
    const onPointerDown = (e) => {
        const card = e.target.closest("[data-chain-card]");
        if (!card || Number(card.dataset.index) !== activeRef.current) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (e.target.closest("input,textarea,select,button,a,label,[role=button],[role=dialog]")) return;
        drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, horizontal: false };
    };
    const onPointerMove = (e) => {
        const g = drag.current;
        if (!g || g.id !== e.pointerId) return;
        const dx = e.clientX - g.x;
        const dy = e.clientY - g.y;
        if (!g.horizontal) {
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
                drag.current = null; // a scroll, not a drag
                return;
            }
            if (Math.abs(dx) < 8) return;
            g.horizontal = true;
            sim.current.dragging = true;
            frame.current?.setPointerCapture?.(e.pointerId);
        }
        sim.current.dragX = (dx * 0.7) / (1 + Math.abs(dx) / 600);
        kick();
    };
    const onPointerUp = (e) => {
        const g = drag.current;
        drag.current = null;
        if (!g?.horizontal) return;
        const dx = e.clientX - g.x;
        const S = sim.current;
        S.dragging = false;
        S.dragX = 0;
        swallowClick.current = true;
        setTimeout(() => (swallowClick.current = false), 0);
        const pull = Math.min(160, (frame.current?.clientWidth || 600) * 0.28);
        if (dx < -pull) go(activeRef.current + 1);
        else if (dx > pull) go(activeRef.current - 1);
        kick();
    };

    const onTabKey = (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const next = Math.max(0, Math.min(cards.length - 1, active + (e.key === "ArrowRight" ? 1 : -1)));
        go(next);
        requestAnimationFrame(() => e.currentTarget?.parentElement?.children?.[next]?.focus());
    };

    return (
        <ChainContext.Provider value={{ go }}>
            <section
                ref={frame}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onClickCapture={(e) => {
                    if (swallowClick.current) {
                        e.preventDefault();
                        e.stopPropagation();
                    }
                }}
                style={{ height }}
                className="ravu-auth relative overflow-hidden bg-[radial-gradient(circle_at_50%_35%,#f8fbff,#e6edf8)] [color-scheme:light]"
            >
                <div
                    role="tablist"
                    aria-label={tabsLabel}
                    className="absolute top-5 left-1/2 z-10 flex -translate-x-1/2 rounded-full border border-slate-200 bg-white p-1 shadow-[0_8px_20px_-14px_rgba(11,16,41,0.45)] sm:top-7"
                >
                    {tabs.map((label, i) => (
                        <button
                            key={label}
                            type="button"
                            role="tab"
                            aria-selected={i === active}
                            tabIndex={i === active ? 0 : -1}
                            onClick={() => go(i)}
                            onKeyDown={onTabKey}
                            className={`cursor-pointer rounded-full px-3 py-2 text-[13px] font-semibold whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] sm:px-4 sm:text-sm ${
                                i === active ? "bg-[#0B1029] text-white" : "text-slate-500 hover:text-slate-900"
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] h-full w-full">
                    {cards.slice(1).map((_, i) => (
                        <g
                            key={i}
                            ref={(g) => {
                                bandEls.current[i] = g ? { main: g.children[0], dash: g.children[1] } : null;
                            }}
                        >
                            <path stroke="#2563EB" strokeOpacity="0.9" fill="none" strokeLinecap="round" />
                            <path stroke="#93C5FD" fill="none" strokeLinecap="round" strokeDasharray="2 10" />
                        </g>
                    ))}
                </svg>

                {cards.map((card, i) => {
                    const on = i === active;
                    return (
                        <div
                            key={i}
                            ref={(el) => (cardEls.current[i] = el)}
                            data-chain-card=""
                            data-index={i}
                            className={`absolute top-0 left-0 origin-center rounded-[24px] border border-[#E6EBF3] bg-white p-6 shadow-[0_30px_70px_-30px_rgba(11,16,41,0.4)] will-change-transform sm:p-8 ${
                                on ? "cursor-grab touch-pan-y active:cursor-grabbing" : "[mask-image:linear-gradient(to_bottom,black_55%,transparent_92%)]"
                            }`}
                        >
                            <span aria-hidden="true" className="absolute -left-[7px] h-3.5 w-3.5 rounded-full border-[3px] border-[#2563EB] bg-white" style={{ top: HOOK_Y - 7 }} />
                            <span aria-hidden="true" className="absolute -right-[7px] h-3.5 w-3.5 rounded-full border-[3px] border-[#2563EB] bg-white" style={{ top: HOOK_Y - 7 }} />
                            <div inert={!on} aria-hidden={!on || undefined}>
                                {card}
                            </div>
                            {!on && (
                                <button
                                    type="button"
                                    tabIndex={-1}
                                    aria-hidden="true"
                                    onClick={() => go(i)}
                                    className="absolute inset-0 cursor-pointer rounded-[24px]"
                                    title={showLabel?.(tabs[i])}
                                />
                            )}
                        </div>
                    );
                })}
            </section>
        </ChainContext.Provider>
    );
}
