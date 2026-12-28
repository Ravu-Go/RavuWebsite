import { useEffect, useRef } from "react";
import { WORLD_DOTS } from "./worldDots";

const DEG = Math.PI / 180;
const TILT = -8 * DEG;
/* One loop of the road and the globe, in seconds (the road's CSS uses the
   same 40 s). */
const LOOP = 40;
/* The mark rides the road until 6 s, then glides onto Dar es Salaam (6-8 s)
   and stays there, turning with the world. */
const GLIDE = [6, 8];
const FADE = 2.5; // the last seconds of the loop fade out

/* Which longitude faces the page at a time in the loop: the world turns
   slowly while the RAVU pins spread across Africa, then at 12° a second
   while they appear on the other continents; 360° in all, so it loops. */
const centreAt = (s) => {
    if (s < 8) return 119.3 - 3.75 * s;
    if (s < 14) return 89.3 - 3 * (s - 8);
    return 71.3 - 12 * (s - 14);
};

const DAR = [39.3, -6.8];
/* Places for RAVU pins, with no names on the page. Africa's pop up one by
   one, nearest Dar es Salaam first, from 8.6 s, 0.24 s apart. */
const AFRICA = [
    [36.8, -1.3], [32.6, 0.3], [30.1, -1.9], [33.8, -14], [28.3, -15.4], [31, -17.8], [32.6, -25.9], [28, -26.2],
    [18.4, -33.9], [17, -22.5], [13.2, -8.8], [15.3, -4.3], [9.7, 4], [38.7, 9], [32.5, 15.5], [31.2, 30],
    [47.5, -18.9], [3.4, 6.5], [-0.2, 5.6], [-4, 5.3], [-8, 12.6], [-17.4, 14.7], [-7.6, 33.6], [3, 36.7],
]
    .sort((a, b) => Math.hypot(a[0] - DAR[0], a[1] - DAR[1]) - Math.hypot(b[0] - DAR[0], b[1] - DAR[1]))
    .map(([lon, lat], i) => ({ lon, lat, at: 8.6 + i * 0.24 }));
/* The rest of the world: each pops up after 14 s, once it has turned onto
   the front of the globe. */
const WORLD = [
    [-0.1, 51.5], [2.3, 48.9], [-3.7, 40.4], [12.5, 41.9], [13.4, 52.5], [29, 41], [55.3, 25.2], [46.7, 24.7],
    [-43.2, -22.9], [-46.6, -23.5], [-58.4, -34.6], [-77, -12], [-74.1, 4.7], [-70.7, -33.4],
    [-99.1, 19.4], [-74, 40.7], [-79.4, 43.7], [-87.6, 41.9], [-118.2, 34], [-80.2, 25.8],
    [151.2, -33.9], [115.9, -32], [139.7, 35.7], [121.5, 31.2], [121, 14.6], [106.8, -6.2], [100.5, 13.8], [90.4, 23.8], [77.2, 28.6], [72.8, 19],
].map(([lon, lat]) => ({ lon, lat }));
/* With reduced motion: the world facing 80°E, with every pin on its front. */
const STILL_CENTRE = 80;

const smooth = (k) => k * k * (3 - 2 * k);
const back = (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const PIN = typeof Path2D !== "undefined" ? new Path2D("M20 49C20 49 4 31 4 20a16 16 0 0 1 32 0c0 11-16 29-16 29z") : null;

/**
 * A dotted world, half of it past the right edge of the page, for the About
 * "Where we're going" road. When the RAVU mark reaches the end of the road
 * it glides onto Dar es Salaam; small RAVU pins then pop up across Africa,
 * spreading out from Dar es Salaam, and then on the other continents as the
 * world turns them into view. Everything turns with the world and slides off
 * the page; the loop fades out and starts again. It follows the road's CSS
 * animation (`syncRef`); without one (phones) it keeps its own clock. Drawn
 * on a canvas, only while on screen; with reduced motion it holds one frame.
 */
export default function WorldGlobe({ syncRef, clockRef, logo, className = "" }) {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !PIN) return undefined;
        const ctx = canvas.getContext("2d");
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        const points = [];
        for (let i = 0; i < WORLD_DOTS.length; i += 3) {
            points.push([(WORLD_DOTS[i] / 10) * DEG, (WORLD_DOTS[i + 1] / 10) * DEG, WORLD_DOTS[i + 2]]);
        }
        const image = new Image();
        image.src = logo;
        const shown = new Map(); // world pin -> second it popped up, this loop
        let lastSecond = 0;
        let size = 0;
        let frame = 0;
        let visible = false;
        const start = performance.now();

        const resize = () => {
            const box = canvas.getBoundingClientRect();
            const ratio = Math.min(window.devicePixelRatio || 1, 2);
            size = box.width;
            canvas.width = Math.round(box.width * ratio);
            canvas.height = Math.round(box.width * ratio);
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        };

        const second = () => {
            // on wide screens the scroll road is in charge: hold until the
            // logo arrives, then play from the landing (6 s)
            const clock = clockRef?.current;
            if (clock?.on) return clock.arrivedAt == null ? 0 : (GLIDE[0] + (performance.now() - clock.arrivedAt) / 1000) % LOOP;
            const animation = syncRef?.current?.getAnimations?.()[0];
            const ms = animation && typeof animation.currentTime === "number" ? animation.currentTime : performance.now() - start;
            return (ms / 1000) % LOOP;
        };

        const logoIn = (x, y, radius) => {
            if (!image.complete || !image.naturalWidth) return;
            ctx.save();
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(image, x - radius * 1.02, y - radius * 1.02, radius * 2.04, radius * 2.04);
            ctx.restore();
        };

        /* A navy teardrop pin, 30 × 38 at scale 1, its tip on (x, y). */
        const pin = (x, y, scale, alpha) => {
            if (alpha <= 0 || scale <= 0) return;
            const k = 0.76 * scale;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(x - 20 * k, y - 49 * k);
            ctx.scale(k, k);
            ctx.shadowColor = "rgba(11,16,41,0.3)";
            ctx.shadowBlur = 8;
            ctx.shadowOffsetY = 6;
            ctx.fillStyle = "#0b1029";
            ctx.fill(PIN);
            ctx.shadowColor = "transparent";
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 3;
            ctx.stroke(PIN);
            logoIn(20, 20, 11.8);
            ctx.restore();
        };

        /* The round RAVU badge the road's mark becomes on the globe. */
        const badge = (x, y, scale, alpha) => {
            if (alpha <= 0) return;
            const radius = 30 * scale;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = "rgba(29,78,216,0.16)";
            ctx.beginPath();
            ctx.arc(x, y, radius + 7 * scale, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowColor = "rgba(29,78,216,0.45)";
            ctx.shadowBlur = 20 * scale;
            ctx.shadowOffsetY = 10 * scale;
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowColor = "transparent";
            logoIn(x, y, radius * 0.86);
            ctx.restore();
        };

        const draw = () => {
            if (!size) return;
            const s = reduce ? LOOP / 2 : second();
            if (s < lastSecond) shown.clear();
            lastSecond = s;
            const centre = (reduce ? STILL_CENTRE : centreAt(s)) * DEG;
            const r = size * 0.42;
            const c = size / 2;
            const at = (lon, lat) => {
                const dl = lon * DEG - centre;
                const la = lat * DEG;
                const x = Math.cos(la) * Math.sin(dl);
                const y0 = Math.sin(la);
                const z0 = Math.cos(la) * Math.cos(dl);
                return [c + x * r, c - (y0 * Math.cos(TILT) - z0 * Math.sin(TILT)) * r, y0 * Math.sin(TILT) + z0 * Math.cos(TILT), dl];
            };
            const fade = reduce ? 1 : clamp01((LOOP - s) / FADE);
            const hit = !reduce && s >= GLIDE[1] && s < GLIDE[1] + 1.5 ? 1 : 0;
            ctx.clearRect(0, 0, size, size);

            // soft pale-blue halo, a little stronger as the mark lands
            const halo = ctx.createRadialGradient(c, c, r * 0.9, c, c, r * 1.18);
            halo.addColorStop(0, `rgba(29,78,216,${0.08 + hit * 0.08})`);
            halo.addColorStop(1, "rgba(29,78,216,0)");
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(c, c, r * 1.18, 0, Math.PI * 2);
            ctx.fill();

            // a light globe: white to very pale blue, with a thin outline
            const sea = ctx.createRadialGradient(c - r * 0.3, c - r * 0.4, r * 0.1, c, c, r);
            sea.addColorStop(0, "#ffffff");
            sea.addColorStop(1, "#e8eefc");
            ctx.fillStyle = sea;
            ctx.beginPath();
            ctx.arc(c, c, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#dbe4f7";
            ctx.lineWidth = 1;
            ctx.stroke();

            // land dots, all blue, Africa darker; fading towards the edge
            const dot = r / 220;
            for (const [lon, lat, region] of points) {
                const dl = lon - centre;
                const x = Math.cos(lat) * Math.sin(dl);
                const y0 = Math.sin(lat);
                const z0 = Math.cos(lat) * Math.cos(dl);
                const z = y0 * Math.sin(TILT) + z0 * Math.cos(TILT);
                if (z <= 0) continue;
                ctx.globalAlpha = 0.25 + 0.75 * z;
                ctx.fillStyle = region ? "#1d4ed8" : "#6b8ff0";
                ctx.beginPath();
                ctx.arc(c + x * r, c - (y0 * Math.cos(TILT) - z0 * Math.sin(TILT)) * r, (region ? 1.9 : 1.5) * (0.6 + 0.4 * z) * dot, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;

            // RAVU pins: Africa on their times, the world as it turns into view
            const pins = [];
            for (const place of AFRICA) pins.push([place, reduce ? 0 : place.at]);
            for (const place of WORLD) {
                if (!reduce && !shown.has(place) && s >= 14) {
                    const [, , z, dl] = at(place.lon, place.lat);
                    const across = ((((dl / DEG) % 360) + 540) % 360) - 180;
                    if (z > 0.15 && across > -75 && across < -5) shown.set(place, s);
                }
                pins.push([place, reduce ? 0 : shown.get(place)]);
            }
            for (const [place, when] of pins) {
                if (when === undefined || s < when) continue;
                const [x, y, z] = at(place.lon, place.lat);
                if (z <= 0.02) continue;
                const k = reduce ? 1 : clamp01((s - when) / 0.5);
                pin(x, y, back(k) * (0.55 + 0.45 * z), clamp01((z - 0.02) / 0.2) * clamp01(k * 2) * fade);
            }

            // the mark: glides from the end of the road onto Dar es Salaam,
            // then stays on it as the world turns
            if (reduce || s >= GLIDE[0]) {
                const [dx, dy, dz] = at(...DAR);
                if (!reduce && s < GLIDE[1]) {
                    const k = smooth((s - GLIDE[0]) / (GLIDE[1] - GLIDE[0]));
                    const x = c - r + (dx - (c - r)) * k;
                    const y = c + (dy - c) * k - Math.sin(k * Math.PI) * 50;
                    badge(x, y, 1 - 0.38 * k, 1);
                } else if (dz > 0.03) {
                    badge(dx, dy, 0.62 * (0.5 + 0.5 * dz), clamp01((dz - 0.03) / 0.2) * fade);
                }
            }
        };

        const tick = () => {
            draw();
            if (visible && !reduce) frame = requestAnimationFrame(tick);
        };

        resize();
        draw();
        image.onload = draw;
        const onResize = () => {
            resize();
            draw();
        };
        window.addEventListener("resize", onResize);
        const observer =
            typeof IntersectionObserver !== "undefined"
                ? new IntersectionObserver(([entry]) => {
                      visible = entry.isIntersecting;
                      cancelAnimationFrame(frame);
                      if (visible) tick();
                  })
                : null;
        observer?.observe(canvas);
        return () => {
            cancelAnimationFrame(frame);
            observer?.disconnect();
            window.removeEventListener("resize", onResize);
        };
    }, [syncRef, clockRef, logo]);

    return <canvas ref={canvasRef} aria-hidden="true" className={`block aspect-square ${className}`} />;
}
