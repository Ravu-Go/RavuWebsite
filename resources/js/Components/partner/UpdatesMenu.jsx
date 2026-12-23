import { router } from "@inertiajs/react";
import { Bell, BellRing, ChevronRight } from "lucide-react";
import InfoTip from "@/Components/InfoTip";
import { useEffect, useId, useRef, useState } from "react";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Dar_es_Salaam" });

/**
 * The bell in the portal header: what needs the partner's attention in the workspace (from the same
 * counts as the sidebar) and the latest updates from RAVU, with a way to mark them read.
 */
export default function UpdatesMenu({ notifications = [], attention = [], onGo }) {
    const [open, setOpen] = useState(false);
    const panelId = useId();
    const wrap = useRef(null);
    const button = useRef(null);
    const unread = notifications.filter((n) => !n.read_at).length;
    const waiting = attention.filter((a) => a.count > 0);
    const badge = unread + waiting.reduce((sum, a) => sum + a.count, 0);

    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => wrap.current && !wrap.current.contains(e.target) && setOpen(false);
        const onKey = (e) => {
            if (e.key === "Escape") {
                setOpen(false);
                button.current?.focus();
            }
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    const [alerts, setAlerts] = useState(() => (typeof Notification === "undefined" ? "unsupported" : Notification.permission));
    const askAlerts = async () => {
        if (typeof Notification === "undefined") return;
        setAlerts(await Notification.requestPermission());
    };

    const go = (tab) => {
        setOpen(false);
        onGo(tab);
    };

    return (
        <div ref={wrap} className="relative">
            <button
                ref={button}
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-expanded={open}
                aria-controls={panelId}
                className="relative inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35]"
                aria-label={badge > 0 ? `Updates, ${badge} waiting` : "Updates"}
            >
                <Bell size={18} />
                {badge > 0 && (
                    <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white ring-2 ring-white tabular-nums">
                        {badge > 99 ? "99+" : badge}
                    </span>
                )}
            </button>

            {open && (
                <div
                    id={panelId}
                    role="dialog"
                    aria-label="Updates"
                    className="fixed inset-x-3 top-[68px] z-40 max-h-[calc(100dvh-88px)] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-[0_12px_32px_-12px_rgba(4,13,53,0.25)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[52px] sm:w-[380px]"
                >
                    <section className="p-2">
                        <h2 className="px-2.5 pb-1 pt-2 text-xs font-medium text-slate-500">Needs your attention</h2>
                        {waiting.length === 0 ? (
                            <p className="px-2.5 pb-2 text-sm text-slate-600">Nothing is waiting for you.</p>
                        ) : (
                            <ul>
                                {waiting.map((a) => (
                                    <li key={a.tab}>
                                        <button
                                            type="button"
                                            onClick={() => go(a.tab)}
                                            className="flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 text-left text-sm text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#1864E8]"
                                        >
                                            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-[#EBF3FE] px-1.5 text-xs font-semibold tabular-nums text-[#040D35]">{a.count}</span>
                                            <span className="flex-1">{a.label}</span>
                                            <ChevronRight size={16} className="text-slate-400" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    {alerts !== "unsupported" && (
                        <section className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
                            <p className="flex items-center gap-1.5 text-sm text-slate-700">
                                <BellRing size={16} className="text-slate-500" />
                                Desktop alerts
                                <InfoTip label="About desktop alerts">
                                    New orders and bookings from members show here within about 30 seconds while the portal is open. Turn on desktop alerts to also get a pop-up from your browser when this tab is in the background.
                                </InfoTip>
                            </p>
                            {alerts === "granted" ? (
                                <span className="text-xs font-semibold text-[#040D35]">On</span>
                            ) : alerts === "denied" ? (
                                <span className="text-xs text-slate-500">Blocked in browser settings</span>
                            ) : (
                                <button
                                    type="button"
                                    onClick={askAlerts}
                                    className="cursor-pointer rounded text-xs font-semibold text-[#1864E8] hover:underline focus-visible:outline-2 focus-visible:outline-[#1864E8]"
                                >
                                    Turn on
                                </button>
                            )}
                        </section>
                    )}

                    <section className="border-t border-slate-100 p-2">
                        <div className="flex items-center justify-between px-2.5 pb-1 pt-2">
                            <h2 className="text-xs font-medium text-slate-500">From RAVU</h2>
                            {unread > 0 && (
                                <button
                                    type="button"
                                    onClick={() => router.post("/partner/notifications/read-all", {}, { preserveScroll: true, preserveState: true })}
                                    className="cursor-pointer rounded text-xs font-semibold text-[#1864E8] hover:underline focus-visible:outline-2 focus-visible:outline-[#1864E8]"
                                >
                                    Mark all as read
                                </button>
                            )}
                        </div>
                        {notifications.length === 0 ? (
                            <p className="px-2.5 pb-2 text-sm text-slate-600">No updates yet.</p>
                        ) : (
                            <ul>
                                {notifications.slice(0, 4).map((n) => (
                                    <li key={n.id} className="rounded-lg px-2.5 py-2.5">
                                        <div className="flex items-start justify-between gap-3">
                                            <p className={`flex items-center gap-2 text-sm ${n.read_at ? "text-slate-700" : "font-semibold text-slate-950"}`}>
                                                {!n.read_at && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[#1864E8]" />}
                                                {n.data.subject}
                                                {!n.read_at && <span className="sr-only">(unread)</span>}
                                            </p>
                                            <span className="shrink-0 text-xs text-slate-400">{n.created_at ? day.format(new Date(n.created_at)) : ""}</span>
                                        </div>
                                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-600">{n.data.message}</p>
                                    </li>
                                ))}
                            </ul>
                        )}
                        <button
                            type="button"
                            onClick={() => go("settings")}
                            className="mt-1 flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-lg text-sm font-semibold text-[#040D35] transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#1864E8]"
                        >
                            All updates and email settings
                        </button>
                    </section>
                </div>
            )}
        </div>
    );
}
