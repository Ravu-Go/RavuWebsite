import { useEffect, useId, useRef } from "react";

const MARK = 60; // the logo's size once it is on the road, in px
const RING = 4; // its white ring on the road
const ACROSS = 0.15; // scroll per px the road runs sideways
const CATCH_UP = 0.5; // after the sweep, how fast it makes up the lag
const JOIN_AT = 0.85; // the logo turns onto the section's road with that road this far down the screen
const LAND_AT = 0.5; // and lands on the globe as the globe's centre reaches this far down
const EASE = 0.15; // each frame the logo closes this share of the gap to where the scroll says it should be
const SAMPLE = 6; // px between the road points worked out up front
const EXTEND = 70; // how far the road runs on over the globe before it fades, in px

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, k) => a + (b - a) * k;

/**
 * About page, wide screens (1400px and up, where the space left of the
 * content is wide enough for the logo): one long road down the left
 * side of the page, smooth and straight. The RAVU logo on the hero card leaves the card as you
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
 * clockRef: shared with the globe: `on` while this road is in charge;
 *          `want` is "globe" once the logo reaches the globe (which then
 *          plays its landing and pins) and "road" once the page scrolls back
 *          above the landing. The globe sets `busy` while it shows the mark;
 *          scrolling back, the logo waits at the end of the road until the
 *          globe has rewound (pins gone, mark glided back), then the globe
 *          calls `wake` and the logo eases back along the road.
 */
export default function AboutLongRoad({ pageRef, logoRef, wordRef, joinRef, clockRef, logo }) {
    const svgRef = useRef(null);
    const trackRef = useRef(null);
    const dashRef = useRef(null);
    const fillRef = useRef(null); // the whole road, for measuring; not drawn
    const fillsRef = useRef(null); // the blue fill, drawn in short pieces
    const extTrackRef = useRef(null); // the road running on over the globe,
    const extDashRef = useRef(null); // narrowing and fading out
    const extFillRef = useRef(null);
    const fadeRef = useRef(null);
    const id = useId().replace(/:/g, "");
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
        const globe = section?.querySelector("canvas");
        const stops = section ? [...section.querySelectorAll(".ravu-road-stop")] : [];
        const clock = clockRef.current;

        const rest = () => {
            heroLogo.style.opacity = "";
            word.style.opacity = "0";
            mover.style.opacity = "0";
            join.style.visibility = "";
            if (section) delete section.dataset.scrollRoad;
            for (const stop of stops) stop.classList.remove("is-lit");
            clock.on = false;
            clock.want = "road";
            clock.busy = false;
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
            // the road starts under the card and comes straight down out of its corner
            const inside = { x: corner.x, y: corner.y - 90 };
            const end = { x: road.left + road.width * 0.02, y: road.top + road.height * 0.3 };
            // the road runs down the middle of the space left of the content
            const gx = road.left / 2;
            // Like the road on to the footer: straight runs joined by rounded turns.
            // Down out of the card's corner, left along the line under the hero
            // (clear of the words above and below it), and down the left side.
            const hero = heroLogo.closest("section");
            const line = hero ? box(hero).top + box(hero).height : corner.y + 110;
            const R = Math.min(70, (line - corner.y) * 0.8, (corner.x - gx) / 3);
            const bottom = end.y - 120;
            // Through "What drives us" it winds round the content: across above the
            // heading, down beside it, across above the statement, down the right-hand
            // side, back across under the cards and buttons, and on down the left side.
            let wind = "";
            const vision = document.getElementById("vision");
            const inner = vision?.firstElementChild;
            const heading = inner?.querySelector("h2");
            const grid = inner?.lastElementChild;
            const text = grid?.children?.[1];
            if (inner && heading && grid && text) {
                const range = document.createRange();
                range.selectNodeContents(heading);
                const hr = range.getBoundingClientRect();
                const head = { right: hr.right - origin.left };
                const ib = box(inner);
                const first = box(inner.firstElementChild);
                const gb = box(grid);
                const tb = box(text);
                const r = 44;
                const xR = (ib.left + ib.width + origin.width) / 2; // the right-hand margin
                const y1 = first.top - 44; // above the heading
                const x2 = Math.min(head.right + 54, tb.left - 10); // beside the heading
                const y3 = tb.top - 40; // above the statement
                const y5 = gb.top + gb.height + 44; // under the cards and buttons
                const ok = y1 > line + 2 * r && y3 - y1 > 2 * r && y5 - y3 > 2 * r && x2 - gx > 2 * r && xR - x2 > 2 * r && bottom - y5 > 2 * r;
                if (ok) {
                    wind = [
                        `L ${gx} ${y1 - r}`,
                        `Q ${gx} ${y1}, ${gx + r} ${y1}`,
                        `L ${x2 - r} ${y1}`,
                        `Q ${x2} ${y1}, ${x2} ${y1 + r}`,
                        `L ${x2} ${y3 - r}`,
                        `Q ${x2} ${y3}, ${x2 + r} ${y3}`,
                        `L ${xR - r} ${y3}`,
                        `Q ${xR} ${y3}, ${xR} ${y3 + r}`,
                        `L ${xR} ${y5 - r}`,
                        `Q ${xR} ${y5}, ${xR - r} ${y5}`,
                        `L ${gx + r} ${y5}`,
                        `Q ${gx} ${y5}, ${gx} ${y5 + r}`,
                    ].join(" ");
                }
            }
            const body = [
                `L ${corner.x} ${line - R}`,
                `Q ${corner.x} ${line}, ${corner.x - R} ${line}`,
                `L ${gx + R} ${line}`,
                `Q ${gx} ${line}, ${gx} ${line + R}`,
                wind,
                `L ${gx} ${bottom}`,
                `C ${gx} ${end.y - 30}, ${gx + 30} ${end.y}, ${end.x} ${end.y}`,
            ].join(" ");
            // then on along the section's road (its 1000 × 200 drawing) to
            // the globe, as one road
            fillRef.current.setAttribute("d", `M ${corner.x} ${corner.y} ${body}`);
            const joinAt = fillRef.current.getTotalLength();
            const k = road.width / 1000;
            const at = (X, Y) => `${road.left + X * k} ${road.top + Y * k}`;
            // straight on to the globe, as the section's road (ROAD) runs
            let d = `M ${inside.x} ${inside.y} L ${corner.x} ${corner.y} ${body} L ${at(980, 60)}`;
            const startAt = Math.hypot(corner.x - inside.x, corner.y - inside.y);
            for (const ref of [trackRef, dashRef, fillRef]) ref.current.setAttribute("d", d);
            const roadEnd = fillRef.current.getTotalLength();
            // past the globe's edge the road runs on over its surface, bowing
            // a little with the sphere, narrowing and fading out; the logo
            // rides to where it fades and the globe's badge hops on from there
            const e = { x: road.left + 980 * k, y: road.top + 60 * k };
            const f = { x: e.x + EXTEND, y: e.y + 7 };
            const q = { x: e.x + EXTEND * 0.55, y: e.y };
            const ext = ` Q ${q.x} ${q.y}, ${f.x} ${f.y}`;
            const curve = (t) => ({ x: (1 - t) * (1 - t) * e.x + 2 * (1 - t) * t * q.x + t * t * f.x, y: (1 - t) * (1 - t) * e.y + 2 * (1 - t) * t * q.y + t * t * f.y });
            const taper = (from, to) => {
                const left = [];
                const right = [];
                for (let i = 0; i <= 12; i += 1) {
                    const t = i / 12;
                    const a = curve(Math.max(0, t - 0.01));
                    const b = curve(Math.min(1, t + 0.01));
                    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
                    const nx = -(b.y - a.y) / len;
                    const ny = (b.x - a.x) / len;
                    const w = from + (to - from) * t;
                    const pt = curve(t);
                    left.push(`${pt.x + nx * w} ${pt.y + ny * w}`);
                    right.unshift(`${pt.x - nx * w} ${pt.y - ny * w}`);
                }
                return `M ${left.join(" L ")} L ${right.join(" L ")} Z`;
            };
            extTrackRef.current.setAttribute("d", taper(13, 5));
            extDashRef.current.setAttribute("d", `M ${e.x} ${e.y}${ext}`);
            extFillRef.current.setAttribute("d", `M ${e.x} ${e.y}${ext}`);
            const fade = fadeRef.current;
            fade.setAttribute("x1", String(e.x));
            fade.setAttribute("x2", String(f.x));
            fade.setAttribute("y1", String(e.y));
            fade.setAttribute("y2", String(f.y));
            fillRef.current.setAttribute("d", d + ext);
            svg.setAttribute("width", String(origin.width));
            svg.setAttribute("height", String(page.scrollHeight));
            const length = fillRef.current.getTotalLength();
            if (globe) {
                const g = box(globe);
                clock.handoff = { x: f.x - g.left, y: f.y - g.top };
            }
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
            const points = [last];
            for (let at = startAt + SAMPLE; at < length + SAMPLE; at += SAMPLE) {
                const l = Math.min(at, length);
                const point = path.getPointAtLength(l);
                // along the section's road to the globe it goes at a steady
                // pace, about four times as far as you scroll
                const step = l > joinAt + startAt ? 0.25 * Math.hypot(point.x - last.x, point.y - last.y) : Math.abs(point.y - last.y) + ACROSS * Math.abs(point.x - last.x);
                marks.push(marks[marks.length - 1] + step);
                lens.push(l);
                points.push(point);
                last = point;
            }
            // where each stop lights: 15%, 50% and 85% along the section's road
            // The blue fill is drawn in short pieces, so filling in repaints
            // only the piece the logo is on, not a road the height of the page.
            const group = fillsRef.current;
            group.replaceChildren();
            const pieces = [];
            const PER = 25;
            const upTo = Math.min(points.length, Math.ceil((roadEnd - startAt) / SAMPLE) + 1);
            for (let i = 0; i < upTo - 1; i += PER) {
                const run = points.slice(i, Math.min(upTo, i + PER + 1));
                const piece = document.createElementNS("http://www.w3.org/2000/svg", "path");
                piece.setAttribute("d", `M ${run.map((pt) => `${pt.x} ${pt.y}`).join(" L ")}`);
                const from = startAt + i * SAMPLE;
                const size = (run.length - 1) * SAMPLE;
                piece.style.strokeDasharray = `${size + 1} ${size + 1}`;
                piece.style.strokeDashoffset = String(size + 1);
                group.appendChild(piece);
                pieces.push({ piece, from, size, shown: -1 });
            }
            const roadLength = roadEnd - (joinAt + startAt);
            const lights = [0.15, 0.5, 0.85].map((f) => joinAt + startAt + f * roadLength);
            // The road is timed to the scroll in two parts. Down the left
            // side the logo keeps about the same height on screen; it turns
            // onto the section's road as that road comes up the screen
            // (JOIN_AT) and lands on the globe with the globe in the middle
            // of the screen (LAND_AT), all while the page scrolls normally.
            const vh = window.innerHeight;
            const scrollTop = origin.top + window.scrollY;
            const joinLength = joinAt + startAt;
            const joinIndex = Math.min(lens.length - 1, Math.round((joinLength - startAt) / SAMPLE));
            const joinMark = marks[joinIndex];
            const roadOn = scrollTop + end.y - JOIN_AT * vh;
            const globeBox = globe ? box(globe) : road;
            const landOn = Math.max(roadOn + 200, scrollTop + globeBox.top + globeBox.height / 2 - LAND_AT * vh);
            const markAt = (down) => down + Math.min(down * CATCH_UP, ACROSS * Math.abs(corner.x - gx));
            // the scroll at which the logo leaves the card's corner
            const cornerOn = corner.y - centre.y;
            const naturalJoin = markAt(roadOn - cornerOn);
            geometry = { roadEnd, pieces, centre, corner, length, startAt, lights, big: logoBox.width, lens, marks, points, joinLength, joinMark, roadOn, landOn, cornerOn, markAt, stretch: naturalJoin > 0 ? joinMark / naturalJoin : 1 };
        };

        // where the road is `l` px along, from the points worked out up front
        const pointAt = (l) => {
            const { points, startAt } = geometry;
            const f = Math.max(0, (l - startAt) / SAMPLE);
            const i = Math.min(points.length - 2, Math.floor(f));
            const k = Math.min(1, f - i);
            return { x: lerp(points[i].x, points[i + 1].x, k), y: lerp(points[i].y, points[i + 1].y, k) };
        };

        // the logo eases towards where the scroll says it should be, so a
        // jumpy wheel or trackpad still moves it smoothly
        let shown = null;
        let lastRing = -1;
        let extShown = -1;

        const draw = (sy) => {
            const { roadEnd, centre, corner, length, startAt, lights, big, lens, marks, joinLength, joinMark, roadOn, landOn, cornerOn, markAt, stretch } = geometry;
            let x;
            let py;
            let size = MARK;
            let ring = RING;
            let along = startAt / length;
            if (sy <= cornerOn) {
                const t = clamp01(sy / cornerOn);
                x = lerp(centre.x, corner.x, t);
                py = lerp(centre.y, corner.y, t);
                const shrink = clamp01((t - 0.55) / 0.45);
                size = lerp(big, MARK, shrink * shrink * (3 - 2 * shrink));
                ring = RING * shrink;
                word.style.opacity = String(clamp01(t * 1.6));
                heroLogo.style.opacity = t > 0 ? "0" : "";
                mover.style.opacity = t > 0 ? "1" : "0";
            } else {
                let l;
                if (sy < roadOn) {
                    // down the left side, timed to reach the turn at roadOn
                    const mark = Math.min(joinMark, markAt(sy - cornerOn) * stretch);
                    let lo = 0;
                    let hi = marks.length - 1;
                    while (lo < hi) {
                        const mid = (lo + hi) >> 1;
                        if (marks[mid] < mark) lo = mid + 1;
                        else hi = mid;
                    }
                    const k = lo > 0 ? clamp01((mark - marks[lo - 1]) / (marks[lo] - marks[lo - 1] || 1)) : 0;
                    l = lo > 0 ? lerp(lens[lo - 1], lens[lo], k) : startAt;
                } else {
                    // along the section's road, easing in to land on the globe
                    const t = clamp01((sy - roadOn) / (landOn - roadOn));
                    l = lerp(joinLength, length, t * t * (3 - 2 * t) * 0.35 + t * 0.65);
                }
                along = clamp01(l / length);
                const point = pointAt(along * length);
                x = point.x;
                py = point.y;
                word.style.opacity = "1";
                heroLogo.style.opacity = "0";
                // at the end of the road the globe's own badge takes over
                mover.style.opacity = along >= 0.999 ? "0" : "1";
            }
            const travelled = along * length;
            stops.forEach((stop, i) => stop.classList.toggle("is-lit", i === 0 || travelled >= lights[i]));
            // the blue runs on over the globe as the logo does
            const over = travelled > roadEnd ? Math.round(((travelled - roadEnd) / (length - roadEnd)) * 20) / 20 : 0;
            if (over !== extShown) {
                extShown = over;
                extFillRef.current.style.strokeDashoffset = String(1 - over);
            }
            for (const piece of geometry.pieces) {
                const filled = Math.round(Math.min(piece.size, Math.max(0, travelled - piece.from)));
                if (filled !== piece.shown) {
                    piece.shown = filled;
                    // a whisker over the piece's length so pieces meet with no gap
                    piece.piece.style.strokeDashoffset = String(filled >= piece.size ? 0 : piece.size + 1 - filled);
                }
            }
            const scale = size / big;
            mover.style.transform = `translate3d(${x - big / 2}px, ${py - big / 2}px, 0) scale(${scale})`;
            if (ring !== lastRing || ring < RING) {
                lastRing = ring;
                mover.style.boxShadow = `0 0 0 ${ring / scale}px #fff, 0 0 0 ${(ring + 7 * (ring / RING)) / scale}px rgba(29,78,216,0.16), 0 ${12 / scale}px ${24 / scale}px -${10 / scale}px rgba(29,78,216,${0.6 * (ring / RING)})`;
            }
            return along;
        };

        const update = () => {
            frame = 0;
            if (!geometry) return;
            const scroll = window.scrollY;
            const { landOn } = geometry;
            // scrolled back above the landing: the globe rewinds first, and
            // the logo stays on it (at the end of the road) until it is done
            if (scroll < landOn) clock.want = "road";
            const target = clock.busy && clock.want === "road" ? Math.max(scroll, landOn) : scroll;
            shown = shown == null ? target : shown + (target - shown) * EASE;
            if (Math.abs(target - shown) < 0.5) shown = target;
            const along = draw(shown);
            if (along >= 0.999 && scroll >= landOn) clock.want = "globe";
            if (shown !== target) frame = requestAnimationFrame(update);
        };

        const schedule = () => {
            if (!frame) frame = requestAnimationFrame(update);
        };
        const rebuild = () => {
            build();
            shown = null;
            lastRing = -1;
            extShown = -1;
            update();
        };

        clock.wake = schedule;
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
                <defs>
                    <linearGradient ref={fadeRef} id={`${id}-fade`} gradientUnits="userSpaceOnUse">
                        <stop offset="0" stopColor="#fff" />
                        <stop offset="0.3" stopColor="#fff" stopOpacity="0.85" />
                        <stop offset="1" stopColor="#fff" stopOpacity="0" />
                    </linearGradient>
                    <mask id={`${id}-mask`} maskUnits="userSpaceOnUse" x="-10000" y="-10000" width="40000" height="40000">
                        <rect x="-10000" y="-10000" width="40000" height="40000" fill={`url(#${id}-fade)`} />
                    </mask>
                </defs>
                <path ref={trackRef} stroke="#eef1f6" strokeWidth="26" />
                <path ref={dashRef} stroke="#cbd5e1" strokeWidth="2" strokeDasharray="12 12" />
                <g mask={`url(#${id}-mask)`}>
                    <path ref={extTrackRef} fill="#eef1f6" />
                    <path ref={extDashRef} stroke="#cbd5e1" strokeWidth="1.6" strokeDasharray="10 10" />
                    <path ref={extFillRef} stroke="#1d4ed8" strokeWidth="4" pathLength="1" strokeDasharray="1 1" strokeDashoffset="1" />
                </g>
                <path ref={fillRef} stroke="none" />
                <g ref={fillsRef} stroke="#1d4ed8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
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
