import { Link } from "@inertiajs/react";
import {
    ArrowRight,
    Facebook,
    Globe,
    Instagram,
    Linkedin,
    Youtube,
} from "lucide-react";
import { keyFor, useSiteContent } from "../content";
import { useUiText } from "../content/uiText";
import LanguagePicker from "./LanguagePicker";
import { SHOW_APP_STORE } from "./sections";
import logoImg from "../../imgs/Logo.png";

/** Only real profile links: a bare "https://instagram.com" is a placeholder, not a page. */
function isProfileUrl(social) {
    try {
        return new URL(social.url).pathname.replace(/\/+$/, "") !== "";
    } catch {
        return false;
    }
}

function SocialIcon({ platform }) {
    switch (String(platform).toLowerCase()) {
        case "instagram":
            return <Instagram size={18} />;
        case "facebook":
            return <Facebook size={18} />;
        case "linkedin":
            return <Linkedin size={18} />;
        case "youtube":
            return <Youtube size={19} />;
        case "tiktok":
            return (
                <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
                    <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 1 1-2.59-2.59c.27 0 .53.04.77.12V9.77a5.7 5.7 0 0 0-.77-.05 5.68 5.68 0 1 0 5.68 5.68V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3a4.3 4.3 0 0 1-3.24-1.48Z" />
                </svg>
            );
        case "x":
        case "x (twitter)":
        case "twitter":
            return (
                <svg
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    fill="currentColor"
                >
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
            );
        default:
            return <Globe size={18} />;
    }
}

const FOOTER_NETWORKS = ["Facebook", "X", "Instagram", "LinkedIn", "TikTok"];

const FOCUS =
    "rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400";

function AppleIcon() {
    return (
        <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="currentColor"
            aria-hidden="true"
        >
            <path d="M17.05 20.28c-.98.95-2.05.86-3.08.41-1.09-.47-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.41C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
        </svg>
    );
}

function PlayStoreIcon() {
    return (
        <svg
            viewBox="0 0 24 24"
            width="19"
            height="19"
            fill="currentColor"
            aria-hidden="true"
        >
            <path d="M3.6 1.8c-.3.3-.5.8-.5 1.4v17.6c0 .6.2 1.1.5 1.4l.1.1 9.9-9.9v-.1L3.7 1.7l-.1.1zm3.3 13.4 2.6-2.6v-.1L6.9 9.9 3.5 13.3c-.6.6-.6 1.5 0 2.1l3.4-3.4v.2zm12.6-4.9-3.4-1.9-2.7 2.7v.1l2.7 2.7 3.4-1.9c1-.6 1-1.2 0-1.7zM9.5 12.6l-2.6 2.6 8.9 5c.6.3 1.2.3 1.7 0l-8-7.6z" />
        </svg>
    );
}

/**
 * Site footer: a closing row with the one main action, then the directory
 * (the name set large with a short description on the left, link columns on
 * the right) and the legal row. Same dark navy ground as before.
 */
export default function Footer() {
    const t = useUiText();
    const year = new Date().getFullYear();
    const { brand, footer, navigation } = useSiteContent("global");
    const close = footer.close;
    // Always show the main networks; one becomes a link once a real RAVU
    // profile URL is saved for it (Super Admin: Footer, Socials).
    const realSocials = footer.socials.filter(isProfileUrl);
    const socials = [
        ...FOOTER_NETWORKS.map((platform) => ({
            platform,
            url: realSocials.find((social) => String(social.platform).toLowerCase() === platform.toLowerCase())?.url,
        })),
        ...realSocials.filter((social) => !FOOTER_NETWORKS.some((platform) => platform.toLowerCase() === String(social.platform).toLowerCase())),
    ];

    return (
        <footer className="bg-[#050B17] text-slate-400">
            <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                {/* ---------------------------------------------- CLOSE */}
                {close?.title && (
                    <div className="flex flex-col gap-8 border-b border-white/10 py-14 sm:py-16 lg:flex-row lg:items-end lg:justify-between lg:py-20">
                        <div className="max-w-2xl">
                            <h2 className="text-3xl font-semibold leading-[1.05] tracking-[-0.03em] text-white text-balance sm:text-4xl lg:text-5xl">
                                {close.title}
                            </h2>
                            {close.text && (
                                <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-400 text-pretty sm:text-lg">
                                    {close.text}
                                </p>
                            )}
                        </div>
                        <div className="flex flex-col items-start gap-6 lg:shrink-0 lg:items-end">
                            <div className="flex flex-wrap items-center gap-x-7 gap-y-4">
                                {close.primaryCta?.label && (
                                    <Link
                                        href={close.primaryCta.href}
                                        className="inline-flex items-center gap-2 rounded-full bg-[#040D35] px-7 py-3.5 text-base font-semibold text-white transition-colors hover:bg-[#1A2563] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
                                    >
                                        {close.primaryCta.label}
                                        <ArrowRight
                                            size={18}
                                            aria-hidden="true"
                                        />
                                    </Link>
                                )}
                                {close.secondaryCta?.label && (
                                    <Link
                                        href={close.secondaryCta.href}
                                        className={`text-base font-medium text-slate-300 underline decoration-white/25 underline-offset-[6px] transition-colors hover:text-white hover:decoration-white ${FOCUS}`}
                                    >
                                        {close.secondaryCta.label}
                                    </Link>
                                )}
                            </div>
                            {close.appLinks?.length > 0 && (
                                <div className="flex flex-wrap items-center gap-3">
                                    {close.appLinks.map((app, appIndex) =>
                                        app.label &&
                                        app.href &&
                                        (SHOW_APP_STORE ||
                                            app.platform !== "appstore") ? (
                                            <a
                                                key={keyFor(app, appIndex)}
                                                href={app.href}
                                                target="_blank"
                                                rel="noreferrer"
                                                className={`inline-flex items-center gap-2.5 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/10 ${FOCUS}`}
                                            >
                                                {app.platform === "appstore" ? (
                                                    <AppleIcon />
                                                ) : (
                                                    <PlayStoreIcon />
                                                )}
                                                <span className="text-left leading-tight">
                                                    <span className="block text-[10px] uppercase tracking-wide text-slate-400">
                                                        {app.platform ===
                                                        "appstore"
                                                            ? t.downloadOn
                                                            : t.getItOn}
                                                    </span>
                                                    {app.label}
                                                </span>
                                            </a>
                                        ) : null,
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* ------------------------------------------ DIRECTORY */}
                <div className="grid gap-12 py-14 sm:py-16 lg:grid-cols-12 lg:gap-10">
                    <div className="lg:col-span-5">
                        {brand.footerQuote && (
                            <p className="max-w-sm text-xl font-semibold leading-snug tracking-[-0.01em] text-white text-balance sm:text-2xl">
                                {brand.footerQuote}
                            </p>
                        )}
                    </div>

                    <nav
                        aria-label="Footer"
                        className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3 lg:col-span-7"
                    >
                        {footer.columns.map((column, index) => (
                            <div key={keyFor(column, index)}>
                                <h3 className="text-sm font-semibold text-white">
                                    {column.title}
                                </h3>
                                <ul className="mt-5 space-y-3.5">
                                    {column.links.map((link, linkIndex) => (
                                        <li key={keyFor(link, linkIndex)}>
                                            <Link
                                                href={link.href}
                                                prefetch="click"
                                                className={`text-[15px] text-slate-400 transition-colors hover:text-white ${FOCUS}`}
                                            >
                                                {link.label}
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </nav>
                </div>

                {/* ------------------------------------------ BOTTOM */}
                <div className="grid gap-8 border-t border-white/10 py-10 sm:py-12 lg:grid-cols-2 lg:items-end">
                    {/* Language, then the name and social profiles */}
                    <div className="flex flex-col items-start gap-6">
                        <div className="-ml-2.5">
                            <LanguagePicker onDark alwaysShowCode />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
                            <Link
                                href="/"
                                prefetch="click"
                                aria-label={`${brand.siteName} home`}
                                className={`inline-flex items-center gap-2.5 ${FOCUS}`}
                            >
                                <img
                                    src={logoImg}
                                    alt=""
                                    loading="lazy"
                                    decoding="async"
                                    className="h-9 w-9 rounded-full object-cover"
                                />
                                <span className="text-3xl font-semibold tracking-[-0.03em] text-white">
                                    {brand.siteName}
                                </span>
                            </Link>
                            {socials.length > 0 && (
                                <ul className="flex items-center gap-6">
                                    {socials.map((social, index) => (
                                        <li key={keyFor(social.platform, index)}>
                                            {social.url ? (
                                                <a
                                                    href={social.url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    aria-label={social.platform}
                                                    className={`text-slate-300 transition-colors hover:text-white ${FOCUS}`}
                                                >
                                                    <SocialIcon platform={social.platform} />
                                                </a>
                                            ) : (
                                                <span className="text-slate-300" aria-hidden="true">
                                                    <SocialIcon platform={social.platform} />
                                                </span>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>

                    {/* App and interest buttons, legal links, copyright */}
                    <div className="flex flex-col gap-6 lg:items-end">
                        <div className="flex flex-wrap gap-3">
                            {navigation.primaryCta?.label && (
                                <Link
                                    href={navigation.primaryCta.href}
                                    prefetch="click"
                                    className={`inline-flex min-h-11 items-center rounded-full bg-white/[0.08] px-6 text-[15px] font-semibold text-white ring-1 ring-white/10 transition-colors hover:bg-white/[0.14] ${FOCUS}`}
                                >
                                    {navigation.primaryCta.label}
                                </Link>
                            )}
                            {close?.primaryCta?.label && (
                                <a
                                    href={close.primaryCta.href}
                                    className={`inline-flex min-h-11 items-center rounded-full bg-white/[0.08] px-6 text-[15px] font-semibold text-white ring-1 ring-white/10 transition-colors hover:bg-white/[0.14] ${FOCUS}`}
                                >
                                    {close.primaryCta.label}
                                </a>
                            )}
                        </div>
                        {footer.legalLinks.length > 0 && (
                            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-300 lg:justify-end">
                                {footer.legalLinks.map((link, index) => (
                                    <li key={keyFor(link, index)}>
                                        <Link
                                            href={link.href}
                                            className={`transition-colors hover:text-white ${FOCUS}`}
                                        >
                                            {link.label}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                        <p className="text-sm text-slate-500">
                            &copy; {year} {brand.copyright}
                        </p>
                    </div>
                </div>
            </div>
        </footer>
    );
}
