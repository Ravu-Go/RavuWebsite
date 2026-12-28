import { useEffect, useRef } from "react";
import { WORLD_DOTS } from "./worldDots";

const DEG = Math.PI / 180;
const TILT = -14 * DEG;
/* One loop of the road and the globe, in ms (the road's CSS uses the same). */
const LOOP_MS = 16000;
/* The world turns once per loop, eastward (land moves right): quickly while
   the mark is on the road, then slowly (120° over the last 60%) while the
   pin is on it, with no change of speed you can see. At ARRIVE the mark
   reaches the end of the road and the globe faces 114°E, so Dar es Salaam
   is just inside the left edge, the half that is on the page. */
const ARRIVE = 0.4;
const FACE_AT_ARRIVE = 114;
const SLOW = 120 / (1 - ARRIVE); // degrees per loop while the pin is on it
const centreAt = (t) => {
    if (t >= ARRIVE) return FACE_AT_ARRIVE - SLOW * (t - ARRIVE);
    // 240° over the road part, starting and ending at the slow speed
    const u = t / ARRIVE;
    const v = -SLOW * ARRIVE;
    const h00 = 2 * u ** 3 - 3 * u ** 2 + 1;
    const h10 = u ** 3 - 2 * u ** 2 + u;
    const h11 = u ** 3 - u ** 2;
    return FACE_AT_ARRIVE + 240 * h00 + v * h10 + v * h11;
};

/* Where the RAVU pin goes after Dar es Salaam: unnamed places, each just
   coming round the left edge as the pin hops there, so RAVU spreads out
   from Dar es Salaam across Africa and on round the world. */
const PLACES = [
    [39.28, -6.8],
    [28.0, -26.2],
    [-3.7, 40.4],
    [-17.4, 14.7],
    [-46.6, -23.5],
].map(([lon, lat]) => [lon * DEG, lat * DEG]);
const GLIDE = [ARRIVE, ARRIVE + 0.05]; // from the road onto Dar es Salaam
const FIRST_HOP = 0.52;
const HOP = 0.06; // moving
const REST = 0.05; // waiting on a place
const FADE = [0.95, 0.99];
/* With reduced motion: the pin resting on its second place. */
const STILL = FIRST_HOP + HOP + REST / 2;

const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/**
 * A dotted world, half of it past the right edge of the page, that turns
 * once per loop. When the RAVU mark on the road reaches it, a map pin with
 * the RAVU logo glides onto Dar es Salaam, then hops slowly from place to
 * place, leaving a small RAVU pin on each; the pins ride the world round
 * and off the page. It follows the road's CSS animation (`syncRef`) so the
 * two stay in step; without one (phones) it keeps its own clock. Drawn on a
 * canvas, only while on screen; with reduced motion it holds one frame.
 */
export default function WorldGlobe({ syncRef, logo, className = "" }) {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        const ctx = canvas.getContext("2d");
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        const points = [];
        for (let i = 0; i < WORLD_DOTS.length; i += 3) {
            points.push([(WORLD_DOTS[i] / 10) * DEG, (WORLD_DOTS[i + 1] / 10) * DEG, WORLD_DOTS[i + 2]]);
        }
        const image = new Image();
        image.src = logo;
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

        const loopTime = () => {
            if (reduce) return STILL;
            const animation = syncRef?.current?.getAnimations?.()[0];
            const time = animation && typeof animation.currentTime === "number" ? animation.currentTime : performance.now() - start;
            return (time % LOOP_MS) / LOOP_MS;
        };

        const project = (lon, lat, centre) => {
            const dl = lon - centre;
            const x = Math.cos(lat) * Math.sin(dl);
            const y0 = Math.sin(lat);
            const z0 = Math.cos(lat) * Math.cos(dl);
            return [x, y0 * Math.cos(TILT) - z0 * Math.sin(TILT), y0 * Math.sin(TILT) + z0 * Math.cos(TILT)];
        };

        /* A map pin whose tip is at (x, y), with the RAVU logo in its head. */
        const pin = (x, y, scale, alpha) => {
            const head = 19 * scale * (size / 480);
            const tall = head * 2.45;
            const cy = y - tall + head;
            ctx.save();
            ctx.globalAlpha = alpha;
            // a soft shadow where the pin meets the world
            ctx.fillStyle = "rgba(15,23,42,0.16)";
            ctx.beginPath();
            ctx.ellipse(x, y, head * 0.55, head * 0.2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowColor = "rgba(29,78,216,0.35)";
            ctx.shadowBlur = head * 0.9;
            ctx.shadowOffsetY = head * 0.15;
            ctx.fillStyle = "#1d4ed8";
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.bezierCurveTo(x - head * 0.35, y - (tall - head) * 0.45, x - head, cy + head * 0.55, x - head, cy);
            ctx.arc(x, cy, head, Math.PI, 0);
            ctx.bezierCurveTo(x + head, cy + head * 0.55, x + head * 0.35, y - (tall - head) * 0.45, x, y);
            ctx.fill();
            ctx.shadowColor = "transparent";
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(x, cy, head * 0.8, 0, Math.PI * 2);
            ctx.fill();
            if (image.complete && image.naturalWidth) {
                ctx.beginPath();
                ctx.arc(x, cy, head * 0.68, 0, Math.PI * 2);
                ctx.clip();
                ctx.drawImage(image, x - head * 0.7, cy - head * 0.7, head * 1.4, head * 1.4);
            }
            ctx.restore();
        };

        const draw = () => {
            if (!size) return;
            const t = loopTime();
            const centre = centreAt(t) * DEG;
            const r = size * 0.42;
            const c = size / 2;
            const glow = t >= ARRIVE && t < ARRIVE + 0.12 ? Math.sin(((t - ARRIVE) / 0.12) * Math.PI) : 0;
            const at = (lon, lat) => {
                const [x, y, z] = project(lon, lat, centre);
                return [c + x * r, c - y * r, z];
            };
            ctx.clearRect(0, 0, size, size);

            // soft pale-blue halo, a little stronger as the mark arrives
            const halo = ctx.createRadialGradient(c, c, r * 0.9, c, c, r * 1.18);
            halo.addColorStop(0, `rgba(29,78,216,${0.08 + glow * 0.1})`);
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

            // land dots: Africa in RAVU blue and a little larger, the rest
            // grey; all fade towards the edge of the globe
            const dot = Math.max(0.9, r / 120);
            for (const [lon, lat, region] of points) {
                const [x, y, z] = project(lon, lat, centre);
                if (z <= 0.02) continue;
                ctx.globalAlpha = 0.25 + 0.75 * z;
                ctx.fillStyle = region ? "#1d4ed8" : "#94a3b8";
                ctx.beginPath();
                ctx.arc(c + x * r, c - y * r, dot * (region ? 1.25 : 1) * (0.6 + 0.4 * z), 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;

            if (t < ARRIVE) return;
            const fade = 1 - clamp01((t - FADE[0]) / (FADE[1] - FADE[0]));

            // which place the pin is on, or between
            const hops = PLACES.length - 1;
            let from = 0;
            let p = 1;
            for (let i = 1; i <= hops; i += 1) {
                const begin = FIRST_HOP + (i - 1) * (HOP + REST);
                if (t >= begin) {
                    from = i - 1;
                    p = clamp01((t - begin) / HOP);
                }
            }
            const settled = p >= 1 ? from + (t >= FIRST_HOP ? 1 : 0) : from;

            // small pins left on the places already visited
            const left = p >= 1 ? settled : from + 1;
            for (let i = 0; i < left; i += 1) {
                const [x, y, z] = at(...PLACES[i]);
                if (z > 0.08) pin(x, y, 0.58 * (0.75 + 0.25 * z), fade * Math.min(1, z * 3));
            }

            // the travelling pin: glides from the road onto Dar es Salaam,
            // then hops along a gentle arc, lifting a little on the way
            let x;
            let y;
            let z;
            let lift = 0;
            if (t < GLIDE[1]) {
                const g = ease(clamp01((t - GLIDE[0]) / (GLIDE[1] - GLIDE[0])));
                const [dx, dy, dz] = at(...PLACES[0]);
                x = c - r + (dx - (c - r)) * g;
                y = c + (dy - c) * g;
                z = dz;
                lift = Math.sin(g * Math.PI) * 0.4;
            } else if (p >= 1) {
                [x, y, z] = at(...PLACES[settled]);
            } else {
                const e = ease(p);
                const [ax, ay, az] = at(...PLACES[from]);
                const [bx, by, bz] = at(...PLACES[from + 1]);
                x = ax + (bx - ax) * e;
                y = ay + (by - ay) * e - Math.sin(e * Math.PI) * r * 0.16;
                z = az + (bz - az) * e;
                lift = Math.sin(e * Math.PI);
            }
            if (z > 0.02) pin(x, y, (0.8 + 0.2 * z) * (1 + lift * 0.12), fade * Math.min(1, z * 4));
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
    }, [syncRef, logo]);

    return <canvas ref={canvasRef} aria-hidden="true" className={`block aspect-square ${className}`} />;
}
