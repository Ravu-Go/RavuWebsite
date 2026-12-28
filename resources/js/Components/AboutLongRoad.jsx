import { useEffect, useRef } from "react";

const MARK = 60; // the logo's size once it is on the road, in px
const RING = 4; // its white ring on the road
const BUMP = 18; // at most, how far the road bumps from side to side
const BUMP_EVERY = 260; // px of page between bumps
const ACROSS = 0.15; // scroll per px the road runs sideways
const CATCH_UP = 0.5; // after the sweep, how fast it makes up the lag
const HOLD = 0.9; // screens of scroll the globe section is held on screen
const HOLD_TOP = 72; // px from the top of the screen where the hold starts

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, k) => a + (b - a) * k;

/**
 * About page, wide screens (1400px and up, where the space left of the
 * content is wide enough for the logo): one long road down the left
 * side of the page. The RAVU logo on the hero card leaves the card as you
 * scroll, shrinking as it nears the card's bottom-left corner, where the
 * word RAVU is left behind on the card. It then rides the road down the
 * page, the road filling in blue behind it, into the road of the "Where
 * we're going" section (`joinRef`). Scrolling back brings it home and the
 * word fades away. It stays at the same height on screen as the hero logo
 * while it travels. Hidden with reduced motion and on smaller screens,
 * where the hero card keeps its logo.
 *
 * pageRef: the positioned wrapper the road is drawn in.
 * logoRef: the hero logo (its circle); its parent is the card.
 * wordRef: the RAVU word on the card.
 * joinRef: the "Where we're going" road (the SVG). This road joins it 2% in
 *          and 30% down, then follows it to the globe as one road, while
 *          that SVG is hidden and its stops light as the logo passes.
 * clockRef: shared with the globe: `on` while this road is in charge, and
 *          `arrivedAt` (a performance.now() time) once the logo reaches the
 *          globe, which then plays its landing and pins; null before.
 */
export default function AboutLongRoad({ pageRef, logoRef, wordRef, joinRef, clockRef, logo }) {
    const svgRef = useRef(null);
    const trackRef = useRef(null);
    const dashRef = useRef(null);
    const fillRef = useRef(null);
    const moverRef = useRef(null);

    useEffect(() => {
        const page = pageRef.current;
        const heroLogo = logoRef.current;
        const word = wordRef.current;
        const join = joinRef.current;
        const svg = svgRef.current;
        const mover = moverRef.current;
        if (!page || !heroLogo || !word || !join || !svg || !mover) return undefined;
        const wide = window.matchMedia("(min-width: 1400px)");
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
        let geometry = null;
        let frame = 0;

        const section = join.closest(".ravu-road--globe");
        // the "Where we're going" section, held on screen while the logo
        // rides its road into the globe; the spacer after it makes the room
        const held = join.closest("section");
        const spacer = held?.nextElementSibling?.dataset.longRoadHold !== undefined ? held.nextElementSibling : null;
        const layers = [svg, held].filter(Boolean);
        const stops = section ? [...section.querySelectorAll(".ravu-road-stop")] : [];
        const clock = clockRef.current;

        const rest = () => {
            heroLogo.style.opacity = "";
            word.style.opacity = "0";
            mover.style.opacity = "0";
            join.style.visibility = "";
            for (const layer of layers) layer.style.transform = "";
            if (spacer) spacer.style.height = "";
            if (section) delete section.dataset.scrollRoad;
            for (const stop of stops) stop.classList.remove("is-lit");
            clock.on = false;
            clock.arrivedAt = null;
        };

        const build = () => {
            if (!wide.matches || reduce.matches) {
                geometry = null;
                svg.style.display = "none";
                mover.style.display = "none";
                rest();
                return;
            }
            svg.style.display = "";
            mover.style.display = "";
            // this road takes over from the section's own road and its loop
            join.style.visibility = "hidden";
            if (section) section.dataset.scrollRoad = "";
            clock.on = true;
            for (const layer of layers) layer.style.transform = "";
            const hold = Math.round(window.innerHeight * HOLD);
            if (spacer) spacer.style.height = `${hold}px`;
            const origin = page.getBoundingClientRect();
            const box = (el) => {
                const r = el.getBoundingClientRect();
                return { left: r.left - origin.left, top: r.top - origin.top, width: r.width, height: r.height };
            };
            const logoBox = box(heroLogo);
            const card = box(heroLogo.parentElement);
            const road = box(join);
            const centre = { x: logoBox.left + logoBox.width / 2, y: logoBox.top + logoBox.height / 2 };
            const corner = { x: card.left + 26, y: card.top + card.height - 26 };
            // the road starts under the card, so it comes out from beneath its corner
            const inside = { x: card.left + 80, y: card.top + card.height - 80 };
            const end = { x: road.left + road.width * 0.02, y: road.top + road.height * 0.3 };
            // the road runs down the middle of the space left of the content,
            // bumping less where that space is narrow so the logo stays in it
            const gx = road.left / 2;
            const bump = Math.max(0, Math.min(BUMP, road.left / 2 - 34));

            // from the card's corner down to the left side, bumping gently
            // down the page, then a turn into the section's road
            const top = corner.y + 260;
            const bottom = end.y - 220;
            const count = Math.max(2, Math.round((bottom - top) / BUMP_EVERY));
            const step = (bottom - top) / count;
            let d = `M ${corner.x} ${corner.y} C ${corner.x - 40} ${corner.y + 120}, ${gx} ${corner.y + 120}, ${gx} ${top}`;
            for (let i = 0; i < count; i += 1) {
                const y = top + i * step;
                const dx = i % 2 ? -bump : bump;
                d += ` C ${gx + dx} ${y + step / 3}, ${gx + dx} ${y + (2 * step) / 3}, ${gx} ${y + step}`;
            }
            d += ` C ${gx} ${end.y - 70}, ${gx + 14} ${end.y}, ${end.x} ${end.y}`;
            // then on along the section's road (its 1000 × 200 drawing) to
            // the globe, as one road
            fillRef.current.setAttribute("d", d);
            const joinAt = fillRef.current.getTotalLength();
            const k = road.width / 1000;
            const at = (X, Y) => `${road.left + X * k} ${road.top + Y * k}`;
            d += ` C ${at(220, 60)}, ${at(280, 140)}, ${at(500, 140)} C ${at(720, 140)}, ${at(780, 60)}, ${at(980, 60)}`;
            d = `M ${inside.x} ${inside.y} L ${corner.x} ${corner.y} ` + d.slice(d.indexOf("C"));
            const startAt = Math.hypot(corner.x - inside.x, corner.y - inside.y);
            for (const ref of [trackRef, dashRef, fillRef]) ref.current.setAttribute("d", d);
            svg.setAttribute("width", String(origin.width));
            svg.setAttribute("height", String(page.scrollHeight));
            const length = fillRef.current.getTotalLength();
            fillRef.current.style.strokeDasharray = `${length} ${length}`;
            mover.style.width = `${logoBox.width}px`;
            mover.style.height = `${logoBox.width}px`;
            // A lookup from scroll to distance along the road. Going down,
            // the logo keeps pace with the page; across (the sweep from the
            // card and the turn at the end) it moves several times as far as
            // you scroll, so it never lingers off screen.
            const path = fillRef.current;
            const lens = [0];
            const marks = [0];
            let last = path.getPointAtLength(startAt);
            lens[0] = startAt;
            for (let at = startAt + 6; at <= length + 5; at += 6) {
                const l = Math.min(at, length);
                const point = path.getPointAtLength(l);
                // along the section's road to the globe it goes at a steady
                // pace, about four times as far as you scroll
                const step = l > joinAt + startAt ? 0.25 * Math.hypot(point.x - last.x, point.y - last.y) : Math.abs(point.y - last.y) + ACROSS * Math.abs(point.x - last.x);
                marks.push(marks[marks.length - 1] + step);
                lens.push(l);
                last = point;
            }
            // where each stop lights: 15%, 50% and 85% along the section's road
            const roadLength = length - (joinAt + startAt);
            const lights = [0.15, 0.5, 0.85].map((f) => joinAt + startAt + f * roadLength);
            // the hold starts with the section's top just under the menu bar
            const heldBox = held ? box(held) : null;
            const holdAt = heldBox && spacer ? heldBox.top + origin.top + window.scrollY - HOLD_TOP : Infinity;
            geometry = { centre, corner, end, length, startAt, lights, big: logoBox.width, lens, marks, sweep: ACROSS * Math.abs(corner.x - gx), hold, holdAt, pageTop: origin.top + window.scrollY };
        };

        const update = () => {
            frame = 0;
            if (!geometry) return;
            const { centre, corner, length, startAt, lights, big, lens, marks } = geometry;
            // the logo keeps the hero logo's height on screen as you scroll
            // during the hold, scrolling moves the section and the road down
            // with the page (so they stay put on screen) and rides the logo
            // the rest of the way to the globe
            const { hold, holdAt } = geometry;
            const into = clamp01((window.scrollY - holdAt) / hold);
            const shift = into * hold;
            for (const layer of layers) layer.style.transform = shift ? `translateY(${shift}px)` : "";
            const y = centre.y + Math.min(window.scrollY, holdAt);
            let x;
            let py;
            let size;
            let ring;
            let along = startAt / length;
            if (y <= corner.y) {
                const t = clamp01((y - centre.y) / (corner.y - centre.y));
                x = lerp(centre.x, corner.x, t);
                py = lerp(centre.y, corner.y, t);
                const shrink = clamp01((t - 0.55) / 0.45);
                size = lerp(big, MARK, shrink * shrink * (3 - 2 * shrink));
                ring = RING * shrink;
                word.style.opacity = String(clamp01(t * 1.6));
                heroLogo.style.opacity = t > 0 ? "0" : "";
                mover.style.opacity = t > 0 ? "1" : "0";
            } else {
                // makes up what the sideways sweep cost, so the logo stays at
                // about the same height on screen all the way down
                const down = y - corner.y;
                const mark = down + Math.min(down * CATCH_UP, geometry.sweep);
                let lo = 0;
                let hi = marks.length - 1;
                while (lo < hi) {
                    const mid = (lo + hi) >> 1;
                    if (marks[mid] < mark) lo = mid + 1;
                    else hi = mid;
                }
                const k = lo > 0 ? clamp01((mark - marks[lo - 1]) / (marks[lo] - marks[lo - 1] || 1)) : 0;
                along = clamp01((lo > 0 ? lerp(lens[lo - 1], lens[lo], k) : 0) / length);
                // lands two thirds of the way through the hold, leaving the
                // last third to watch the pins spread
                if (into > 0) along = lerp(along, 1, clamp01(into / 0.66));
                const point = fillRef.current.getPointAtLength(along * length);
                x = point.x;
                py = point.y + shift;
                size = MARK;
                ring = RING;
                word.style.opacity = "1";
                heroLogo.style.opacity = "0";
                // at the end of the road the globe's own badge takes over
                mover.style.opacity = along >= 0.999 ? "0" : "1";
            }
            const travelled = along * length;
            stops.forEach((stop, i) => stop.classList.toggle("is-lit", i === 0 || travelled >= lights[i]));
            if (along >= 0.999) {
                if (clock.arrivedAt == null) clock.arrivedAt = performance.now();
            } else {
                clock.arrivedAt = null;
            }
            fillRef.current.style.strokeDashoffset = String(length * (1 - along));
            const scale = size / big;
            mover.style.transform = `translate(${x - big / 2}px, ${py - big / 2}px) scale(${scale})`;
            mover.style.boxShadow = `0 0 0 ${ring / scale}px #fff, 0 0 0 ${(ring + 7 * (ring / RING)) / scale}px rgba(29,78,216,0.16), 0 ${12 / scale}px ${24 / scale}px -${10 / scale}px rgba(29,78,216,${0.6 * (ring / RING)})`;
        };

        const schedule = () => {
            if (!frame) frame = requestAnimationFrame(update);
        };
        const rebuild = () => {
            build();
            update();
        };

        rebuild();
        window.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", rebuild);
        wide.addEventListener?.("change", rebuild);
        reduce.addEventListener?.("change", rebuild);
        const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(rebuild) : null;
        observer?.observe(page);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener("scroll", schedule);
            window.removeEventListener("resize", rebuild);
            wide.removeEventListener?.("change", rebuild);
            reduce.removeEventListener?.("change", rebuild);
            observer?.disconnect();
            rest();
        };
    }, [pageRef, logoRef, wordRef, joinRef, clockRef]);

    return (
        <>
            <svg ref={svgRef} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-[5] hidden overflow-visible min-[1400px]:block" fill="none">
                <path ref={trackRef} stroke="#eef1f6" strokeWidth="26" strokeLinecap="round" />
                <path ref={dashRef} stroke="#cbd5e1" strokeWidth="2" strokeDasharray="12 12" />
                <path ref={fillRef} stroke="#1d4ed8" strokeWidth="5" strokeLinecap="round" />
            </svg>
            <div
                ref={moverRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 z-[8] hidden origin-center overflow-hidden rounded-full bg-[#0029a0] opacity-0 will-change-transform min-[1400px]:block"
            >
                <img src={logo} alt="" className="block w-full scale-[1.04]" />
            </div>
        </>
    );
}
