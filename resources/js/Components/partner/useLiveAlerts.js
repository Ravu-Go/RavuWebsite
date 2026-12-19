import { router } from "@inertiajs/react";
import { useEffect, useRef } from "react";
import toast from "react-hot-toast";

const EVERY_MS = 30000;

/**
 * Watches for new partner notices (an app order or booking, set by the RAVU API) while the portal
 * is open: it asks the server every 30 seconds while the tab is visible, shows a toast and, where
 * the partner allowed it, a desktop alert, then refreshes the bell and the order counts.
 */
export default function useLiveAlerts(notifications = []) {
    const lastId = useRef(notifications.reduce((max, n) => Math.max(max, Number(n.id) || 0), 0));

    useEffect(() => {
        const max = notifications.reduce((m, n) => Math.max(m, Number(n.id) || 0), 0);
        if (max > lastId.current) lastId.current = max;
    }, [notifications]);

    useEffect(() => {
        let stopped = false;
        let timer;

        const check = async () => {
            if (document.visibilityState !== "visible") return;
            try {
                const res = await fetch(`/partner/notifications/latest?after=${lastId.current}`, {
                    headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
                    credentials: "same-origin",
                });
                if (!res.ok || stopped) return;
                const { notifications: fresh = [] } = await res.json();
                if (fresh.length === 0) return;
                lastId.current = fresh.reduce((m, n) => Math.max(m, Number(n.id) || 0), lastId.current);
                fresh.slice(0, 3).forEach((n) => {
                    const title = n.data?.subject || "New update";
                    toast(n.data?.message ? `${title}: ${n.data.message}` : title, { icon: "🔔", duration: 8000 });
                    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
                        try {
                            const alert = new Notification(title, { body: n.data?.message || "", tag: `ravu-${n.id}` });
                            alert.onclick = () => {
                                window.focus();
                                if (n.data?.url) window.location.assign(n.data.url);
                            };
                        } catch {
                            // Some browsers only allow alerts from a service worker; the toast is enough.
                        }
                    }
                });
                router.reload({ only: ["notifications", "transactions_needing_action", "transaction_overview", "transactions"] });
            } catch {
                // Offline or signed out: try again on the next tick.
            }
        };

        const loop = () => {
            timer = window.setTimeout(async () => {
                await check();
                if (!stopped) loop();
            }, EVERY_MS);
        };
        loop();
        const onVisible = () => document.visibilityState === "visible" && check();
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            stopped = true;
            window.clearTimeout(timer);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, []);
}
