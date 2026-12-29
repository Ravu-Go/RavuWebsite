import { AlertCircle, Check } from "lucide-react";
import { useEffect, useRef } from "react";
import InfoTip from "../InfoTip";

/* Pieces shared by the sign-in, sign-up and reset cards. */

export const EMAIL_LOOKS_RIGHT = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;

const inputBase =
    "w-full rounded-xl border bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-400 transition-[border-color,box-shadow] duration-200 focus:outline-none focus:ring-4";
export const inputClass = `${inputBase} border-slate-300 focus:border-[#2563EB] focus:ring-[#2563EB]/15`;
export const inputOk = `${inputBase} pr-12 border-emerald-500 focus:border-emerald-500 focus:ring-emerald-500/15`;
export const inputBad = `${inputBase} border-rose-400 focus:border-rose-500 focus:ring-rose-500/15`;

export const primaryButton =
    "inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-3 text-base font-semibold text-white transition-[background-color,transform] duration-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#040D35] disabled:cursor-wait";
export const buttonOn = "bg-[#040D35] hover:bg-[#1D4ED8]";
export const buttonOff = "bg-slate-400 hover:bg-slate-500";

export const textButton =
    "cursor-pointer rounded-sm text-[15px] font-semibold text-slate-800 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-[#040D35] hover:decoration-[#040D35] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35] disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline";

export const blueLink =
    "cursor-pointer rounded-sm font-semibold text-[#1D4ED8] underline decoration-[#1D4ED8]/30 underline-offset-4 hover:decoration-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35]";

export const choiceButton =
    "flex w-full cursor-pointer items-center justify-center gap-3 rounded-full border border-slate-300 bg-white px-6 py-3 text-base font-semibold text-slate-900 transition-[border-color,background-color,transform] duration-200 hover:-translate-y-px hover:border-slate-400 hover:bg-slate-50 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#040D35]";

/* Kiswahili for the messages the server sends in English. */
const SW_MESSAGES = [
    [/^These credentials do not match our records\.$/, () => "Barua pepe au nenosiri si sahihi."],
    [/^Too many sign-in attempts\. Please wait (\d+) seconds and try again\.$/, (m) => `Umejaribu kuingia mara nyingi. Subiri sekunde ${m[1]} kisha ujaribu tena.`],
    [/^This account is not active\. Contact RAVU support\.$/, () => "Akaunti hii haitumiki. Wasiliana na msaada wa RAVU."],
    [/^This account does not have RAVU Partner Portal access\.$/, () => "Akaunti hii haina ruhusa ya Lango la Washirika la RAVU."],
    [/^We have emailed your password reset link\.$/, () => "Tumekutumia kiungo cha kubadilisha nenosiri kwa barua pepe."],
    [/^We can't find a user with that email address\.$/, () => "Hatukupata akaunti yenye barua pepe hiyo."],
    [/^Please wait before retrying\.$/, () => "Subiri kidogo kabla ya kujaribu tena."],
    [/^Your password has been reset\.$/, () => "Nenosiri lako limebadilishwa."],
];

export function localise(message, locale) {
    if (!message || locale !== "sw") return message;
    for (const [pattern, say] of SW_MESSAGES) {
        const match = message.match(pattern);
        if (match) return say(match);
    }
    return message;
}

/* Shake a box again each time `count` goes up, without remounting it (focus stays put). */
export function useShake(count) {
    const box = useRef(null);
    useEffect(() => {
        const el = box.current;
        if (!count || !el) return;
        el.classList.remove("ravu-shake");
        void el.offsetWidth;
        el.classList.add("ravu-shake");
    }, [count]);
    return box;
}

export function LoadingDots({ label }) {
    return (
        <span className="flex items-center gap-1.5" role="status" aria-label={label}>
            {[0, 1, 2].map((i) => (
                <i key={i} style={{ animationDelay: `${i * 0.15}s` }} className="ravu-dot block h-[7px] w-[7px] rounded-full bg-white" />
            ))}
        </span>
    );
}

export function OkTick() {
    return (
        <span
            aria-hidden="true"
            className="ravu-pop pointer-events-none absolute top-1/2 right-3.5 -mt-[11px] grid h-[22px] w-[22px] place-items-center rounded-full bg-emerald-600 text-white"
        >
            <Check size={13} strokeWidth={3} />
        </span>
    );
}

export function Field({ id, label, hint, hintLabel, aside = null, error, children }) {
    return (
        <div>
            <div className="flex items-baseline justify-between gap-3">
                <div className="flex items-center gap-1.5">
                    <label htmlFor={id} className="text-sm font-semibold text-slate-800">
                        {label}
                    </label>
                    {hint && <InfoTip label={hintLabel || label}>{hint}</InfoTip>}
                </div>
                {aside}
            </div>
            <div className="mt-2">{children}</div>
            {error && (
                <p role="alert" className="mt-1.5 flex items-start gap-1.5 text-sm text-rose-700">
                    <AlertCircle size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
                    <span>{error}</span>
                </p>
            )}
        </div>
    );
}

export function FormError({ message, className = "" }) {
    if (!message) return null;
    return (
        <div role="alert" className={`flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 ${className}`}>
            <AlertCircle size={18} aria-hidden="true" className="mt-px shrink-0" />
            <span>{message}</span>
        </div>
    );
}

export function Notice({ children }) {
    if (!children) return null;
    return (
        <p role="status" className="mt-5 rounded-xl bg-[#EBF3FE] px-4 py-3 text-sm text-[#040D35]">
            {children}
        </p>
    );
}

/* The small blue line above each card's heading, with an optional (i). */
export function Kicker({ children, info, infoLabel }) {
    return (
        <div className="flex items-center gap-1.5">
            <p className="text-[13px] font-semibold text-[#1D4ED8]">{children}</p>
            {info && <InfoTip label={infoLabel || String(children)}>{info}</InfoTip>}
        </div>
    );
}

export function CardTitle({ children }) {
    return <h1 className="mt-1.5 text-[28px] leading-[1.08] font-semibold tracking-[-0.03em] text-balance text-slate-950">{children}</h1>;
}
