import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import logoImg from "../../imgs/Logo.png";

/**
 * The sign-in page's navy panel: a winding road with four stops
 * (Start, Email, Password, Portal). The RAVU logo drives to the stop
 * the form has reached, the road fills blue behind it and a soft glow
 * follows. `stage` is 0 to 3.
 *
 * The road is drawn in the panel's own pixels (no stretching), from a
 * shape given in 0 to 1 units, so it keeps its line widths at any size.
 * Phones get a flatter road for the short band above the form.
 */

// Each road: [x, y] pairs in 0..1 of the panel, as a cubic path:
// start, then (c1, c2, end), then (s2, end) for each smooth segment.
const ROADS = {
    tall: {
        start: [-0.04, 0.82],
        first: [[0.27, 0.82], [0.2, 0.62], [0.5, 0.62]],
        smooth: [
            [[0.78, 0.42], [0.55, 0.34]],
            [[0.63, 0.19], [0.88, 0.2]],
        ],
    },
    band: {
        start: [-0.04, 0.84],
        first: [[0.22, 0.84], [0.22, 0.52], [0.48, 0.52]],
        smooth: [
            [[0.66, 0.22], [0.9, 0.26]],
        ],
    },
};

// Where each stop sits along the road, as a share of its length.
// Four stops use these; any other number is spread evenly.
const MARKS = [0.1, 0.42, 0.7, 1];
const marksFor = (count) => (count === 4 ? MARKS : Array.from({ length: count }, (_, i) => 0.1 + (0.9 * i) / (count - 1)));

function roadPath(shape, w, h) {
    const p = ([x, y]) => `${(x * w).toFixed(1)} ${(y * h).toFixed(1)}`;
    let d = `M ${p(shape.start)} C ${shape.first.map(p).join(", ")}`;
    for (const [c2, end] of shape.smooth) d += ` S ${p(c2)}, ${p(end)}`;
    return d;
}

const ease = (t) => 1 - Math.pow(1 - t, 3);

export default function SignInRoad({ stage = 0, heading, labels, tags }) {
    const reduceMotion = useReducedMotion();
    const box = useRef(null);
    const road = useRef(null);
    const fill = useRef(null);
    const car = useRef(null);
    const glow = useRef(null);
    const marks = marksFor(labels.length);
    const shown = useRef(marks[0]);
    const [size, setSize] = useState({ w: 0, h: 0 });
    const [stops, setStops] = useState([]);

    useLayoutEffect(() => {
        const el = box.current;
        if (!el) return undefined;
        const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const shape = size.w >= 640 && size.h >= 520 ? ROADS.tall : ROADS.band;
    const d = size.w ? roadPath(shape, size.w, size.h) : "";

    // Put the logo, the blue fill and the glow at a share t of the road.
    const draw = (t) => {
        const path = road.current;
        if (!path) return;
        const length = path.getTotalLength();
        const point = path.getPointAtLength(length * t);
        if (car.current) car.current.style.transform = `translate(${point.x}px, ${point.y}px)`;
        if (glow.current) glow.current.style.transform = `translate(${point.x}px, ${point.y}px)`;
        if (fill.current) {
            fill.current.style.strokeDasharray = `${length}`;
            fill.current.style.strokeDashoffset = `${length * (1 - t)}`;
        }
    };

    // Stop positions follow the road whenever the panel changes size.
    useLayoutEffect(() => {
        const path = road.current;
        if (!path || !d) return;
        const length = path.getTotalLength();
        setStops(marks.map((m) => path.getPointAtLength(length * m)));
        draw(shown.current);
    }, [d, labels.length]);

    // Drive to the stop for the current stage.
    useEffect(() => {
        const target = marks[Math.max(0, Math.min(marks.length - 1, stage))];
        const from = shown.current;
        if (reduceMotion || from === target || !road.current) {
            shown.current = target;
            draw(target);
            return undefined;
        }
        const duration = 450 + Math.abs(target - from) * 900;
        const started = performance.now();
        let frame;
        const step = (now) => {
            const k = Math.min(1, (now - started) / duration);
            shown.current = from + (target - from) * ease(k);
            draw(shown.current);
            if (k < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
    }, [stage, reduceMotion, d]);

    const tall = shape === ROADS.tall;

    return (
        <div
            ref={box}
            className="relative h-full min-h-[270px] overflow-hidden bg-[#070D2B] text-white"
            aria-hidden="true"
        >
            <div
                ref={glow}
                className="pointer-events-none absolute top-0 left-0 -mt-[200px] -ml-[200px] h-[400px] w-[400px] rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.38),transparent_65%)] lg:-mt-[260px] lg:-ml-[260px] lg:h-[520px] lg:w-[520px]"
            />

            {d && (
                <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${size.w} ${size.h}`}>
                    <path ref={road} d={d} fill="none" stroke="#18213F" strokeWidth={tall ? 28 : 20} strokeLinecap="round" />
                    <path
                        d={d}
                        fill="none"
                        stroke="#34406A"
                        strokeWidth="2"
                        strokeDasharray="10 12"
                        className="ravu-road-dash"
                    />
                    <path ref={fill} d={d} fill="none" stroke="#2563EB" strokeWidth={tall ? 28 : 20} strokeLinecap="round" />
                    {stops.map((point, i) => {
                        const reached = i <= stage;
                        const last = i === stops.length - 1;
                        return (
                            <g key={i}>
                                <circle
                                    cx={point.x}
                                    cy={point.y}
                                    r={tall ? 9 : 7}
                                    fill={reached ? "#1D4ED8" : "#070D2B"}
                                    stroke={reached ? "#60A5FA" : "#4B5677"}
                                    strokeWidth="3"
                                    className="transition-[fill,stroke] duration-500"
                                />
                                <text
                                    x={last ? point.x - 14 : point.x + (tall ? 32 : 26)}
                                    y={point.y - (tall ? 16 : 13)}
                                    textAnchor={last ? "end" : "start"}
                                    fill={reached ? "#FFFFFF" : "#8E99B8"}
                                    fontSize={tall ? 14 : 12}
                                    fontWeight="600"
                                    className="transition-[fill] duration-500"
                                >
                                    {labels[i]}
                                </text>
                            </g>
                        );
                    })}
                </svg>
            )}

            {d && (
                <div
                    ref={car}
                    className={`absolute top-0 left-0 z-10 will-change-transform ${tall ? "-mt-6 -ml-6" : "-mt-5 -ml-5"}`}
                >
                    <div
                        key={stage}
                        className={`grid place-items-center rounded-full bg-white shadow-[0_0_0_6px_rgba(37,99,235,0.35),0_10px_30px_rgba(0,0,0,0.55)] ${tall ? "h-12 w-12" : "h-10 w-10"} ${reduceMotion ? "" : "ravu-road-bump"}`}
                    >
                        <img src={logoImg} alt="" className={tall ? "h-8 w-8" : "h-7 w-7"} />
                    </div>
                </div>
            )}

            <div className="relative z-10 px-6 pt-6 sm:px-8 lg:px-14 lg:pt-14 xl:px-16">
                <p className="max-w-md text-[26px] leading-[1.1] font-semibold tracking-[-0.035em] text-balance sm:text-3xl lg:text-5xl">
                    {heading}
                </p>
            </div>

            {tags?.length > 0 && (
                <div className="absolute right-6 bottom-8 left-6 z-10 hidden flex-wrap gap-2 lg:right-14 lg:left-14 lg:flex xl:left-16">
                    {tags.map((tag, i) => (
                        <span
                            key={tag}
                            style={{ animationDelay: `${i * 0.5}s` }}
                            className="ravu-road-tag rounded-full border border-white/20 px-3 py-1.5 text-[13px] font-medium text-slate-300"
                        >
                            {tag}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
