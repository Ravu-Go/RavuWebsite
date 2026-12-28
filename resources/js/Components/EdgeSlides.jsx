import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "framer-motion";
import { iconFor } from "../content/icons";
import { useUiText } from "../content/uiText";

/* A row of photos with the chosen one in the middle; the one before bleeds off
   the left edge of the page and the next one off the right edge, both tilted.
   The row slides along every few seconds while on screen and loops without a
   jump: the photos are repeated three times and the row snaps back to the
   middle copy after each slide. Tapping a word or a side photo jumps to it,
   then the row waits a while. With reduced motion nothing moves on its own.
   The section around it must clip sideways (overflow-x-clip).

   slides: [{ key, image, alt, title, icon, description, helpers }]
   tag: words on the chosen photo; leave out to show the chosen slide's name.
   wordsOver: on desktop, the words sit over the photo (else in a row above).
   card: show the white card with the description and "Who helps".
   words: show the words at all (when off, only tapping a side photo moves it). */
const SPOTS = [
    [14, 22],
    [31, 12],
    [50, 8],
    [69, 12],
    [86, 22],
];
const STEP_MS = 5000;
const HOLD_MS = 8000;
const SLIDE_MS = 1300;
const GAP = 20;
const PHONE_MAX = 760;

export default function EdgeSlides({ slides, tag, wordsOver = false, card = false, words: showWords = true }) {
    const t = useUiText();
    const count = slides.length;
    const [pos, setPos] = useState(count); // index in the tripled row
    const [instant, setInstant] = useState(true);
    const [size, setSize] = useState({ stage: 0, slide: 0, phone: false });
    const holdUntil = useRef(0);
    const stageRef = useRef(null);
    const rowRef = useRef(null);
    const inView = useInView(stageRef, { amount: 0.3 });
    const reduceMotion = useReducedMotion();

    useLayoutEffect(() => {
        const stage = stageRef.current;
        if (!stage) return undefined;
        const measure = () => {
            const width = stage.clientWidth;
            const phone = window.innerWidth < PHONE_MAX;
            setInstant(true);
            setSize({ stage: width, slide: phone ? width - 72 : Math.round(width * 0.72), phone });
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(stage);
        return () => observer.disconnect();
    }, []);

    // Turn transitions back on one frame after an instant move.
    useEffect(() => {
        if (!instant) return undefined;
        const frame = requestAnimationFrame(() => requestAnimationFrame(() => setInstant(false)));
        return () => cancelAnimationFrame(frame);
    }, [instant]);

    // After sliding onto a copy at either end, snap back to the middle copy.
    useEffect(() => {
        if (count < 2 || (pos >= count && pos < 2 * count)) return undefined;
        const timer = setTimeout(() => {
            setInstant(true);
            setPos(count + (((pos % count) + count) % count));
        }, reduceMotion ? 0 : SLIDE_MS + 100);
        return () => clearTimeout(timer);
    }, [pos, count, reduceMotion]);

    useEffect(() => {
        if (!inView || reduceMotion || count < 2) return undefined;
        const timer = setInterval(() => {
            if (Date.now() < holdUntil.current) return;
            setPos((current) => current + 1);
        }, STEP_MS);
        return () => clearInterval(timer);
    }, [inView, reduceMotion, count]);

    const goTo = useCallback((next) => {
        holdUntil.current = Date.now() + HOLD_MS;
        setPos(next);
    }, []);

    const active = count ? ((pos % count) + count) % count : 0;
    const over = wordsOver && !size.phone;

    // Keep the chosen word in view in the row of words, scrolling only the row.
    useEffect(() => {
        const row = rowRef.current;
        const word = row?.children[active];
        if (!row || !word || row.scrollWidth <= row.clientWidth) return;
        const left = word.offsetLeft - (row.clientWidth - word.offsetWidth) / 2;
        row.scrollTo({ left, behavior: reduceMotion ? "auto" : "smooth" });
    }, [active, over, reduceMotion]);

    if (!count) return null;
    const activeSlide = slides[active];
    const ActiveIcon = iconFor(activeSlide.icon);
    const offset = Math.round((size.stage - size.slide) / 2);
    const noMotion = instant || reduceMotion;
    const row = [...slides, ...slides, ...slides];

    const words = slides.map((slide, index) => {
        const Icon = iconFor(slide.icon);
        const on = index === active;
        const [x, y] = SPOTS[index % SPOTS.length];
        return (
            <button
                key={slide.key}
                type="button"
                aria-pressed={on}
                onClick={() => goTo(count + index)}
                className={`ravu-slides-word ${on ? "is-on" : ""}`}
                style={over ? { left: `${x}%`, top: `${y}%` } : undefined}
            >
                <span className="ravu-slides-word-icon" aria-hidden="true">
                    <Icon />
                </span>
                {slide.title}
            </button>
        );
    });

    const details = card && (
        <div aria-live="polite" className="ravu-slides-card">
            <div key={active} className="ravu-slides-detail">
                <div className="flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#1d4ed8] text-white">
                        <ActiveIcon aria-hidden="true" className="size-5" />
                    </span>
                    <h3 className="text-[22px] font-semibold tracking-[-0.02em] text-slate-950">{activeSlide.title}</h3>
                </div>
                {activeSlide.description && (
                    <p className="mt-2.5 text-base leading-[1.45] text-slate-700">{activeSlide.description}</p>
                )}
                {activeSlide.helpers && (
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
                        <strong className="font-semibold text-slate-900">{t.whoHelps}</strong> {activeSlide.helpers}
                    </p>
                )}
                <div className="ravu-slides-bar" aria-hidden="true">
                    {slides.map((slide, index) => (
                        <span key={slide.key} className={index < active ? "is-done" : index === active ? "is-now" : ""}>
                            {index === active && <i />}
                        </span>
                    ))}
                </div>
            </div>
        </div>
    );

    return (
        <>
            {!over && showWords && (
                <div
                    ref={rowRef}
                    role="group"
                    aria-label={t.exploreWays}
                    className={`ravu-slides-row ${wordsOver ? "" : "is-centred"}`}
                >
                    {words}
                </div>
            )}

            <div
                ref={stageRef}
                className={`ravu-slides ${noMotion ? "is-instant" : ""}`}
                style={{ "--sw": `${size.slide}px`, "--ox": `${offset}px` }}
            >
                <div
                    className="ravu-slides-track"
                    style={{ transform: `translate3d(${offset - pos * (size.slide + GAP)}px,0,0)` }}
                >
                    {row.map((slide, index) => {
                        const state =
                            index === pos
                                ? "is-on"
                                : index === pos + 1
                                  ? "is-next"
                                  : index === pos - 1
                                    ? "is-prev"
                                    : index < pos - 1
                                      ? "is-gone"
                                      : "";
                        const side = state === "is-next" || state === "is-prev";
                        const Icon = iconFor(slide.icon);
                        return (
                            <div
                                key={index}
                                aria-hidden="true"
                                className={`ravu-slide ${state}`}
                                onClick={side ? () => goTo(index) : undefined}
                            >
                                <img src={slide.image} alt="" loading="lazy" decoding="async" />
                                <span className="ravu-slide-peek">
                                    <i>
                                        <Icon />
                                    </i>
                                    {t.next}: {slide.title}
                                </span>
                                <span className={`ravu-slide-tag ${tag ? "" : "is-name"}`}>{tag || slide.title}</span>
                            </div>
                        );
                    })}
                </div>
                {over && showWords && (
                    <div className="ravu-slides-over">
                        <div role="group" aria-label={t.exploreWays}>
                            {words}
                        </div>
                        {details}
                    </div>
                )}
            </div>

            {!over && details}
        </>
    );
}
