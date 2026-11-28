import { Link } from "@inertiajs/react";
import { ArrowRight, Facebook, Globe, Instagram, Linkedin, Youtube } from "lucide-react";
import { keyFor, useSiteContent } from "../content";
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
        case "x":
        case "x (twitter)":
        case "twitter":
            return (
                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
            );
        default:
            return <Globe size={18} />;
    }
}

const FOCUS =
    "rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400";

/**
 * Site footer: a closing row with the one main action, then the directory
 * (the name set large with the facts and contact on the left, link columns on
 * the right) and the legal row. Same dark navy ground as before.
 */
export default function Footer() {
    const year = new Date().getFullYear();
    const { brand, footer } = useSiteContent("global");
    const close = footer.close;
    const socials = footer.socials.filter(isProfileUrl);

    return (
        <footer className="bg-[#050B17] text-slate-400">
            <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                {/* ---------------------------------------------- CLOSE */}
                {close?.title && (
                    <div className="flex flex-col gap-8 border-b border-white/10 py-14 sm:py-16 lg:flex-row lg:items-end lg:justify-between lg:py-20">
                        <div className="max-w-2xl">
                            <h2 className="text-3xl font-bold leading-[1.05] tracking-[-0.03em] text-white text-balance sm:text-4xl lg:text-5xl">
                                {close.title}
                            </h2>
                            {close.text && (
                                <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-400 text-pretty sm:text-lg">
                                    {close.text}
                                </p>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-7 gap-y-4 lg:shrink-0">
                            {close.primaryCta?.label && (
                                <Link
                                    href={close.primaryCta.href}
                                    className="inline-flex items-center gap-2 rounded-full bg-[#1864E8] px-7 py-3.5 text-base font-semibold text-white transition-colors hover:bg-[#2F76F0] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
                                >
                                    {close.primaryCta.label}
                                    <ArrowRight size={18} aria-hidden="true" />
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
                    </div>
                )}

                {/* ------------------------------------------ DIRECTORY */}
                <div className="grid gap-12 py-14 sm:py-16 lg:grid-cols-12 lg:gap-10">
                    <div className="lg:col-span-5">
                        <Link
                            href="/"
                            prefetch="click"
                            aria-label={`${brand.siteName} home`}
                            className={`inline-flex items-center gap-3 ${FOCUS}`}
                        >
                            <img
                                src={logoImg}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="h-11 w-11 rounded-full object-cover"
                            />
                            <span className="text-4xl font-bold tracking-[-0.03em] text-white">
                                {brand.siteName}
                            </span>
                        </Link>

                        {brand.footerQuote && (
                            <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-slate-400">
                                {brand.footerQuote}
                            </p>
                        )}

                        <address className="mt-6 space-y-1.5 text-[15px] not-italic">
                            <p className="text-slate-300">{brand.companyLine}</p>
                            {brand.contactEmail && (
                                <p>
                                    <a
                                        href={`mailto:${brand.contactEmail}`}
                                        className={`text-sky-400 underline decoration-sky-400/30 underline-offset-4 transition-colors hover:text-sky-300 hover:decoration-sky-300 ${FOCUS}`}
                                    >
                                        {brand.contactEmail}
                                    </a>
                                </p>
                            )}
                        </address>

                        {socials.length > 0 && (
                            <div className="mt-6 flex items-center gap-4">
                                {socials.map((social, index) => (
                                    <a
                                        key={keyFor(social.platform, index)}
                                        href={social.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        aria-label={social.platform}
                                        className={`transition-colors hover:text-white ${FOCUS}`}
                                    >
                                        <SocialIcon platform={social.platform} />
                                    </a>
                                ))}
                            </div>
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

                {/* ------------------------------------------ LEGAL ROW */}
                <div className="flex flex-col gap-4 border-t border-white/10 py-7 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
                    <p>
                        &copy; {year} {brand.copyright}
                    </p>
                    <ul className="flex flex-wrap items-center gap-x-6 gap-y-2">
                        {footer.legalLinks.map((link, index) => (
                            <li key={keyFor(link, index)}>
                                <Link
                                    href={link.href}
                                    className={`transition-colors hover:text-slate-200 ${FOCUS}`}
                                >
                                    {link.label}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </footer>
    );
}
