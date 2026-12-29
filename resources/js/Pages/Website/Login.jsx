import { Link, router, useForm } from "@inertiajs/react";
import { AlertCircle, Check, Eye, EyeOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import WebsiteLayout from "../../Components/WebsiteLayout";
import AuthSplit from "../../Components/AuthSplit";
import GoogleIcon from "../../Components/GoogleIcon";
import InfoTip from "../../Components/InfoTip";
import SignInRoad from "../../Components/SignInRoad";
import { useLocale } from "../../content/uiText";

const TEXT = {
    en: {
        welcome: "Welcome back,",
        partner: "partner.",
        youreIn: "You're in,",
        welcomeIn: "welcome back.",
        stops: ["Start", "Email", "Password", "Portal"],
        tags: ["Insurance", "Spare parts", "Garages", "Fuel"],
        portal: "Partner Portal",
        portalInfo: "For insurance, parts, garage and fuel partners, and the RAVU team.",
        signIn: "Sign in",
        signingIn: "Signing in",
        google: "Continue with Google",
        googleAs: (name) => `Continue as ${name}`,
        orEmail: "or use your email",
        email: "Email",
        password: "Password",
        forgot: "Forgot password?",
        show: "Show password",
        hide: "Hide password",
        keep: "Keep me signed in",
        newPartner: "New partner?",
        create: "Create a partner account",
        notYou: "Not you?",
        viaGoogle: "Google",
        viaPassword: "Email and password",
        lastSeen: (when) => `, last signed in ${when}`,
        needEmail: "Enter the email address you signed up with.",
        needPassword: "Enter your password.",
    },
    sw: {
        welcome: "Karibu tena,",
        partner: "mshirika.",
        youreIn: "Umeingia,",
        welcomeIn: "karibu tena.",
        stops: ["Mwanzo", "Barua pepe", "Nenosiri", "Lango"],
        tags: ["Bima", "Vipuri", "Gereji", "Mafuta"],
        portal: "Lango la Washirika",
        portalInfo: "Kwa washirika wa bima, vipuri, gereji na mafuta, na timu ya RAVU.",
        signIn: "Ingia",
        signingIn: "Inaingia",
        google: "Endelea na Google",
        googleAs: (name) => `Endelea kama ${name}`,
        orEmail: "au tumia barua pepe yako",
        email: "Barua pepe",
        password: "Nenosiri",
        forgot: "Umesahau nenosiri?",
        show: "Onyesha nenosiri",
        hide: "Ficha nenosiri",
        keep: "Nibaki nimeingia",
        newPartner: "Mshirika mpya?",
        create: "Fungua akaunti ya mshirika",
        notYou: "Si wewe?",
        viaGoogle: "Google",
        viaPassword: "Barua pepe na nenosiri",
        lastSeen: (when) => `, aliingia mara ya mwisho ${when}`,
        needEmail: "Weka barua pepe uliyojisajili nayo.",
        needPassword: "Weka nenosiri lako.",
    },
};

// Kiswahili for the sign-in messages the server sends in English.
const SW_ERRORS = [
    [/^These credentials do not match our records\.$/, () => "Barua pepe au nenosiri si sahihi."],
    [/^Too many sign-in attempts\. Please wait (\d+) seconds and try again\.$/, (m) => `Umejaribu kuingia mara nyingi. Subiri sekunde ${m[1]} kisha ujaribu tena.`],
    [/^This account is not active\. Contact RAVU support\.$/, () => "Akaunti hii haitumiki. Wasiliana na msaada wa RAVU."],
    [/^This account does not have RAVU Partner Portal access\.$/, () => "Akaunti hii haina ruhusa ya Lango la Washirika la RAVU."],
];

function localise(message, locale) {
    if (!message || locale !== "sw") return message;
    for (const [pattern, say] of SW_ERRORS) {
        const match = message.match(pattern);
        if (match) return say(match);
    }
    return message;
}

const EMAIL_LOOKS_RIGHT = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;

function timeAgo(iso) {
    if (!iso) return null;
    const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (Number.isNaN(seconds)) return null;
    if (seconds < 60) return "just now";
    const units = [
        ["year", 31536000],
        ["month", 2592000],
        ["day", 86400],
        ["hour", 3600],
        ["minute", 60],
    ];
    for (const [unit, size] of units) {
        const value = Math.floor(seconds / size);
        if (value >= 1) return `${value} ${unit}${value > 1 ? "s" : ""} ago`;
    }
    return null;
}

function Avatar({ profile }) {
    const [broken, setBroken] = useState(false);
    const initial = (profile.name || profile.email || "?")
        .charAt(0)
        .toUpperCase();

    if (profile.avatar && !broken) {
        return (
            <img
                src={profile.avatar}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setBroken(true)}
                className="h-10 w-10 shrink-0 rounded-full object-cover"
            />
        );
    }

    return (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#040D35] text-base font-semibold text-white">
            {initial}
        </div>
    );
}

export default function Login({ flash, auth, status, notice }) {
    const remembered = auth?.rememberedProfile || null;
    const locale = useLocale();
    const t = TEXT[locale];

    const [visible, setVisible] = useState(false);
    const [shake, setShake] = useState(0);
    const [missing, setMissing] = useState(null);
    const passwordRef = useRef(null);
    const emailRef = useRef(null);

    const { data, setData, post, processing, errors, reset } = useForm({
        email: remembered?.email || "",
        password: "",
        remember: true,
    });

    useEffect(() => {
        if (flash?.success) {
            toast.success(flash.success);
        }
    }, [flash?.success]);

    // Returning password users only need to type their password.
    useEffect(() => {
        if (remembered?.email && remembered.provider === "password") {
            passwordRef.current?.focus();
        }
    }, [remembered?.email, remembered?.provider]);

    const googleHref = remembered?.email
        ? `/auth/google/redirect?login_hint=${encodeURIComponent(remembered.email)}`
        : "/auth/google/redirect";

    const handleForgetProfile = () => {
        router.post(
            "/login/forget-profile",
            {},
            {
                preserveScroll: true,
                onSuccess: () => setData("email", ""),
            },
        );
    };

    const emailOk = EMAIL_LOOKS_RIGHT.test(data.email.trim());
    const passwordOk = data.password.length >= 4;
    const ready = emailOk && data.password.length > 0;
    const stage = processing ? 3 : emailOk ? (passwordOk ? 2 : 1) : 0;
    const serverError = localise(errors.email || errors.password, locale);

    // Shake the form (without remounting it, so focus stays put).
    const shakeBox = useRef(null);
    useEffect(() => {
        const el = shakeBox.current;
        if (!shake || !el) return;
        el.classList.remove("ravu-shake");
        void el.offsetWidth;
        el.classList.add("ravu-shake");
    }, [shake]);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!ready) {
            const field = emailOk ? "password" : "email";
            setMissing(field);
            setShake((n) => n + 1);
            (field === "email" ? emailRef : passwordRef).current?.focus();
            return;
        }
        setMissing(null);
        post("/login", {
            preserveScroll: true,
            onSuccess: (page) => {
                const hasErrors =
                    page?.props?.errors &&
                    Object.keys(page.props.errors).length > 0;
                if (!hasErrors && page?.component === "Website/Login") {
                    const role = page?.props?.auth?.user?.role;
                    router.visit(
                        role === "super_admin"
                            ? "/super-admin"
                            : "/partner-dashboard",
                    );
                }
            },
            onError: () => {
                reset("password");
                setShake((n) => n + 1);
                passwordRef.current?.focus();
            },
        });
    };

    const firstName = remembered?.name?.split(/[\s(]/)[0] || "";
    const lastSeen = timeAgo(remembered?.last_login_at);
    const googleLabel =
        remembered?.provider === "google" && firstName ? t.googleAs(firstName) : t.google;

    const inputClass =
        "w-full rounded-xl border bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-400 transition-[border-color,box-shadow] duration-200 focus:outline-none focus:ring-4";
    const meterColour = data.password.length < 6 ? "bg-amber-500" : "bg-[#2563EB]";
    const fieldNote = missing === "email" && !emailOk ? t.needEmail : missing === "password" && !data.password ? t.needPassword : null;

    const heading = processing ? (
        <>
            {t.youreIn}
            <br />
            <span className="text-[#60A5FA]">{t.welcomeIn}</span>
        </>
    ) : (
        <>
            {t.welcome}
            <br />
            <span className="text-[#60A5FA]">{firstName ? `${firstName}.` : t.partner}</span>
        </>
    );

    return (
        <WebsiteLayout>
            <AuthSplit aside={<SignInRoad stage={stage} heading={heading} labels={t.stops} tags={t.tags} />}>
                <div className="flex items-center gap-1.5">
                    <p className="text-sm font-semibold text-[#1D4ED8]">{t.portal}</p>
                    <InfoTip label={t.portal}>{t.portalInfo}</InfoTip>
                </div>
                <h1 className="mt-2 text-[34px] leading-[1.05] font-semibold tracking-[-0.035em] text-slate-950">
                    {t.signIn}
                </h1>

                {status && (
                    <p
                        role="status"
                        className="mt-6 rounded-xl bg-[#EBF3FE] px-4 py-3 text-sm text-[#040D35]"
                    >
                        {status}
                    </p>
                )}

                {remembered && (
                    <div className="mt-6 flex items-center gap-3 border-y border-slate-200 py-4">
                        <Avatar profile={remembered} />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-[15px] font-semibold text-slate-950">
                                {remembered.name || remembered.email}
                            </p>
                            <p className="truncate text-sm text-slate-600">
                                {remembered.provider === "google" ? t.viaGoogle : t.viaPassword}
                                {lastSeen ? t.lastSeen(lastSeen) : ""}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={handleForgetProfile}
                            className="shrink-0 cursor-pointer rounded-sm text-sm font-semibold text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-[#040D35] hover:decoration-[#040D35] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35]"
                        >
                            {t.notYou}
                        </button>
                    </div>
                )}

                {(flash?.error || notice) && (
                    <div
                        role="alert"
                        className="mt-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
                    >
                        <AlertCircle size={18} aria-hidden="true" className="mt-px shrink-0" />
                        <span>{flash?.error || notice}</span>
                    </div>
                )}

                <div ref={shakeBox}>
                    {/* Google sign-in is a full-page redirect, not an Inertia visit. */}
                    <a
                        href={googleHref}
                        className="mt-7 flex w-full items-center justify-center gap-3 rounded-full border border-slate-300 bg-white px-6 py-3 text-base font-semibold text-slate-900 transition-[border-color,background-color,transform] duration-200 hover:-translate-y-px hover:border-slate-400 hover:bg-slate-50 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#040D35]"
                    >
                        <GoogleIcon size={20} />
                        <span>{googleLabel}</span>
                    </a>

                    <div className="my-6 flex items-center gap-4 text-sm text-slate-500">
                        <span className="h-px flex-1 bg-slate-200" />
                        <span>{t.orEmail}</span>
                        <span className="h-px flex-1 bg-slate-200" />
                    </div>

                    <form className="space-y-5" onSubmit={handleSubmit} noValidate>
                        <div>
                            <label htmlFor="login-email" className="block text-sm font-semibold text-slate-800">
                                {t.email}
                            </label>
                            <div className="relative mt-2">
                                <input
                                    id="login-email"
                                    ref={emailRef}
                                    type="email"
                                    required
                                    autoComplete="email"
                                    value={data.email}
                                    onChange={(e) => setData("email", e.target.value)}
                                    placeholder="name@company.co.tz"
                                    aria-invalid={Boolean(serverError) || (missing === "email" && !emailOk)}
                                    aria-describedby={serverError ? "login-error" : undefined}
                                    className={`${inputClass} pr-12 ${emailOk ? "border-emerald-500 focus:border-emerald-500 focus:ring-emerald-500/15" : "border-slate-300 focus:border-[#2563EB] focus:ring-[#2563EB]/15"}`}
                                />
                                {emailOk && (
                                    <span
                                        aria-hidden="true"
                                        className="ravu-pop absolute top-1/2 right-3.5 -mt-[11px] grid h-[22px] w-[22px] place-items-center rounded-full bg-emerald-600 text-white"
                                    >
                                        <Check size={13} strokeWidth={3} />
                                    </span>
                                )}
                            </div>
                            {missing === "email" && !emailOk && (
                                <p className="mt-2 text-sm text-rose-700">{fieldNote}</p>
                            )}
                        </div>

                        <div>
                            <div className="flex items-baseline justify-between gap-4">
                                <label htmlFor="login-password" className="block text-sm font-semibold text-slate-800">
                                    {t.password}
                                </label>
                                <Link
                                    href="/password/forgot"
                                    className="rounded-sm text-sm font-medium text-[#1D4ED8] underline decoration-[#1D4ED8]/30 underline-offset-4 hover:decoration-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35]"
                                >
                                    {t.forgot}
                                </Link>
                            </div>
                            <div className="relative mt-2">
                                <input
                                    id="login-password"
                                    ref={passwordRef}
                                    type={visible ? "text" : "password"}
                                    required
                                    autoComplete="current-password"
                                    value={data.password}
                                    onChange={(e) => setData("password", e.target.value)}
                                    aria-invalid={Boolean(serverError) || (missing === "password" && !data.password)}
                                    aria-describedby={serverError ? "login-error" : undefined}
                                    className={`${inputClass} pr-12 ${serverError ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/15" : "border-slate-300 focus:border-[#2563EB] focus:ring-[#2563EB]/15"}`}
                                />
                                <button
                                    type="button"
                                    onClick={() => setVisible(!visible)}
                                    className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-r-xl text-slate-500 transition-colors hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[#040D35]"
                                    aria-label={visible ? t.hide : t.show}
                                >
                                    {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                            <div className="mt-2.5 flex gap-1" aria-hidden="true">
                                {[0, 1, 2, 3].map((i) => (
                                    <span
                                        key={i}
                                        className={`h-1 flex-1 rounded-full transition-colors duration-300 ${data.password.length > i * 3 ? meterColour : "bg-slate-200"}`}
                                    />
                                ))}
                            </div>
                            {missing === "password" && !data.password && (
                                <p className="mt-2 text-sm text-rose-700">{fieldNote}</p>
                            )}
                            {serverError && (
                                <p id="login-error" role="alert" className="mt-2.5 flex items-start gap-2 text-sm text-rose-700">
                                    <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                                    <span>{serverError}</span>
                                </p>
                            )}
                        </div>

                        <label className="flex w-fit cursor-pointer select-none items-center gap-2.5 text-[15px] text-slate-700">
                            <input
                                type="checkbox"
                                checked={data.remember}
                                onChange={(e) => setData("remember", e.target.checked)}
                                className="h-[18px] w-[18px] rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                            />
                            <span>{t.keep}</span>
                        </label>

                        <button
                            type="submit"
                            disabled={processing}
                            className={`inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-3 text-base font-semibold text-white transition-[background-color,transform] duration-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#040D35] disabled:cursor-wait ${ready || processing ? "bg-[#040D35] hover:bg-[#1D4ED8]" : "bg-slate-400 hover:bg-slate-500"}`}
                        >
                            {processing ? (
                                <span className="flex items-center gap-1.5" role="status" aria-label={t.signingIn}>
                                    {[0, 1, 2].map((i) => (
                                        <i
                                            key={i}
                                            style={{ animationDelay: `${i * 0.15}s` }}
                                            className="ravu-dot block h-[7px] w-[7px] rounded-full bg-white"
                                        />
                                    ))}
                                </span>
                            ) : (
                                t.signIn
                            )}
                        </button>
                    </form>
                </div>

                <p className="mt-7 text-[15px] text-slate-600">
                    {t.newPartner}{" "}
                    <Link
                        href="/register"
                        className="rounded-sm font-semibold text-[#1D4ED8] underline decoration-[#1D4ED8]/30 underline-offset-4 hover:decoration-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35]"
                    >
                        {t.create}
                    </Link>
                </p>
            </AuthSplit>
        </WebsiteLayout>
    );
}
