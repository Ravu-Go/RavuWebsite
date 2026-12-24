import { useEffect, useRef } from "react";
import { Head, usePage } from "@inertiajs/react";
import Navigation from "./Navigation";
import Footer from "./Footer";
import FloatingActions from "./FloatingActions";

/**
 * The single RAVU page shell. Every website page renders inside this so the
 * navigation, footer and surface tokens stay identical across the site.
 */
export default function WebsiteLayout({
    children,
    transparentNav = false,
    onDarkNav = false,
    hideFooter = false,
    seo,
}) {
    const previewing = usePage().props.site?.preview === true;
    const mainRef = useRef(null);

    // Pause looping animations in sections that are off-screen, so scrolling stays smooth.
    useEffect(() => {
        const main = mainRef.current;
        if (!main || typeof IntersectionObserver === "undefined") return;
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => entry.target.classList.toggle("ravu-offscreen", !entry.isIntersecting));
            },
            { rootMargin: "100px 0px" },
        );
        main.querySelectorAll("section").forEach((section) => observer.observe(section));
        return () => observer.disconnect();
    }, [children]);

    return (
        <div className="ravu-site flex min-h-screen flex-col bg-white text-ink-700">
            {seo?.title && (
                <Head>
                    <title>{seo.title}</title>
                    {seo.description && (
                        <meta
                            head-key="description"
                            name="description"
                            content={seo.description}
                        />
                    )}
                </Head>
            )}
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-ink-950 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
            >
                Skip to content
            </a>
            {previewing && (
                <div className="sticky top-0 z-[60] flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-amber-400 px-4 py-2 text-center text-xs font-semibold text-amber-950">
                    <span>Preview mode — you are seeing unpublished drafts.</span>
                    <a href="/super-admin" className="underline">
                        Back to CMS
                    </a>
                    <a href="/super-admin/preview-exit" className="underline">
                        Exit preview
                    </a>
                </div>
            )}
            <Navigation transparent={transparentNav} onDark={onDarkNav} />
            <main ref={mainRef} id="main-content" className="flex-1 flex flex-col">
                {children}
            </main>
            {!hideFooter && <Footer />}
            {!hideFooter && <FloatingActions />}
        </div>
    );
}
