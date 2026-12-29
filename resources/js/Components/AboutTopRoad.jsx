import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const PHONE = 640; // below this width: the phone layout, with the card under the words

const smooth = (t) => t * t * (3 - 2 * t);

/**
 * About page: the road starts at the RAVU logo in the navigation bar. When the page
 * opens, a copy of that logo drops off the bar onto the road, runs along under the bar
 * (and on phones down the right-hand edge), enters the blue hero card through its
 * top-right corner and grows to the card's logo, which it then becomes. From there the
 * long road (AboutLongRoad) takes it on when the visitor scrolls, out through the
 * card's bottom-left corner.
 *
 * It plays once as the page opens at the top. If the visitor scrolls while it plays,
 * it finishes at once. Opened part way down the page, or with reduced motion, the
 * road is shown already travelled and the logo is on the card.
 *
 * logoRef: the hero card's logo (its circle); its parent is the card.
 */
export default function AboutTopRoad({ logoRef, logo, reduce = false }) {
    const [geo, setGeo] = useState(null);
    const fillRef = useRef(null);
    const riderRef = useRef(null);
    const played = useRef(false);

    // Hide the card's logo before the first paint while the logo is on its way.
    useLayoutEffect(() => {
        const hero = logoRef.current;
        if (!hero || reduce || window.scrollY > 4) {
            played.current = true;
            return undefined;
        }
        hero.style.visibility = "hidden";
        return () => {
            hero.style.visibility = "";
        };
    }, [logoRef, reduce]);

    // Work out the road from where the bar's logo and the card are.
    useEffect(() => {
        const measure = () => {
            const hero = logoRef.current;
            const card = hero?.parentElement;
            const nav = document.querySelector("header");
            const navLogo = nav?.querySelector('a[href="/"] img') || nav?.querySelector("img");
            if (!hero || !card || !nav || !navLogo) return;
            const W = document.documentElement.clientWidth;
            const phone = W < PHONE;
            // The bar is sticky at the top: measured at the top of the page, its
            // place on the page is its place on the screen.
            const n = navLogo.getBoundingClientRect();
            const navBottom = nav.getBoundingClientRect().height;
            const page = (el) => {
                const r = el.getBoundingClientRect();
                return { left: r.left, top: r.top + window.scrollY, right: r.right, bottom: r.bottom + window.scrollY, width: r.width, height: r.height };
            };
            const c = page(card);
            const h = page(hero);
            const nx = n.left + n.width / 2;
            const ny = n.top + n.height / 2;
            const centre = { x: h.left + h.width / 2, y: h.top + h.height / 2 };
            // the road runs in the gap under the bar, above the words
            const first = card.closest("section")?.querySelector("p, h1");
            const below = first ? page(first).top : c.top;
            const row = Math.min(navBottom + (Math.min(below, c.top) - navBottom) / 2, navBottom + 40);
            const inset = phone ? 18 : 26;
            // on wide screens it comes straight down onto the card's flat top, clear of the rounded corner
            const corner = { x: c.right - (phone ? inset : 44), y: c.top + inset };
            let d;
            if (phone) {
                // across under the bar, down the right-hand edge, into the corner
                const edge = W - 12;
                d = [
                    `M ${nx} ${ny}`,
                    `C ${nx} ${row}, ${nx} ${row}, ${nx + 30} ${row}`,
                    `L ${edge - 30} ${row}`,
                    `Q ${edge} ${row}, ${edge} ${row + 30}`,
                    `L ${edge} ${c.top - 30}`,
                    `C ${edge} ${c.top}, ${corner.x + 6} ${corner.y - 6}, ${corner.x} ${corner.y}`,
                    `L ${centre.x} ${centre.y}`,
                ].join(" ");
            } else {
                // like the road on to the footer: down off the bar, a rounded turn,
                // straight across under the bar, and a rounded turn straight down
                // into the card's top-right corner
                const R = Math.max(12, Math.min(34, corner.y - row - 4));
                d = [
                    `M ${nx} ${ny}`,
                    `L ${nx} ${row - R}`,
                    `Q ${nx} ${row}, ${nx + R} ${row}`,
                    `L ${corner.x - R} ${row}`,
                    `Q ${corner.x} ${row}, ${corner.x} ${row + R}`,
                    `L ${corner.x} ${corner.y}`,
                    `L ${centre.x} ${centre.y}`,
                ].join(" ");
            }
            setGeo({ d, W, H: document.documentElement.scrollHeight, phone, start: n.width, big: h.width, corner, centre });
        };
        measure();
        const watch = new ResizeObserver(measure);
        watch.observe(document.body);
        window.addEventListener("load", measure);
        return () => {
            watch.disconnect();
            window.removeEventListener("load", measure);
        };
    }, [logoRef]);

    // The trip, played once as the page opens.
    useEffect(() => {
        const path = fillRef.current;
        const rider = riderRef.current;
        const hero = logoRef.current;
        if (!geo || !path || !rider || !hero) return undefined;
        const length = path.getTotalLength();
        // where the road reaches the card's corner: from there it runs under the card
        let cornerAt = length;
        for (let at = length; at > 0; at -= 4) {
            const pt = path.getPointAtLength(at);
            if (Math.hypot(pt.x - geo.corner.x, pt.y - geo.corner.y) < 3) {
                cornerAt = at;
                break;
            }
        }
        path.style.strokeDasharray = `${length} ${length}`;
        const road = geo.phone ? 22 : 40;

        const finish = () => {
            played.current = true;
            path.style.strokeDashoffset = "0";
            rider.style.opacity = "0";
            hero.style.visibility = "";
        };
        if (played.current) {
            finish();
            return undefined;
        }

        const show = (k) => {
            const at = length * k;
            const pt = path.getPointAtLength(at);
            // the bar's logo size as it drops off, the road's size on the road,
            // and once through the corner it grows to the card's logo
            let size;
            if (at < 60) size = geo.start + (road - geo.start) * smooth(at / 60);
            else if (at < cornerAt) size = road;
            else size = road + (geo.big - road) * smooth(Math.min(1, (at - cornerAt) / Math.max(1, length - cornerAt)));
            rider.style.opacity = "1";
            rider.style.width = rider.style.height = `${size}px`;
            rider.style.transform = `translate(${pt.x - size / 2}px, ${pt.y - size / 2}px)`;
            path.style.strokeDashoffset = `${length - Math.min(at, cornerAt)}`;
        };

        const DELAY = 450;
        const DURATION = Math.min(2600, 900 + length * 0.75);
        let begin = null;
        let frame = 0;
        const tick = (now) => {
            if (begin == null) begin = now + DELAY;
            const t = Math.max(0, Math.min(1, (now - begin) / DURATION));
            // easing in off the bar and settling gently on the card
            const k = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
            show(k);
            if (t < 1) frame = requestAnimationFrame(tick);
            else finish();
        };
        show(0);
        frame = requestAnimationFrame(tick);
        // scrolling while it plays: it finishes at once, so the long road can take it on
        const onScroll = () => {
            if (window.scrollY > 4 && !played.current) {
                cancelAnimationFrame(frame);
                finish();
            }
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener("scroll", onScroll);
        };
    }, [geo, logoRef]);

    if (!geo) return null;
    const wide = geo.phone ? 12 : 26;

    return createPortal(
        <>
            {/* The road, under the bar (z-50) and under the card (z-[7]); it never crosses words. */}
            <svg aria-hidden="true" width={geo.W} height={geo.H} className="pointer-events-none absolute top-0 left-0 z-[1]" style={{ overflow: "visible" }}>
                <path d={geo.d} stroke="#eef1f6" strokeWidth={wide} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                <path d={geo.d} stroke="#cbd5e1" strokeWidth={geo.phone ? 1.5 : 2} strokeDasharray="12 12" fill="none" />
                <path
                    ref={fillRef}
                    d={geo.d}
                    stroke="#1d4ed8"
                    strokeWidth={geo.phone ? 3 : 5}
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ strokeDasharray: "0 100000" }}
                />
            </svg>
            {/* The logo on its way, above the bar so it can leave the bar's logo. */}
            <div
                ref={riderRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 z-[60] overflow-hidden rounded-full bg-[#0029a0] opacity-0 shadow-[0_0_0_3px_#fff,0_10px_20px_-8px_rgba(29,78,216,0.6)]"
            >
                <img src={logo} alt="" className="block h-full w-full scale-[1.04]" />
            </div>
        </>,
        document.body,
    );
}
