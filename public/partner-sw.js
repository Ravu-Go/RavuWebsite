/*
 * RAVU Partner: the installed partner portal's service worker (scope /partner).
 *
 * It keeps no partner data. Pages and everything the portal loads from the server
 * (Inertia JSON, documents, images of offerings) always come from the network; if
 * the network is down, a page shows the offline screen instead of a browser error.
 * Only files that are the same for everyone are kept: the offline screen, the app's
 * icons, and the site's build files, whose names change with every deploy (so a
 * cached copy is never out of date).
 *
 * Changing this file makes browsers install the new version; it takes over at once.
 */
const VERSION = "2026-12-31.1";
const SHELL = `ravu-partner-shell-${VERSION}`;
const BUILD = "ravu-partner-build";
const OFFLINE = "/partner-app/offline.html";
const SHELL_FILES = [OFFLINE, "/partner-app/icon-192.png", "/partner-app/icon-512.png", "/favicon.png"];
const MAX_BUILD_FILES = 80;

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches
            .open(SHELL)
            .then((cache) => cache.addAll(SHELL_FILES.map((url) => new Request(url, { cache: "reload" }))))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter((key) => key.startsWith("ravu-partner-shell-") && key !== SHELL).map((key) => caches.delete(key))))
            .then(() => self.clients.claim()),
    );
});

async function trim(cache) {
    const keys = await cache.keys();
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_BUILD_FILES))) await cache.delete(key);
}

self.addEventListener("fetch", (event) => {
    const request = event.request;
    if (request.method !== "GET") return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // Pages: always the network, never stored; the offline screen if there is none.
    if (request.mode === "navigate") {
        event.respondWith(fetch(request).catch(() => caches.match(OFFLINE, { cacheName: SHELL })));
        return;
    }

    // Build files (hashed names, the same for every visitor): stored after first use.
    if (url.pathname.startsWith("/build/assets/")) {
        event.respondWith(
            caches.open(BUILD).then((cache) =>
                cache.match(request).then(
                    (hit) =>
                        hit ||
                        fetch(request).then((response) => {
                            if (response.ok) {
                                cache.put(request, response.clone()).then(() => trim(cache));
                            }
                            return response;
                        }),
                ),
            ),
        );
        return;
    }

    // The offline screen and the app's icons.
    if (SHELL_FILES.includes(url.pathname)) {
        event.respondWith(caches.match(request, { cacheName: SHELL }).then((hit) => hit || fetch(request)));
    }
    // Anything else (Inertia JSON, partner files and images) goes straight to the network.
});
