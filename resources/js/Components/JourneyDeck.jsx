import { useEffect, useRef } from "react";
import cardBack from "../../imgs/ravuCardBack.jpg";
import { keyFor } from "../content";

/**
 * How to join: the steps are playing cards. They start face down as a RAVU
 * deck lying on the table; when the section comes into view they deal
 * themselves out, turning face up, and when it leaves they gather back into
 * the deck. Only transforms and opacity change. Reduced motion: laid out.
 */
const CARD_SUITS = [
    ["\u2660", "text-[#111827]"],
    ["\u2665", "text-[#c0262d]"],
    ["\u2663", "text-[#111827]"],
    ["\u2666", "text-[#c0262d]"],
];
const CARD_TILT = [[-2.4, 4], [1.6, -3], [-1.1, 6], [2.1, -2], [-1.7, 3], [1.2, -4]];
const DECK_EXTRA = 22;
const DECK_TURN = -78;
const DECK_STEP = 1.8;
// Tiny fixed offsets so the edges look hand-stacked, not machine-perfect.
const DECK_JITTER = [0.4, -0.6, 0.2, 0.7, -0.3, 0.5, -0.7, 0.1, 0.6, -0.4, 0.3, -0.5, 0.7, -0.2, 0.4, -0.6, 0.2, 0.5, -0.3, 0.6, -0.1, 0.3, -0.5, 0.4, -0.2, 0.6, -0.4, 0.2];

export default function JourneyDeck({ steps }) {
    const tableRef = useRef(null);
    const slotRefs = useRef([]);
    const cardRefs = useRef([]);
    const extraRefs = useRef([]);
    const shadowRefs = useRef([]);
    const groundRef = useRef(null);
    const count = steps.length;

    useEffect(() => {
        const table = tableRef.current;
        if (!table) return;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const clamp = (v) => Math.max(0, Math.min(1, v));
        const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
        const lerp = (a, b, t) => a + (b - a) * t;
        let geo = [];
        let deck = { x: 0, y: 0 };
        let cur = 0;
        let target = 0;
        let frame = 0;
        let last = 0;

        const measure = () => {
            const box = table.getBoundingClientRect();
            geo = slotRefs.current.map((el) => {
                const r = el.getBoundingClientRect();
                return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
            });
            if (!geo.length) return;
            [...cardRefs.current, ...extraRefs.current].forEach((el) => {
                if (!el) return;
                el.style.width = `${geo[0].w}px`;
                el.style.height = `${geo[0].h}px`;
            });
            deck = { x: (box.width - geo[0].w) / 2, y: (box.height - geo[0].h) / 2 };
            table.style.setProperty("--card-w", `${geo[0].w}px`);
            table.style.setProperty("--card-h", `${geo[0].h}px`);
        };

        // depth 0 is the top card; deeper cards sit lower, so their edges show at the front.
        const deckTransform = (depth) =>
            `translate(${deck.x + DECK_JITTER[depth % DECK_JITTER.length]}px, ${deck.y + depth * DECK_STEP}px) perspective(1200px) rotateX(58deg) rotateZ(${DECK_TURN + DECK_JITTER[(depth + 3) % DECK_JITTER.length] * 0.4}deg) rotateY(180deg)`;

        // A real deal: each card slides off the top of the deck, is thrown in an
        // arc to its place (turning face up on the way), skids a little and
        // settles. The next card leaves before the last one lands.
        // Slow and smooth: the whole deck rests in view first, then the cards
        // are dealt one by one, unhurried, so the stack is seen before it unfolds.
        const HOLD = 1200;
        const STAGGER = 480;
        const FLIGHT = 1250;
        const total = HOLD + (count - 1) * STAGGER + FLIGHT;
        const outCubic = (t) => 1 - Math.pow(1 - t, 3);
        const render = (elapsed) => {
            const lastOut = clamp((elapsed - HOLD - (count - 1) * STAGGER) / (FLIGHT * 0.3));
            if (groundRef.current) {
                groundRef.current.style.transform = `translate(${deck.x}px, ${deck.y + (count + DECK_EXTRA) * DECK_STEP + 6}px) perspective(1200px) rotateX(58deg) rotateZ(${DECK_TURN}deg) scale(1.08)`;
                groundRef.current.style.opacity = 1 - lastOut;
            }
            extraRefs.current.forEach((el, j) => {
                if (!el) return;
                el.style.transform = deckTransform(count + j);
                el.style.opacity = 1 - lastOut;
                el.style.zIndex = 50 - count - j;
            });
            cardRefs.current.forEach((el, i) => {
                const shadow = shadowRefs.current[i];
                if (!el || !geo[i]) return;
                const t = clamp((elapsed - HOLD - i * STAGGER) / FLIGHT);
                const k = count - 1 - i;
                const [tilt, nudge] = CARD_TILT[i % CARD_TILT.length];
                const slide = outCubic(clamp(t / 0.16));
                const u = clamp((t - 0.16) / 0.84);
                const go = outCubic(u);
                const startX = deck.x + DECK_JITTER[i % DECK_JITTER.length] + slide * 26;
                const startY = deck.y + i * DECK_STEP - slide * 4;
                const endX = geo[i].x;
                const endY = geo[i].y + nudge;
                const skidT = clamp((u - 0.8) / 0.2);
                const skid = Math.sin(Math.PI * skidT) * 3;
                const dist = Math.hypot(endX - startX, endY - startY) || 1;
                const lift = Math.sin(Math.PI * clamp(u / 0.86)) * 70;
                const x = lerp(startX, endX, go) + ((endX - startX) / dist) * skid;
                const y = lerp(startY, endY, go) + ((endY - startY) / dist) * skid - lift;
                const rx = lerp(58, 0, ease(clamp(u / 0.85)));
                const ry = lerp(180, 0, ease(clamp((u - 0.12) / 0.58)));
                const rz = lerp(DECK_TURN, tilt, go) + Math.sign(tilt) * skid * 0.5;
                const scale = 1 + (lift / 70) * 0.07;
                el.style.transform = `translate(${x}px, ${y}px) perspective(1200px) rotateX(${rx}deg) rotateZ(${rz}deg) rotateY(${ry}deg) scale(${scale})`;
                el.style.zIndex = t > 0 && t < 1 ? 100 : t >= 1 ? 1 : 60 - i;
                if (shadow) {
                    const air = lift / 70;
                    shadow.style.transform = `translate(${x + air * 10}px, ${y + lift + 8 + air * 18}px) rotate(${rz}deg) scale(${1 + air * 0.22})`;
                    shadow.style.opacity = t > 0 && t < 1 ? 0.15 + air * 0.35 : 0;
                }
            });
        };

        const tick = (ts) => {
            const dt = last ? Math.min(ts - last, 50) : 16;
            last = ts;
            cur = target > cur ? Math.min(target, cur + dt) : Math.max(target, cur - dt * (total / 1500));
            render(cur);
            if (cur !== target) frame = requestAnimationFrame(tick);
            else { frame = 0; last = 0; }
        };
        const go = (value) => {
            target = value * total;
            if (reduced) return;
            if (!frame) { last = 0; frame = requestAnimationFrame(tick); }
        };

        if (reduced) cur = target = total;
        measure();
        render(cur);
        table.dataset.ready = "true";
        const sizes = new ResizeObserver(() => { measure(); render(cur); });
        sizes.observe(table);
        const view = new IntersectionObserver(
            ([entry]) => {
                if (entry.intersectionRatio >= 0.6) go(1);
                else if (!entry.isIntersecting) go(0);
            },
            { threshold: [0, 0.6, 0.8] },
        );
        view.observe(table);
        return () => {
            cancelAnimationFrame(frame);
            sizes.disconnect();
            view.disconnect();
        };
    }, [count]);

    const back = <div className="ravu-card-face ravu-card-back" style={{ backgroundImage: `url(${cardBack})` }} />;

    return (
        <div ref={tableRef} className="ravu-card-table relative mx-auto mt-12 max-w-[780px] sm:mt-14">
            <ol className="grid grid-cols-2 gap-x-4 gap-y-[18px] sm:grid-cols-3 sm:gap-6 lg:gap-x-8 lg:gap-y-7">
                {steps.map((step, index) => (
                    <li key={keyFor(step, index)} ref={(el) => (slotRefs.current[index] = el)} className="ravu-card-slot aspect-[5/7]">
                        <span className="sr-only">{`${index + 1}. ${step.title}: ${step.text}`}</span>
                    </li>
                ))}
            </ol>
            <div ref={groundRef} className="ravu-card-ground" aria-hidden="true" />
            {steps.map((step, index) => (
                <div key={`shadow-${keyFor(step, index)}`} ref={(el) => (shadowRefs.current[index] = el)} className="ravu-card-shadow" aria-hidden="true" />
            ))}
            {Array.from({ length: DECK_EXTRA }, (_, j) => (
                <div key={`deck-${j}`} ref={(el) => (extraRefs.current[j] = el)} className="ravu-card ravu-card-pile" style={{ "--edge": `${92 - Math.round((j / DECK_EXTRA) * 14)}%` }} aria-hidden="true">
                    {back}
                </div>
            ))}
            {steps.map((step, index) => {
                const number = String(index + 1).padStart(2, "0");
                const [suit, colour] = CARD_SUITS[index % CARD_SUITS.length];
                const corner = (
                    <>
                        {number}
                        <i>{suit}</i>
                    </>
                );
                return (
                    <div key={keyFor(step, index)} ref={(el) => (cardRefs.current[index] = el)} className="ravu-card" aria-hidden="true">
                        <div className="ravu-card-face ravu-card-front">
                            <div className={`ravu-card-corner ${colour}`}>{corner}</div>
                            <div className="ravu-card-middle">
                                <div className={`ravu-card-pip ${colour}`}>{suit}</div>
                                <h3>{step.title}</h3>
                                <p>{step.text}</p>
                            </div>
                            <div className={`ravu-card-corner ravu-card-corner-end ${colour}`}>{corner}</div>
                        </div>
                        {back}
                    </div>
                );
            })}
        </div>
    );
}
