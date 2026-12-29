import { useEffect, useRef } from "react";
import { WORLD_DOTS } from "./worldDots";

const DEG = Math.PI / 180;
const TILT = -8 * DEG;
/* The mark rides the road until 6 s, then glides onto Dar es Salaam (6-8 s)
   and stays there, turning with the world. Nothing loops: the world keeps
   turning and the RAVU pins keep coming for as long as the page is open. */
const GLIDE = [6, 8];
/* Africa fills first, then the world speeds up a little to bring the other
   continents round. */
const AFRICA_UNTIL = 20;
const AFRICA_GAP = 0.18; // seconds between pins while Africa fills
const WORLD_GAP = 0.12; // and after

/* Which longitude faces the page at second s: 3.75°/s while the mark rides
   in, 3°/s while Africa fills, then easing up to 8°/s (a turn every 45 s). */
const centreAt = (s) => {
    if (s < 8) return 119.3 - 3.75 * s;
    if (s < 20) return 89.3 - 3 * (s - 8);
    if (s < 23) {
        const u = s - 20;
        return 53.3 - 3 * u - (5 / 6) * u * u;
    }
    return 36.8 - 8 * (s - 23);
};

const DAR = [39.3, -6.8];
const unit = (lon, lat) => [Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.cos(lat * DEG) * Math.sin(lon * DEG), Math.sin(lat * DEG)];
const dotOf = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/* Places for RAVU pins, with no names on the page: land dots picked so no
   two pins sit closer than 6° in Africa (about 60 places) or 8.5° elsewhere
   (about 140 more, every continent but Antarctica), so they never overlap.
   Africa comes first, each list nearest Dar es Salaam first; that is also
   the order they are added in. */
let PLACES = null;
const placesFor = () => {
    if (PLACES) return PLACES;
    const dar = unit(...DAR);
    const africa = [];
    const rest = [];
    for (let i = 0; i < WORLD_DOTS.length; i += 3) {
        const lon = WORLD_DOTS[i] / 10;
        const lat = WORLD_DOTS[i + 1] / 10;
        if (lat < -58) continue;
        const v = unit(lon, lat);
        (WORLD_DOTS[i + 2] ? africa : rest).push({ lon, lat, v, near: dotOf(v, dar), africa: !!WORLD_DOTS[i + 2] });
    }
    const byNear = (a, b) => b.near - a.near;
    const taken = [];
    const take = (list, gap) => {
        const limit = Math.cos(gap * DEG);
        for (const place of list.sort(byNear)) {
            if (place.near > Math.cos(5 * DEG)) continue; // the badge sits on Dar es Salaam
            if (taken.every((other) => dotOf(other.v, place.v) < limit)) taken.push(place);
        }
    };
    take(africa, 6);
    take(rest, 8.5);
    PLACES = taken;
    return PLACES;
};
/* With reduced motion: the world facing 80°E, with every pin on its front. */
const STILL_CENTRE = 80;

const smooth = (k) => k * k * (3 - 2 * k);
const back = (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const PIN = typeof Path2D !== "undefined" ? new Path2D("M20 49C20 49 4 31 4 20a16 16 0 0 1 32 0c0 11-16 29-16 29z") : null;
/* The pin is drawn once into a sprite (64 × 72 units, its tip at 32, 57)
   and stamped from there, so hundreds of pins stay cheap. */
const SPRITE = { w: 64, h: 72, tipX: 32, tipY: 57, res: 3 };

/**
 * A dotted world, half of it past the right edge of the page, for the About
 * "Where we're going" road. When the RAVU mark reaches the end of the road
 * it glides onto Dar es Salaam and stays there; small RAVU pins then pop up
 * across Africa, spreading out from Dar es Salaam, and then on the other
 * continents as the world turns them into view, until they cover every
 * continent. Nothing is taken away and nothing loops; on wide screens it
 * starts again only when the scroll road takes the mark back. It follows the
 * scroll road (`clockRef`), else the road's CSS animation (`syncRef`), which
 * plays once when the globe comes into view, else its own clock (phones).
 * Drawn on a canvas, only while on screen; with reduced motion it holds one
 * frame with every pin on the front of the world.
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
        const places = placesFor();
        const image = new Image();
        image.src = logo;
        /* What the globe is doing: idle (no mark yet), forward (the mark is
           on, pins keep coming) or rewind (scrolling back on wide screens:
           the pins leave, last first, the world turns back, and the mark
           glides back off; scrolling down again goes forward from there). */
        const st = { mode: "idle", s: 0, offset: 0, centre: centreAt(0), rewind: null, extra: 0 };
        /* The scroll's speed (px a second, down is +), smoothed. Once the pins are
           coming it sets the pace: scrolling down speeds the world and the pins up,
           scrolling up turns the world back and takes pins away, faster the faster
           the page moves; still, it goes on at its own gentle pace. */
        const OPEN = GLIDE[1] + 0.6; // the pins start here
        let scrollY = window.scrollY;
        let speed = 0;
        const paceOf = (dt) => {
            const y = window.scrollY;
            const raw = dt > 0 ? (y - scrollY) / dt : 0;
            scrollY = y;
            speed += (raw - speed) * Math.min(1, dt * 8);
            if (Math.abs(speed) < 5) speed = 0;
            return 1 + Math.max(-10, Math.min(9, speed / 150));
        };
        let shown = []; // [place, second it popped up], in the order added
        let leaving = []; // [place, real ms it started to go], shrinking away
        const taken = new Set();
        let lastAdd = -Infinity;
        let lastNow = performance.now();
        let size = 0;
        let frame = 0;
        let visible = false;
        let ownStart = null; // own clock: from when the globe first shows
        let cssBase = null; // the road's CSS clock, kept going after it ends
        const sprite = document.createElement("canvas");

        const drawSprite = () => {
            sprite.width = SPRITE.w * SPRITE.res;
            sprite.height = SPRITE.h * SPRITE.res;
            const g = sprite.getContext("2d");
            g.setTransform(SPRITE.res, 0, 0, SPRITE.res, 0, 0);
            g.translate(SPRITE.tipX - 20, SPRITE.tipY - 49);
            g.shadowColor = "rgba(11,16,41,0.3)";
            g.shadowBlur = 8 * SPRITE.res;
            g.shadowOffsetY = 6 * SPRITE.res;
            g.fillStyle = "#0b1029";
            g.fill(PIN);
            g.shadowColor = "transparent";
            g.strokeStyle = "#ffffff";
            g.lineWidth = 3;
            g.stroke(PIN);
            if (image.complete && image.naturalWidth) {
                g.save();
                g.beginPath();
                g.arc(20, 20, 11.8, 0, Math.PI * 2);
                g.clip();
                g.drawImage(image, 20 - 12, 20 - 12, 24, 24);
                g.restore();
            }
        };

        const resize = () => {
            const box = canvas.getBoundingClientRect();
            const ratio = Math.min(window.devicePixelRatio || 1, 2);
            size = box.width;
            canvas.width = Math.round(box.width * ratio);
            canvas.height = Math.round(box.width * ratio);
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        };

        /* Seconds since the mark set off, or null before it has. */
        const second = () => {
            const now = performance.now();
            const animation = syncRef?.current?.getAnimations?.()[0];
            if (animation && animation.playState !== "finished" && typeof animation.currentTime === "number") {
                cssBase = now - animation.currentTime;
                return animation.currentTime / 1000;
            }
            if (cssBase != null) return (now - cssBase) / 1000;
            return ownStart == null ? null : (now - ownStart) / 1000;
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

        /* A navy RAVU pin, its tip on (x, y). */
        const pin = (x, y, scale, alpha) => {
            if (alpha <= 0 || scale <= 0) return;
            const k = 0.62 * scale * Math.min(1, Math.max(0.5, size / 600));
            ctx.globalAlpha = alpha;
            ctx.drawImage(sprite, x - SPRITE.tipX * k, y - SPRITE.tipY * k, SPRITE.w * k, SPRITE.h * k);
            ctx.globalAlpha = 1;
        };

        /* The big RAVU pin the mark turns into on Dar es Salaam: `k` px per unit of
           the pin's drawing (its tip at x, y; its round head 29 units above, radius 16). */
        const bigPin = (x, y, k, alpha) => {
            if (alpha <= 0 || k <= 0) return;
            ctx.globalAlpha = alpha;
            ctx.drawImage(sprite, x - SPRITE.tipX * k, y - SPRITE.tipY * k, SPRITE.w * k, SPRITE.h * k);
            ctx.globalAlpha = 1;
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

        const clear = () => {
            st.mode = "idle";
            st.s = 0;
            st.offset = 0;
            st.rewind = null;
            st.extra = 0;
            shown = [];
            leaving = [];
            taken.clear();
            lastAdd = -Infinity;
        };
        const free = () => {
            const clock = clockRef?.current;
            if (clock?.busy) {
                clock.busy = false;
                clock.wake?.();
            }
        };

        /* Move the story on by one frame. */
        const step = () => {
            const real = performance.now();
            const dt = Math.min(0.1, (real - lastNow) / 1000);
            lastNow = real;
            const pace = paceOf(dt);
            const clock = clockRef?.current;
            if (!clock?.on) {
                // the road's CSS clock or our own, sped up or turned back by the scroll
                const src = second();
                if (src == null) clear();
                else {
                    st.mode = "forward";
                    if (src >= OPEN) {
                        st.extra += dt * (pace - 1);
                        st.extra = Math.max(st.extra, OPEN - src);
                    }
                    st.s = src + st.extra;
                }
                st.centre = centreAt(st.s);
                return;
            }
            if (clock.want === "globe") {
                if (st.mode === "idle") {
                    clear();
                    st.mode = "forward";
                    st.s = GLIDE[0];
                } else if (st.mode === "rewind") {
                    // forward again from where it is
                    st.mode = "forward";
                    st.offset = st.centre - centreAt(st.s);
                    st.rewind = null;
                } else if (st.s < OPEN) st.s += dt;
                else st.s = Math.max(OPEN, st.s + dt * pace);
                clock.busy = true;
                st.centre = centreAt(st.s) + st.offset;
                return;
            }
            if (st.mode === "idle") return;
            if (st.mode === "forward") {
                // start rewinding: pins first (with the world turning back
                // less than a turn to where it was at the landing), then the
                // mark's glide, backwards
                const home = centreAt(GLIDE[1]);
                const n = shown.length;
                st.mode = "rewind";
                lastAdd = -Infinity;
                st.rewind =
                    st.s > GLIDE[1]
                        ? { pins: true, t0: real, T: n < 8 ? 1 : 1.5 + Math.min(0.7, n / 300), c0: st.centre, to: st.centre + ((((home - st.centre) % 360) + 360) % 360), n }
                        : { pins: false };
            }
            const rw = st.rewind;
            if (rw.pins) {
                const p = clamp01((real - rw.t0) / 1000 / rw.T);
                const keep = rw.n - Math.floor(rw.n * p);
                while (shown.length > keep) {
                    const [place] = shown.pop();
                    taken.delete(place);
                    leaving.push([place, real]);
                }
                st.centre = rw.c0 + (rw.to - rw.c0) * smooth(p);
                if (p >= 1) {
                    rw.pins = false;
                    st.s = GLIDE[1];
                    st.offset = rw.to - centreAt(GLIDE[1]);
                }
                return;
            }
            st.s -= dt * 2.5;
            st.centre = centreAt(st.s) + st.offset;
            if (st.s <= GLIDE[0]) {
                clear();
                st.centre = centreAt(0);
                free();
            }
        };

        const draw = () => {
            if (!size) return;
            if (!reduce) step();
            const s = st.s;
            const centre = (reduce ? STILL_CENTRE : st.centre) * DEG;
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

            // RAVU pins: one more every fraction of a second, Africa first,
            // each as it turns onto the visible front of the world
            if (reduce) {
                if (!shown.length) shown = places.map((place) => [place, 0]);
            } else if (st.mode === "forward") {
                // turned back by the scroll: the pins added since go again, last first
                const real = performance.now();
                while (shown.length && shown[shown.length - 1][1] > s) {
                    const [place] = shown.pop();
                    taken.delete(place);
                    leaving.push([place, real]);
                }
                if (lastAdd > s) lastAdd = s;
                const gap = s < AFRICA_UNTIL ? AFRICA_GAP : WORLD_GAP;
                // scrolling fast, a few at a time
                let room = s >= OPEN ? Math.min(4, Math.floor((s - Math.max(lastAdd, OPEN - gap)) / gap)) : 0;
                const africaOnly = s < AFRICA_UNTIL;
                while (room > 0) {
                    room -= 1;
                    let added = false;
                    for (const place of places) {
                        if (taken.has(place)) continue;
                        if (africaOnly && !place.africa) break;
                        const [, , z, dl] = at(place.lon, place.lat);
                        const across = ((((dl / DEG) % 360) + 540) % 360) - 180;
                        if (z > 0.2 && across > -80 && across < -4) {
                            taken.add(place);
                            shown.push([place, s]);
                            added = true;
                            break;
                        }
                    }
                    lastAdd = s;
                    if (!added) break;
                }
            }
            // how many pins are up, for checking the page (written only when it changes)
            if (canvas.dataset.pins !== String(shown.length)) canvas.dataset.pins = String(shown.length);
            // pins on their way out shrink and fade in a quarter second
            const real = performance.now();
            leaving = leaving.filter(([, from]) => real - from < 250);
            const front = [];
            for (const [place, when] of shown) {
                const [x, y, z] = at(place.lon, place.lat);
                if (z > 0.02) front.push([x, y, z, reduce ? 1 : clamp01((s - when) / 0.5)]);
            }
            for (const [place, from] of leaving) {
                const [x, y, z] = at(place.lon, place.lat);
                if (z > 0.02) front.push([x, y, z, 1 - (real - from) / 250, true]);
            }
            front.sort((a, b) => a[1] - b[1]);
            for (const [x, y, z, k, out] of front) {
                const grow = out ? smooth(clamp01(k)) : back(k);
                pin(x, y, grow * (0.55 + 0.45 * z), clamp01((z - 0.02) / 0.2) * clamp01(k * 2));
            }

            // the mark: glides from the end of the road onto Dar es Salaam,
            // then stays on it as the world turns
            if (reduce || (st.mode !== "idle" && s >= GLIDE[0])) {
                const [dx, dy, dz] = at(...DAR);
                if (!reduce && s < GLIDE[1]) {
                    // from where the road fades out on the globe (wide
                    // screens), else from the globe's left edge
                    const from = (clockRef?.current?.on && clockRef.current.handoff) || { x: c - r, y: c };
                    const k = smooth((s - GLIDE[0]) / (GLIDE[1] - GLIDE[0]));
                    const x = from.x + (dx - from.x) * k;
                    const y = from.y + (dy - from.y) * k - Math.sin(k * Math.PI) * 40;
                    badge(x, y, 1 - 0.38 * k, 1);
                    if (clockRef?.current) clockRef.current.mark = null; // still landing
                } else if (dz > 0.03) {
                    // Landed: the round logo turns into a RAVU location pin on Dar es
                    // Salaam (rising to the pin's head and shrinking into it as the pin
                    // grows under it), and stays a pin as the world turns. Tied to the
                    // story's clock, so scrolling back turns it into the logo again.
                    const depth = 0.5 + 0.5 * dz;
                    const scale = 0.62 * depth;
                    const k = 1.3 * Math.min(1, Math.max(0.5, size / 600)) * depth;
                    const fade = clamp01((dz - 0.03) / 0.2);
                    const p = reduce ? 1 : smooth(clamp01((s - GLIDE[1]) / 0.6));
                    // Where the pin stands, for the road on to the footer (AboutFooterRoad),
                    // which takes it off the globe once the visitor scrolls on.
                    if (clockRef?.current) clockRef.current.mark = { x: dx, y: dy, r: 16 * k, k };
                    if (!clockRef?.current?.hideMark) {
                        bigPin(dx, dy, k * (0.6 + 0.4 * p), p * fade);
                        if (p < 1) badge(dx, dy - 29 * k * p, scale + ((16 * k * 0.95) / 30 - scale) * p, (1 - p) * fade);
                    }
                }
            }
        };

        const tick = () => {
            draw();
            if (visible && !reduce) frame = requestAnimationFrame(tick);
        };

        resize();
        drawSprite();
        draw();
        image.onload = () => {
            drawSprite();
            draw();
        };
        const onResize = () => {
            resize();
            draw();
        };
        window.addEventListener("resize", onResize);
        const observer =
            typeof IntersectionObserver !== "undefined"
                ? new IntersectionObserver(([entry]) => {
                      visible = entry.isIntersecting;
                      // scrolled well away mid-rewind: finish it at once
                      if (!visible && clockRef?.current?.on && clockRef.current.want !== "globe" && st.mode !== "idle") {
                          clear();
                          free();
                      }
                      if (visible && ownStart == null) {
                          // the road plays once, from when the world first shows
                          ownStart = performance.now();
                          canvas.closest(".ravu-road--globe")?.classList.add("is-playing");
                      }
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
