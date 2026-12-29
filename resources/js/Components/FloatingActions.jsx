import { ArrowUp } from "lucide-react";
import { usePage } from "@inertiajs/react";
import { useEffect, useState } from "react";
import { useSiteContent } from "../content";
import { useUiText } from "../content/uiText";

/** WhatsApp's speech-bubble mark, drawn as one path so it inherits the button colour. */
export function WhatsAppMark({ className = "h-5 w-5" }) {
    return (
        <svg viewBox="0 0 32 32" aria-hidden="true" className={`${className} shrink-0 fill-current`}>
            <path d="M16.04 3C9.02 3 3.3 8.7 3.3 15.72c0 2.24.59 4.43 1.7 6.36L3.2 29l7.1-1.86a12.7 12.7 0 0 0 5.74 1.38h.01c7.02 0 12.74-5.7 12.74-12.72C28.79 8.7 23.07 3 16.04 3Zm0 23.28h-.01a10.6 10.6 0 0 1-5.39-1.48l-.39-.23-4.21 1.1 1.12-4.1-.25-.42a10.5 10.5 0 0 1-1.62-5.62c0-5.84 4.76-10.59 10.62-10.59 5.84 0 10.6 4.75 10.6 10.6 0 5.84-4.76 10.6-10.47 10.74Zm5.82-7.93c-.32-.16-1.89-.93-2.18-1.04-.29-.1-.5-.16-.71.16-.21.32-.82 1.04-1 1.25-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.58-.95-.85-1.59-1.9-1.78-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.1-.21.05-.4-.03-.56-.08-.16-.71-1.71-.98-2.34-.26-.62-.52-.53-.71-.54h-.61c-.21 0-.56.08-.85.4-.29.32-1.11 1.09-1.11 2.65 0 1.56 1.14 3.07 1.3 3.28.16.21 2.24 3.42 5.43 4.8.76.33 1.35.52 1.81.67.76.24 1.45.21 2 .13.61-.09 1.89-.77 2.15-1.52.27-.75.27-1.39.19-1.52-.08-.13-.29-.21-.61-.37Z" />
        </svg>
    );
}

/** "+255 779 832 301" becomes "255779832301" for wa.me links. */
const digitsOnly = (value = "") => String(value).replace(/\D/g, "");

/**
 * Fixed bottom-right actions on every public page: "Chat with us" opens a
 * WhatsApp chat (or the Support page when no number is set), and a button that
 * scrolls back to the top appears once the visitor has scrolled down a screen.
 * Content: global.chat.
 */
export default function FloatingActions() {
    const t = useUiText();
    const { chat } = useSiteContent("global");
    const [showTop, setShowTop] = useState(false);

    useEffect(() => {
        const onScroll = () => setShowTop(window.scrollY > window.innerHeight);
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, []);

    const number = digitsOnly(chat?.whatsappNumber);
    const chatHref = number
        ? `https://wa.me/${number}${chat?.message ? `?text=${encodeURIComponent(chat.message)}` : ""}`
        : "/support";
    const label = chat?.label || t.chatWithUs;
    // On the sign-in and sign-up forms the chat button shrinks to a round icon on phones and tablets,
    // so it doesn't sit on the fields or the Sign in button.
    const compact = ["Website/Login", "Website/Register", "Website/ForgotPassword"].includes(usePage().component);

    const scrollTop = () => {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    };

    return (
        <div className="pointer-events-none fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 sm:bottom-7 sm:right-7">
            <button
                type="button"
                onClick={scrollTop}
                aria-label={t.backToTop}
                tabIndex={showTop ? 0 : -1}
                aria-hidden={showTop ? undefined : "true"}
                className={`pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-800 shadow-[0_6px_20px_rgba(15,23,42,0.12)] transition-[opacity,transform] duration-200 hover:text-[#040D35] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35] motion-reduce:transition-none ${
                    showTop ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"
                }`}
            >
                <ArrowUp size={20} aria-hidden="true" />
            </button>

            <a
                href={chatHref}
                {...(number ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className={`pointer-events-auto inline-flex items-center gap-2.5 rounded-full bg-[#040D35] text-sm font-semibold text-white shadow-[0_8px_24px_rgba(4,13,53,0.3)] transition-colors hover:bg-[#1A2563] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35] ${compact ? "h-12 w-12 justify-center lg:h-auto lg:w-auto lg:py-3 lg:pr-5 lg:pl-4" : "py-3 pr-5 pl-4"}`}
            >
                <WhatsAppMark />
                <span className={compact ? "sr-only lg:not-sr-only" : undefined}>{label}</span>
            </a>
        </div>
    );
}
