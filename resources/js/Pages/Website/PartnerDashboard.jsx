import { Link, router, useForm } from "@inertiajs/react";
import { useEffect } from "react";
import { Bell, CheckCircle2, CircleAlert, LogOut, MessageCircle } from "lucide-react";
import toast from "react-hot-toast";
import logoImg from "../../../imgs/Logo.png";
import { useSiteContent } from "../../content";

const inputClass =
    "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-400 transition-colors focus:border-[#1864E8] focus:outline-none focus:ring-2 focus:ring-[#1864E8]/20";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const formatDate = (iso) => (iso ? dateFormat.format(new Date(iso)) : "");

/**
 * Partner portal: a RAVU app account with the partner (merchant) role.
 * Shows the account, lets the partner update their contact details, and lists notifications.
 */
export default function PartnerDashboard({ account, notifications = [], flash }) {
    const global = useSiteContent("global");
    const whatsapp = String(global?.chat?.whatsappNumber || "").replace(/\D/g, "");

    useEffect(() => {
        if (flash?.success) toast.success(flash.success);
    }, [flash?.success]);

    const form = useForm({
        name: account.name || "",
        phone: account.phone || "",
        preferred_communication: account.preferred_communication || "whatsapp",
    });

    const save = (e) => {
        e.preventDefault();
        form.patch("/partner/account", { preserveScroll: true });
    };

    const unread = notifications.filter((n) => !n.read_at).length;
    const firstName = (account.name || "").split(/\s+/)[0];

    return (
        <div className="min-h-screen bg-white text-slate-900">
            <header className="border-b border-slate-200 bg-white">
                <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:px-8">
                    <Link href="/" className="flex items-center gap-2.5 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1864E8]">
                        <img src={logoImg} alt="" width="32" height="32" className="h-8 w-8 rounded-full object-cover" />
                        <span className="text-lg font-bold tracking-[-0.02em] text-slate-950">
                            Ravu <span className="font-medium text-slate-500">Partner</span>
                        </span>
                    </Link>
                    <Link
                        as="button"
                        method="post"
                        href="/logout"
                        className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8]"
                    >
                        <LogOut size={16} aria-hidden="true" />
                        Sign out
                    </Link>
                </div>
            </header>

            <main className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
                <p className="text-sm font-medium text-[#1864E8]">RAVU Partner Portal</p>
                <h1 className="mt-3 text-4xl font-bold leading-[1.05] tracking-[-0.03em] text-slate-950 text-balance sm:text-5xl">
                    {firstName ? `Welcome, ${firstName}.` : "Welcome."}
                </h1>
                <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                    Your partner account is set up. The RAVU team will contact you about joining the partner network.
                </p>

                <div className="mt-10 grid gap-12 lg:grid-cols-12">
                    <section className="lg:col-span-7" aria-labelledby="account-heading">
                        <h2 id="account-heading" className="text-xl font-bold tracking-[-0.02em] text-slate-950">
                            Your account
                        </h2>

                        <dl className="mt-5 divide-y divide-slate-200 border-y border-slate-200 text-[15px]">
                            <Row label="Email">
                                {account.email}
                                <Verified ok={account.email_verified} />
                            </Row>
                            <Row label="Phone">
                                {account.phone || "Not set"}
                                <Verified ok={account.phone_verified} />
                            </Row>
                            <Row label="Status">
                                <span className="capitalize">{account.status}</span>
                            </Row>
                            {account.member_since && <Row label="Partner since">{formatDate(account.member_since)}</Row>}
                        </dl>

                        {!account.email_verified && (
                            <p className="mt-4 text-sm text-slate-600">
                                Confirm your email to receive RAVU updates there.{" "}
                                <Link
                                    as="button"
                                    method="post"
                                    href="/email/verification-notification"
                                    className="cursor-pointer rounded-sm font-semibold text-[#00289A] underline decoration-[#00289A]/30 underline-offset-4 hover:decoration-[#00289A]"
                                >
                                    Send the link
                                </Link>
                            </p>
                        )}

                        <form onSubmit={save} className="mt-10 space-y-5" noValidate>
                            <h3 className="text-base font-bold text-slate-950">Contact details</h3>
                            <Field id="name" label="Full name" error={form.errors.name}>
                                <input
                                    id="name"
                                    type="text"
                                    autoComplete="name"
                                    value={form.data.name}
                                    onChange={(e) => form.setData("name", e.target.value)}
                                    className={inputClass}
                                />
                            </Field>
                            <Field id="phone" label="Phone number" error={form.errors.phone}>
                                <input
                                    id="phone"
                                    type="tel"
                                    inputMode="tel"
                                    autoComplete="tel"
                                    value={form.data.phone}
                                    onChange={(e) => form.setData("phone", e.target.value)}
                                    className={inputClass}
                                />
                            </Field>
                            <fieldset>
                                <legend className="text-sm font-semibold text-slate-800">Contact me by</legend>
                                <div className="mt-2 flex gap-6 text-[15px] text-slate-700">
                                    {[
                                        ["whatsapp", "WhatsApp"],
                                        ["email", "Email"],
                                    ].map(([value, label]) => (
                                        <label key={value} className="flex cursor-pointer items-center gap-2.5">
                                            <input
                                                type="radio"
                                                name="preferred_communication"
                                                value={value}
                                                checked={form.data.preferred_communication === value}
                                                onChange={() => form.setData("preferred_communication", value)}
                                                className="h-[18px] w-[18px] border-slate-300 text-[#00289A] focus:ring-[#1864E8]"
                                            />
                                            {label}
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                            <button
                                type="submit"
                                disabled={form.processing || !form.isDirty}
                                className="inline-flex cursor-pointer items-center justify-center rounded-full bg-[#00289A] px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-[#1864E8] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1864E8] disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {form.processing ? "Saving…" : "Save changes"}
                            </button>
                        </form>
                    </section>

                    <section className="lg:col-span-5" aria-labelledby="updates-heading">
                        <h2 id="updates-heading" className="flex items-center gap-2 text-xl font-bold tracking-[-0.02em] text-slate-950">
                            <Bell size={20} aria-hidden="true" className="text-[#1864E8]" />
                            Updates
                            {unread > 0 && (
                                <span className="rounded-full bg-[#00289A] px-2 py-0.5 text-xs font-semibold text-white tabular-nums">{unread}</span>
                            )}
                        </h2>
                        {notifications.length === 0 ? (
                            <p className="mt-5 border-t border-slate-200 pt-5 text-[15px] text-slate-600">No updates yet.</p>
                        ) : (
                            <ul className="mt-5 divide-y divide-slate-200 border-y border-slate-200">
                                {notifications.map((n) => (
                                    <li key={n.id} className="py-4">
                                        <div className="flex items-start justify-between gap-3">
                                            <p className={`text-[15px] ${n.read_at ? "text-slate-700" : "font-semibold text-slate-950"}`}>{n.data.subject}</p>
                                            <span className="shrink-0 text-xs text-slate-500">{formatDate(n.created_at)}</span>
                                        </div>
                                        <p className="mt-1 text-sm leading-relaxed text-slate-600">{n.data.message}</p>
                                        {!n.read_at && (
                                            <button
                                                type="button"
                                                onClick={() => router.post(`/partner/notifications/${n.id}/read`, {}, { preserveScroll: true })}
                                                className="mt-2 cursor-pointer rounded-sm text-sm font-semibold text-[#00289A] underline decoration-[#00289A]/30 underline-offset-4 hover:decoration-[#00289A]"
                                            >
                                                Mark as read
                                            </button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}

                        {whatsapp && (
                            <a
                                href={`https://wa.me/${whatsapp}?text=${encodeURIComponent("Hello RAVU, I am a partner and have a question.")}`}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-8 inline-flex items-center gap-2 rounded-full border border-slate-300 px-5 py-2.5 text-[15px] font-semibold text-slate-800 transition-colors hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8]"
                            >
                                <MessageCircle size={18} aria-hidden="true" />
                                Talk to RAVU on WhatsApp
                            </a>
                        )}
                    </section>
                </div>
            </main>
        </div>
    );
}

function Row({ label, children }) {
    return (
        <div className="flex items-baseline justify-between gap-4 py-3.5">
            <dt className="text-slate-600">{label}</dt>
            <dd className="flex items-center gap-2 text-right font-medium text-slate-950">{children}</dd>
        </div>
    );
}

function Verified({ ok }) {
    return ok ? (
        <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700">
            <CheckCircle2 size={16} aria-hidden="true" />
            Confirmed
        </span>
    ) : (
        <span className="inline-flex items-center gap-1 text-sm font-medium text-amber-700">
            <CircleAlert size={16} aria-hidden="true" />
            Not confirmed
        </span>
    );
}

function Field({ id, label, error, children }) {
    return (
        <div>
            <label htmlFor={id} className="block text-sm font-semibold text-slate-800">
                {label}
            </label>
            <div className="mt-2">{children}</div>
            {error && (
                <p role="alert" className="mt-1.5 text-sm text-rose-700">
                    {error}
                </p>
            )}
        </div>
    );
}
