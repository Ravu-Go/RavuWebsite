import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * About page: the road carries on past the globe. It leaves the bottom of the globe,
 * runs down the right-hand margin (beside the quote card, never over text), turns
 * along the footer's dividing line and ends at the RAVU logo in the footer. It fills
 * blue as you scroll, and the footer logo gets a glowing ring once the road reaches it.
 *
 * Drawn in page coordinates over the whole document (a portal to <body>), from the
 * live positions of the globe and the footer, and redrawn when the layout changes.
 * With reduced motion the road is shown already filled.
 */
export default function AboutFooterRoad({ reduce = false, clockRef, logo }) {
    const [geo, setGeo] = useState(null);
    const fillRef = useRef(null);
    const ringRef = useRef(null);
    const riderRef = useRef(null);
    const pinRef = useRef(null);
    const clipId = useId().replace(/:/g, "");

    // Work out the road from where things are on the page.
    useEffect(() => {
        const measure = () => {
            const globe = document.querySelector("#journey canvas");
            const footer = document.querySelector("footer");
            const logo = footer?.querySelector('a[href="/"] img');
            const divider = footer?.querySelector(".border-t");
            if (!globe || !footer || !logo || !divider) return;
            const top = (el) => el.getBoundingClientRect().top + window.scrollY;
            const W = document.documentElement.clientWidth;
            const phone = W < 640;
            const g = globe.getBoundingClientRect();
            const r = g.width * 0.42;
            const cx = g.left + g.width / 2;
            const cy = top(globe) + g.height / 2;
            const l = logo.getBoundingClientRect();
            const lx = l.left + l.width / 2;
            const ly = top(logo) + l.height / 2;
            const dy = top(divider);
            const ft = top(footer);
            // The right-hand margin and the left-hand margin, beside the content.
            const right = phone ? W - 16 : Math.min(W - 30, W - (W - Math.min(W, 1200)) / 4);
            const left = Math.max(phone ? 10 : 30, (l.left - 8) / 2);
            // Leave the globe low on its left side, heading down.
            const sx = Math.max(cx - r * 0.5, right - 120);
            const sy = cy + Math.sqrt(Math.max(0, r * r - (sx - cx) ** 2));
            const bend = phone ? 40 : 90;
            const d = [
                `M${sx} ${sy}`,
                `C ${sx} ${sy + bend}, ${right} ${sy + bend * 0.6}, ${right} ${sy + bend * 1.6}`,
                `L ${right} ${dy - bend}`,
                `Q ${right} ${dy}, ${right - bend} ${dy}`,
                `L ${left + bend * 0.6} ${dy}`,
                `Q ${left} ${dy}, ${left} ${dy + bend * 0.6}`,
                `L ${left} ${ly - 24}`,
                `Q ${left} ${ly}, ${left + 24} ${ly}`,
                `L ${lx} ${ly}`,
            ].join(" ");
            setGeo({ d, sx, sy, W, H: document.documentElement.scrollHeight, ft, phone, sy, dy, logo: { x: lx, y: ly, r: l.width / 2 + 5 } });
        };
        measure();
        const watch = new ResizeObserver(measure);
        watch.observe(document.body);
        window.addEventListener("load", measure);
        const later = setTimeout(measure, 1200);
        return () => {
            watch.disconnect();
            window.removeEventListener("load", measure);
            clearTimeout(later);
        };
    }, []);

    // The logo's journey, driven by the scroll. While the "Where we're going" section is
    // in view the logo sits on Dar es Salaam (drawn by the globe). Scrolling on, it leaves
    // the globe: it moves through the globe to the road's start, then rides the road with
    // the blue filling in behind it, along the footer line and into the footer logo.
    // It stays about a third of the way down the screen, and over the last stretch of
    // the page it catches up so it lands as the page reaches the bottom. Scrolling back
    // runs it all in reverse and gives the mark back to the globe.
    useEffect(() => {
        const path = fillRef.current;
        const rider = riderRef.current;
        const pinEl = pinRef.current;
        const globe = document.querySelector("#journey canvas");
        if (!geo || !path || !rider || !globe) return undefined;
        const length = path.getTotalLength();
        path.style.strokeDasharray = `${length} ${length}`;

        // Along the footer line the road runs flat; count it as extra height so the logo
        // keeps moving there as you scroll (a quarter of its length).
        const pts = [];
        let vy = 0;
        let prev = path.getPointAtLength(0);
        for (let at = 0; at <= length + 0.1; at += 6) {
            const pt = path.getPointAtLength(Math.min(at, length));
            vy += Math.max(pt.y - prev.y, Math.abs(pt.x - prev.x) / 4, 0.01);
            pts.push([Math.min(at, length), vy]);
            prev = pt;
        }
        const total = vy;
        const endY = geo.logo.y;
        const lengthAt = (v) => {
            if (v <= 0) return 0;
            if (v >= total) return length;
            let lo = 0;
            let hi = pts.length - 1;
            while (hi - lo > 1) {
                const mid = (lo + hi) >> 1;
                if (pts[mid][1] < v) lo = mid;
                else hi = mid;
            }
            const [s0, v0] = pts[lo];
            const [s1, v1] = pts[hi];
            return s0 + ((v - v0) / Math.max(0.001, v1 - v0)) * (s1 - s0);
        };

        const clock = clockRef?.current;
        const size = geo.phone ? 28 : 52;
        const endSize = geo.logo.r * 2 - 10;
        // The ride is one number, u: 0 to 1 is the trip through the globe (from the mark to
        // the road's start), 1 to 2 is the road (as a share of its length). The scroll sets
        // where u should be and the logo eases towards it, always along the route itself,
        // so however fast the page moves it never cuts a corner or leaves the road.
        const shown = { u: 0, on: false, init: false };
        let frame = 0;

        const place = (u, mark) => {
            const g = globe.getBoundingClientRect();
            const mx = mark ? g.left + mark.x : geo.sx;
            const my = mark ? g.top + window.scrollY + mark.y : geo.sy - 80;
            const mr = mark ? mark.r : 18;
            if (u <= 1) {
                const e = u * u * (3 - 2 * u);
                return { x: mx + (geo.sx - mx) * e, y: my + (geo.sy - my) * e, d: mr * 2 + (size - mr * 2) * e, reach: 0 };
            }
            const reach = Math.min(length, (u - 1) * length);
            const pt = path.getPointAtLength(reach);
            const near = Math.max(0, Math.min(1, (reach - (length - 120)) / 120));
            return { x: pt.x, y: pt.y, d: size + (endSize - size) * near, reach };
        };

        const target = () => {
            if (reduce) return { on: true, u: 2 };
            const vh = window.innerHeight;
            const docH = document.documentElement.scrollHeight;
            const y = window.scrollY;
            // the last stretch of page: the line sweeps on down to the bottom
            const q = Math.min(1, Math.max(0, (y - (docH - vh * 1.8)) / (vh * 0.8)));
            const line = y + vh * (0.32 + 0.68 * q * q);
            const mark = clock?.mark;
            const my = mark ? globe.getBoundingClientRect().top + window.scrollY + mark.y : geo.sy - 80;
            // Until the mark has landed on Dar es Salaam the globe shows it; take it over
            // from there (or, if the page was scrolled past before it landed, on the road).
            if (line < (mark ? my : geo.sy)) return { on: false, u: 0 };
            if (line < geo.sy) return { on: true, u: (line - my) / Math.max(1, geo.sy - my) };
            const f = (line - geo.sy) / Math.max(1, endY - geo.sy);
            return { on: true, u: 1 + lengthAt(f * total) / length };
        };

        const draw = () => {
            frame = 0;
            const t = target();
            if (!shown.init || reduce) {
                Object.assign(shown, { u: t.u, init: true });
            } else {
                const gap = t.u - shown.u;
                shown.u += Math.abs(gap) < 0.0005 ? gap : gap * 0.2;
            }
            // Going back, it stays visible until it is back on Dar es Salaam.
            const visible = t.on || shown.u > 0.01;
            if (clock) clock.hideMark = visible;
            const at = place(Math.max(0, shown.u), clock?.mark);
            // It leaves the globe as the RAVU pin and turns back into the logo on the
            // way through (m: 0 the pin, 1 the logo): the logo grows out of the pin's
            // head as the pin fades and slides down under it.
            const k = clock?.mark?.k || (geo.phone ? 0.7 : 1);
            const m = Math.min(1, Math.max(0, shown.u / 0.5));
            const e = reduce ? 1 : m * m * (3 - 2 * m);
            const head = 29 * k * (1 - e);
            rider.style.opacity = visible ? String(e) : "0";
            rider.style.width = rider.style.height = `${at.d}px`;
            rider.style.transform = `translate(${at.x - at.d / 2}px, ${at.y - head - at.d / 2}px)`;
            if (pinEl) {
                pinEl.style.opacity = visible ? String(1 - e) : "0";
                pinEl.style.width = `${40 * k}px`;
                pinEl.style.height = `${52 * k}px`;
                pinEl.style.transform = `translate(${at.x - 20 * k}px, ${at.y + 29 * k * e - 49 * k}px)`;
            }
            // the blue fills up to the logo, never ahead of it
            path.style.strokeDashoffset = `${length - (visible ? at.reach : 0)}`;
            ringRef.current?.classList.toggle("opacity-100", at.reach >= length - 2);
            if (Math.abs(t.u - shown.u) > 0.00005) frame = requestAnimationFrame(draw);
        };
        const onScroll = () => {
            if (!frame) frame = requestAnimationFrame(draw);
        };
        draw();
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onScroll);
        // the mark moves as the world turns: follow it while it is on the globe
        const follow = setInterval(onScroll, 250);
        return () => {
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("resize", onScroll);
            clearInterval(follow);
            cancelAnimationFrame(frame);
            if (clock) clock.hideMark = false;
        };
    }, [geo, reduce, clockRef]);

    if (!geo) return null;
    const wide = geo.phone ? 14 : 34;
    const clipTop = `about-road-page`;
    const clipFoot = `about-road-foot`;

    return createPortal(
        <>
        <svg
            aria-hidden="true"
            width={geo.W}
            height={geo.H}
            className="pointer-events-none absolute top-0 left-0 z-[1]"
            style={{ overflow: "visible" }}
        >
            <defs>
                <clipPath id={clipTop}>
                    <rect x="-50" y="0" width={geo.W + 100} height={geo.ft} />
                </clipPath>
                <clipPath id={clipFoot}>
                    <rect x="-50" y={geo.ft} width={geo.W + 100} height={geo.H - geo.ft + 50} />
                </clipPath>
            </defs>
            {/* The road bed: light on the white page, a quiet navy in the footer. */}
            <g clipPath={`url(#${clipTop})`}>
                <path d={geo.d} stroke="#eef1f6" strokeWidth={wide} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                <path d={geo.d} stroke="#cbd5e1" strokeWidth={geo.phone ? 1.5 : 2.5} strokeDasharray="14 14" fill="none" />
            </g>
            <g clipPath={`url(#${clipFoot})`}>
                <path d={geo.d} stroke="#111A33" strokeWidth={wide} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                <path d={geo.d} stroke="#334155" strokeWidth={geo.phone ? 1.5 : 2.5} strokeDasharray="14 14" fill="none" />
            </g>
            <path
                ref={fillRef}
                d={geo.d}
                stroke="#1d4ed8"
                strokeWidth={geo.phone ? 3 : 5}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ filter: "drop-shadow(0 0 6px rgba(37,99,235,0.45))" }}
            />
            {/* The footer logo lights up when the road arrives. */}
            <circle
                ref={ringRef}
                cx={geo.logo.x}
                cy={geo.logo.y}
                r={geo.logo.r}
                fill="none"
                stroke="#3b82f6"
                strokeWidth="3"
                className="opacity-0 transition-opacity duration-500"
                style={{ filter: "drop-shadow(0 0 10px rgba(59,130,246,0.9))" }}
            />
        </svg>
        {/* The RAVU pin it is on the globe, turning into the logo as it leaves. */}
        <svg
            ref={pinRef}
            aria-hidden="true"
            viewBox="0 0 40 52"
            className="pointer-events-none absolute top-0 left-0 z-[2] overflow-visible opacity-0 drop-shadow-[0_6px_6px_rgba(11,16,41,0.3)]"
        >
            <defs>
                <clipPath id={clipId}>
                    <circle cx="20" cy="20" r="11.8" />
                </clipPath>
            </defs>
            <path d="M20 49C20 49 4 31 4 20a16 16 0 0 1 32 0c0 11-16 29-16 29z" fill="#0b1029" stroke="#fff" strokeWidth="3" />
            <image href={logo} x="8" y="8" width="24" height="24" clipPath={`url(#${clipId})`} />
        </svg>
        {/* The RAVU logo riding the road (the same badge as on the globe). */}
        <div
            ref={riderRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 z-[2] rounded-full bg-white p-[3px] opacity-0 shadow-[0_0_0_6px_rgba(29,78,216,0.16),0_10px_20px_-6px_rgba(29,78,216,0.5)]"
        >
            <img src={logo} alt="" className="h-full w-full rounded-full object-cover" />
        </div>
        </>,
        document.body,
    );
}
