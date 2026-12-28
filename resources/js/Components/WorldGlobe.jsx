import { useEffect, useRef } from "react";
import { WORLD_DOTS } from "./worldDots";

/* Where the globe faces when the road arrives: Tanzania, a little tilted. */
const ARRIVE_LON = 36;
const TILT = (-8 * Math.PI) / 180;
const DAR = [39.28, -6.8];
const LOOP_MS = 10000;
/* Part of the 10 s road loop when the RAVU mark has reached the world. */
const ARRIVE_FROM = 0.8;
const ARRIVE_TO = 0.97;

/**
 * A dotted world that turns once per road loop and faces Tanzania while the
 * RAVU mark on the road has arrived; then it glows and Dar es Salaam pulses.
 * It follows the road's own CSS animation (`syncRef`), so the two stay in
 * step; without one (phones) it keeps its own 10 s clock. Drawn on a canvas;
 * it stops drawing off screen, and with reduced motion it shows the arrival.
 */
export default function WorldGlobe({ syncRef, className = "" }) {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        const ctx = canvas.getContext("2d");
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        const points = [];
        for (let i = 0; i < WORLD_DOTS.length; i += 3) {
            const lon = (WORLD_DOTS[i] / 10) * (Math.PI / 180);
            const lat = (WORLD_DOTS[i + 1] / 10) * (Math.PI / 180);
            points.push([lon, lat, WORLD_DOTS[i + 2]]);
        }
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
            if (reduce) return (ARRIVE_FROM + ARRIVE_TO) / 2;
            const animation = syncRef?.current?.getAnimations?.()[0];
            const time = animation && typeof animation.currentTime === "number" ? animation.currentTime : performance.now() - start;
            return (time % LOOP_MS) / LOOP_MS;
        };

        const project = (lon, lat, centre) => {
            const dl = lon - centre;
            const x = Math.cos(lat) * Math.sin(dl);
            const y0 = Math.sin(lat);
            const z0 = Math.cos(lat) * Math.cos(dl);
            // tilt around the x axis
            const y = y0 * Math.cos(TILT) - z0 * Math.sin(TILT);
            const z = y0 * Math.sin(TILT) + z0 * Math.cos(TILT);
            return [x, y, z];
        };

        const draw = () => {
            if (!size) return;
            const t = loopTime();
            const mid = (ARRIVE_FROM + ARRIVE_TO) / 2;
            const centre = ((ARRIVE_LON - 360 * (t - mid)) * Math.PI) / 180;
            const arrived = t >= ARRIVE_FROM && t <= ARRIVE_TO;
            const glow = arrived ? Math.min(1, (t - ARRIVE_FROM) / 0.04, (ARRIVE_TO - t) / 0.04) : 0;
            const r = size * 0.42;
            const c = size / 2;
            ctx.clearRect(0, 0, size, size);

            // halo, stronger on arrival
            const halo = ctx.createRadialGradient(c, c, r * 0.95, c, c, r * 1.16);
            halo.addColorStop(0, `rgba(29,78,216,${0.1 + glow * 0.2})`);
            halo.addColorStop(1, "rgba(29,78,216,0)");
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(c, c, r * 1.18, 0, Math.PI * 2);
            ctx.fill();

            // the sea
            const sea = ctx.createRadialGradient(c - r * 0.35, c - r * 0.4, r * 0.1, c, c, r);
            sea.addColorStop(0, "#4f7bf7");
            sea.addColorStop(0.6, "#1d4ed8");
            sea.addColorStop(1, "#14349e");
            ctx.fillStyle = sea;
            ctx.beginPath();
            ctx.arc(c, c, r, 0, Math.PI * 2);
            ctx.fill();

            // land dots, fading towards the rim
            const dot = Math.max(1, r / 105);
            for (const [lon, lat, home] of points) {
                const [x, y, z] = project(lon, lat, centre);
                if (z <= 0.02) continue;
                const px = c + x * r;
                const py = c - y * r;
                if (home) {
                    ctx.fillStyle = `rgba(255,255,255,${0.9 + glow * 0.1})`;
                } else {
                    ctx.fillStyle = `rgba(214,226,255,${0.3 + z * 0.65})`;
                }
                ctx.beginPath();
                ctx.arc(px, py, dot * (home ? 1.25 + glow * 0.25 : 0.55 + z * 0.5), 0, Math.PI * 2);
                ctx.fill();
            }

            // Dar es Salaam: a dot that pulses once the mark arrives
            const [dx, dy, dz] = project((DAR[0] * Math.PI) / 180, (DAR[1] * Math.PI) / 180, centre);
            if (dz > 0.05) {
                const px = c + dx * r;
                const py = c - dy * r;
                if (glow > 0) {
                    const phase = reduce ? 0.5 : ((t - ARRIVE_FROM) / 0.08) % 1;
                    ctx.strokeStyle = `rgba(255,255,255,${(1 - phase) * 0.9 * glow})`;
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(px, py, dot * 2 + phase * r * 0.14, 0, Math.PI * 2);
                    ctx.stroke();
                }
                ctx.fillStyle = "#ffffff";
                ctx.beginPath();
                ctx.arc(px, py, dot * 2.1, 0, Math.PI * 2);
                ctx.fill();
            }

            // light from the top left, shade to the bottom right
            const shade = ctx.createRadialGradient(c - r * 0.3, c - r * 0.35, r * 0.2, c, c, r * 1.05);
            shade.addColorStop(0, "rgba(255,255,255,0.10)");
            shade.addColorStop(0.6, "rgba(0,0,0,0)");
            shade.addColorStop(1, "rgba(2,8,40,0.28)");
            ctx.fillStyle = shade;
            ctx.beginPath();
            ctx.arc(c, c, r, 0, Math.PI * 2);
            ctx.fill();
        };

        const tick = () => {
            draw();
            if (visible && !reduce) frame = requestAnimationFrame(tick);
        };

        resize();
        draw();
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
    }, [syncRef]);

    return <canvas ref={canvasRef} aria-hidden="true" className={`block aspect-square ${className}`} />;
}
