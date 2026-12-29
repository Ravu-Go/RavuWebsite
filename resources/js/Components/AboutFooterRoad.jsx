import { useEffect, useRef, useState } from "react";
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
export default function AboutFooterRoad({ reduce = false }) {
    const [geo, setGeo] = useState(null);
    const fillRef = useRef(null);
    const ringRef = useRef(null);
    const samples = useRef([]);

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
            const right = phone ? W - 12 : Math.min(W - 30, W - (W - Math.min(W, 1200)) / 4);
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
                `L ${lx - l.width / 2 - 6} ${ly}`,
            ].join(" ");
            setGeo({ d, W, H: document.documentElement.scrollHeight, ft, phone, sy, dy, logo: { x: lx, y: ly, r: l.width / 2 + 5 } });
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

    // Fill it as the page scrolls: up to the point level with 70% down the screen,
    // and along the footer line by how far you've scrolled past it.
    useEffect(() => {
        const path = fillRef.current;
        if (!geo || !path) return undefined;
        const length = path.getTotalLength();
        const pts = [];
        for (let s = 0; s <= length; s += 8) pts.push([s, path.getPointAtLength(s).y]);
        samples.current = pts;
        path.style.strokeDasharray = `${length} ${length}`;

        let frame = 0;
        const update = () => {
            frame = 0;
            const line = window.scrollY + window.innerHeight * 0.7;
            let reach = 0;
            if (reduce) reach = length;
            else {
                for (const [s, y] of pts) {
                    if (y > line) break;
                    if (Math.abs(y - geo.dy) < 1 && line > geo.dy) {
                        // Along the footer line: move on with the scroll past it.
                        reach = Math.max(reach, Math.min(s, reach + (line - geo.dy) * 4));
                        if (reach < s) break;
                        continue;
                    }
                    reach = s;
                }
                if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) reach = length;
            }
            path.style.strokeDashoffset = `${length - reach}`;
            ringRef.current?.classList.toggle("opacity-100", reach >= length - 2);
        };
        const onScroll = () => {
            if (!frame) frame = requestAnimationFrame(update);
        };
        update();
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onScroll);
        return () => {
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("resize", onScroll);
            cancelAnimationFrame(frame);
        };
    }, [geo, reduce]);

    if (!geo) return null;
    const wide = geo.phone ? 14 : 34;
    const clipTop = `about-road-page`;
    const clipFoot = `about-road-foot`;

    return createPortal(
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
        </svg>,
        document.body,
    );
}
