import { Link, router, useForm, usePage } from "@inertiajs/react";
import { AlertCircle, Check, Eye, EyeOff, Mail, MessageCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import WebsiteLayout from "../../Components/WebsiteLayout";
import AuthSplit from "../../Components/AuthSplit";
import GoogleIcon from "../../Components/GoogleIcon";
import InfoTip from "../../Components/InfoTip";
import SignInRoad from "../../Components/SignInRoad";
import { useLocale } from "../../content/uiText";

const STEPS = { account: 1, verify: 2 };

const TEXT = {
    en: {
        road: {
            join: ["Join RAVU,", "partner."],
            almost: ["Almost there,", "check your code."],
            done: ["Welcome to", "RAVU."],
            stops: ["Start", "Details", "Password", "Code", "Portal"],
            tags: ["Insurance", "Spare parts", "Garages", "Fuel"],
        },
        stepOf: (n) => `Partner sign-up, step ${n} of 2`,
        titleAccount: "Become a RAVU partner.",
        titleVerify: "Enter your code.",
        haveAccount: "Already a partner?",
        signIn: "Sign in",
        google: "Sign up with Google",
        withEmail: "Continue with email",
        googleTerms: ["By signing up with Google you accept the", "partner terms", "and", "privacy policy"],
        name: "Full name",
        email: "Email",
        phone: "Phone number",
        phoneHint: "Your WhatsApp number, e.g. 0712 345 678.",
        password: "Password",
        passwordHint: "At least 8 characters.",
        show: "Show password",
        hide: "Hide password",
        sendBy: "Send my verification code by",
        agree: ["I agree to the", "Terms", "and", "Privacy Policy"],
        send: "Send verification code",
        sending: "Sending code",
        otherWays: "Other ways to sign up",
        about: (label) => `About ${label}`,
        sent: (via, to) => ["We sent a 6-digit code ", via, " to ", to, ". It expires in 10 minutes."],
        viaWhatsApp: "on WhatsApp",
        viaEmail: "by email",
        code: "Verification code",
        verify: "Verify and create account",
        checking: "Checking",
        noCode: "Didn't get it?",
        again: "Send again",
        againIn: (s) => `Send again in ${s}s`,
        byEmail: "Get the code by email instead",
        byWhatsApp: "Get the code on WhatsApp instead",
        change: "Change email or phone",
        need: {
            name: "Enter your full name.",
            email: "Enter a valid email address.",
            phone: "Enter your WhatsApp number.",
            password: "Use at least 8 characters.",
            terms: "Tick the box to accept the Terms and Privacy Policy.",
        },
    },
    sw: {
        road: {
            join: ["Jiunge na RAVU,", "mshirika."],
            almost: ["Karibu umemaliza,", "angalia msimbo."],
            done: ["Karibu", "RAVU."],
            stops: ["Mwanzo", "Taarifa", "Nenosiri", "Msimbo", "Lango"],
            tags: ["Bima", "Vipuri", "Gereji", "Mafuta"],
        },
        stepOf: (n) => `Usajili wa mshirika, hatua ${n} kati ya 2`,
        titleAccount: "Kuwa mshirika wa RAVU.",
        titleVerify: "Weka msimbo wako.",
        haveAccount: "Tayari ni mshirika?",
        signIn: "Ingia",
        google: "Jisajili kwa Google",
        withEmail: "Endelea kwa barua pepe",
        googleTerms: ["Ukijisajili kwa Google unakubali", "masharti ya washirika", "na", "sera ya faragha"],
        name: "Jina kamili",
        email: "Barua pepe",
        phone: "Namba ya simu",
        phoneHint: "Namba yako ya WhatsApp, mfano 0712 345 678.",
        password: "Nenosiri",
        passwordHint: "Angalau herufi 8.",
        show: "Onyesha nenosiri",
        hide: "Ficha nenosiri",
        sendBy: "Nitumie msimbo wa uthibitisho kwa",
        agree: ["Nakubali", "Masharti", "na", "Sera ya Faragha"],
        send: "Tuma msimbo wa uthibitisho",
        sending: "Inatuma msimbo",
        otherWays: "Njia nyingine za kujisajili",
        about: (label) => `Kuhusu ${label}`,
        sent: (via, to) => ["Tumetuma msimbo wa tarakimu 6 ", via, " kwa ", to, ". Unaisha baada ya dakika 10."],
        viaWhatsApp: "kwa WhatsApp",
        viaEmail: "kwa barua pepe",
        code: "Msimbo wa uthibitisho",
        verify: "Thibitisha na ufungue akaunti",
        checking: "Inakagua",
        noCode: "Hukupokea?",
        again: "Tuma tena",
        againIn: (s) => `Tuma tena baada ya sekunde ${s}`,
        byEmail: "Pata msimbo kwa barua pepe badala yake",
        byWhatsApp: "Pata msimbo kwa WhatsApp badala yake",
        change: "Badilisha barua pepe au simu",
        need: {
            name: "Weka jina lako kamili.",
            email: "Weka barua pepe sahihi.",
            phone: "Weka namba yako ya WhatsApp.",
            password: "Tumia angalau herufi 8.",
            terms: "Weka alama kukubali Masharti na Sera ya Faragha.",
        },
    },
};

const EMAIL_LOOKS_RIGHT = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;

const inputBase =
    "w-full rounded-xl border bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-400 transition-[border-color,box-shadow] duration-200 focus:outline-none focus:ring-4";
const inputClass = `${inputBase} border-slate-300 focus:border-[#2563EB] focus:ring-[#2563EB]/15`;
const inputOk = `${inputBase} pr-12 border-emerald-500 focus:border-emerald-500 focus:ring-emerald-500/15`;

const primaryButton =
    "inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-3 text-base font-semibold text-white transition-[background-color,transform] duration-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#040D35] disabled:cursor-wait";
const buttonOn = "bg-[#040D35] hover:bg-[#1D4ED8]";
const buttonOff = "bg-slate-400 hover:bg-slate-500";

const textButton =
    "cursor-pointer rounded-sm text-[15px] font-semibold text-slate-800 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-[#040D35] hover:decoration-[#040D35] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35] disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline";

const choiceButton =
    "flex w-full cursor-pointer items-center justify-center gap-3 rounded-full border border-slate-300 bg-white px-6 py-3 text-base font-semibold text-slate-900 transition-[border-color,background-color,transform] duration-200 hover:-translate-y-px hover:border-slate-400 hover:bg-slate-50 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#040D35]";

const CHANNEL_LABEL = { whatsapp: "WhatsApp", email: { en: "Email", sw: "Barua pepe" } };

// Road stops: 0 Start, 1 Details, 2 Password, 3 Code, 4 Portal.
export default function Register({ policyLinks = {}, channels = ["email"], signup = { step: "account" }, flash, notice = null }) {
    const step = signup?.step || "account";
    const locale = useLocale();
    const t = TEXT[locale];

    useEffect(() => {
        if (flash?.success) toast.success(flash.success);
    }, [flash?.success]);

    const [roadStage, setRoadStage] = useState(step === "verify" ? 3 : 0);
    useEffect(() => {
        setRoadStage(step === "verify" ? 3 : 0);
    }, [step]);

    const words = roadStage === 4 ? t.road.done : step === "verify" ? t.road.almost : t.road.join;
    const heading = (
        <>
            {words[0]}
            <br />
            <span className="text-[#60A5FA]">{words[1]}</span>
        </>
    );

    return (
        <WebsiteLayout>
            <AuthSplit aside={<SignInRoad stage={roadStage} heading={heading} labels={t.road.stops} tags={t.road.tags} />}>
                <p className="text-sm font-semibold text-[#1D4ED8]">{t.stepOf(STEPS[step] ?? 1)}</p>
                <h1 className="mt-2 text-[34px] leading-[1.05] font-semibold tracking-[-0.035em] text-balance text-slate-950">
                    {step === "verify" ? t.titleVerify : t.titleAccount}
                </h1>

                {step === "account" && (
                    <AccountStep t={t} locale={locale} channels={channels} policyLinks={policyLinks} notice={notice} onStage={setRoadStage} />
                )}
                {step === "verify" && (
                    <VerifyStep t={t} signup={signup} channels={channels} onChecking={(busy) => setRoadStage(busy ? 4 : 3)} />
                )}

                {step === "account" && (
                    <p className="mt-8 text-[15px] text-slate-600">
                        {t.haveAccount}{" "}
                        <Link href="/login" className={textButton}>
                            {t.signIn}
                        </Link>
                    </p>
                )}
            </AuthSplit>
        </WebsiteLayout>
    );
}

/* Shake a box again each time `count` goes up, without remounting it. */
function useShake(count) {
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

function LoadingDots({ label }) {
    return (
        <span className="flex items-center gap-1.5" role="status" aria-label={label}>
            {[0, 1, 2].map((i) => (
                <i key={i} style={{ animationDelay: `${i * 0.15}s` }} className="ravu-dot block h-[7px] w-[7px] rounded-full bg-white" />
            ))}
        </span>
    );
}

function OkTick() {
    return (
        <span
            aria-hidden="true"
            className="ravu-pop pointer-events-none absolute top-1/2 right-3.5 -mt-[11px] grid h-[22px] w-[22px] place-items-center rounded-full bg-emerald-600 text-white"
        >
            <Check size={13} strokeWidth={3} />
        </span>
    );
}

/* ------------------------------------------------------------------ Step 1 */

function AccountStep({ t, locale, channels, policyLinks, notice, onStage }) {
    const googleEnabled = usePage().props.auth?.googleEnabled;
    const [visible, setVisible] = useState(false);
    const [shake, setShake] = useState(0);
    const [missing, setMissing] = useState({});
    const shakeBox = useShake(shake);
    const { data, setData, post, processing, errors } = useForm({
        name: "",
        email: "",
        phone: "",
        password: "",
        channel: channels.includes("whatsapp") ? "whatsapp" : "email",
        terms: false,
    });

    // Errors from the email form reopen it; a failed Google sign-up arrives as the notice.
    const formErrors = Object.entries(errors).some(([key, message]) => !(key === "email" && message === notice));
    const [showForm, setShowForm] = useState(!googleEnabled || formErrors);
    const refs = { name: useRef(null), email: useRef(null), phone: useRef(null), password: useRef(null), terms: useRef(null) };

    useEffect(() => {
        if (formErrors) setShowForm(true);
    }, [formErrors]);

    const ok = {
        name: data.name.trim().length > 1,
        email: EMAIL_LOOKS_RIGHT.test(data.email.trim()),
        phone: data.phone.replace(/\D/g, "").length >= 9,
        password: data.password.length >= 8,
        terms: data.terms,
    };
    const detailsOk = ok.name && ok.email && ok.phone;
    const ready = detailsOk && ok.password && ok.terms;

    // The logo moves to Details once name, email and phone look right, then to Password.
    useEffect(() => {
        onStage?.(detailsOk ? (ok.password ? 2 : 1) : 0);
    }, [detailsOk, ok.password]);

    const openForm = () => {
        setShowForm(true);
        requestAnimationFrame(() => refs.name.current?.focus());
    };

    const submit = (e) => {
        e.preventDefault();
        const gaps = Object.keys(ok).filter((key) => !ok[key]);
        if (gaps.length) {
            setMissing(Object.fromEntries(gaps.map((key) => [key, true])));
            setShake((n) => n + 1);
            refs[gaps[0]].current?.focus();
            return;
        }
        setMissing({});
        post("/register/account", { preserveScroll: true, onError: () => setShake((n) => n + 1) });
    };

    // What to show under a field: the server's message first, then a missing-field note.
    const note = (key) => (key === "email" && errors.email === notice ? null : errors[key]) || (missing[key] && !ok[key] ? t.need[key] : null);

    return (
        <>
            <FormError message={notice} className="mt-8" />

            {!showForm && (
                <>
                    {/* A full-page redirect to Google, not an Inertia visit. */}
                    <a href="/auth/google/redirect?intent=signup" className={`mt-8 ${choiceButton}`}>
                        <GoogleIcon size={20} />
                        <span>{t.google}</span>
                    </a>
                    <button type="button" onClick={openForm} className={`mt-3 ${choiceButton}`}>
                        <Mail size={20} aria-hidden="true" className="text-slate-500" />
                        <span>{t.withEmail}</span>
                    </button>
                    <p className="mt-4 text-center text-sm text-slate-500">
                        {t.googleTerms[0]}{" "}
                        <a href={policyLinks.terms || "#terms"} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-[#040D35]">
                            {t.googleTerms[1]}
                        </a>{" "}
                        {t.googleTerms[2]}{" "}
                        <a href={policyLinks.privacy || "#privacy"} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-[#040D35]">
                            {t.googleTerms[3]}
                        </a>
                        .
                    </p>
                </>
            )}

            {showForm && (
                <div ref={shakeBox}>
                    <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
                        <FormError message={errors.channel} />

                        <Field t={t} id="signup-name" label={t.name} error={note("name")}>
                            <div className="relative">
                                <input
                                    ref={refs.name}
                                    id="signup-name"
                                    type="text"
                                    required
                                    autoComplete="name"
                                    value={data.name}
                                    onChange={(e) => setData("name", e.target.value)}
                                    aria-invalid={Boolean(note("name"))}
                                    className={ok.name ? inputOk : inputClass}
                                />
                                {ok.name && <OkTick />}
                            </div>
                        </Field>

                        <Field t={t} id="signup-email" label={t.email} error={note("email")}>
                            <div className="relative">
                                <input
                                    ref={refs.email}
                                    id="signup-email"
                                    type="email"
                                    required
                                    autoComplete="email"
                                    placeholder="name@company.co.tz"
                                    value={data.email}
                                    onChange={(e) => setData("email", e.target.value)}
                                    aria-invalid={Boolean(note("email"))}
                                    className={ok.email ? inputOk : inputClass}
                                />
                                {ok.email && <OkTick />}
                            </div>
                        </Field>

                        <Field t={t} id="signup-phone" label={t.phone} hint={t.phoneHint} error={note("phone")}>
                            <div className="relative">
                                <input
                                    ref={refs.phone}
                                    id="signup-phone"
                                    type="tel"
                                    required
                                    autoComplete="tel"
                                    inputMode="tel"
                                    placeholder="0712 345 678"
                                    value={data.phone}
                                    onChange={(e) => setData("phone", e.target.value)}
                                    aria-invalid={Boolean(note("phone"))}
                                    className={ok.phone ? inputOk : inputClass}
                                />
                                {ok.phone && <OkTick />}
                            </div>
                        </Field>

                        <Field t={t} id="signup-password" label={t.password} hint={t.passwordHint} error={note("password")}>
                            <div className="relative">
                                <input
                                    ref={refs.password}
                                    id="signup-password"
                                    type={visible ? "text" : "password"}
                                    required
                                    minLength={8}
                                    autoComplete="new-password"
                                    value={data.password}
                                    onChange={(e) => setData("password", e.target.value)}
                                    aria-invalid={Boolean(note("password"))}
                                    className={`${inputClass} pr-12`}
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
                                        className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                                            data.password.length > i * 2 ? (ok.password ? "bg-[#2563EB]" : "bg-amber-500") : "bg-slate-200"
                                        }`}
                                    />
                                ))}
                            </div>
                        </Field>

                        {channels.length > 1 && (
                            <fieldset>
                                <legend className="text-sm font-semibold text-slate-800">{t.sendBy}</legend>
                                <div className="mt-2 grid grid-cols-2 gap-3">
                                    {channels.map((channel) => {
                                        const Icon = channel === "whatsapp" ? MessageCircle : Mail;
                                        const checked = data.channel === channel;
                                        const label = CHANNEL_LABEL[channel];
                                        return (
                                            <label
                                                key={channel}
                                                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-4 py-3 text-[15px] font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#040D35] ${
                                                    checked ? "border-[#040D35] bg-[#EBF3FE] text-[#040D35]" : "border-slate-300 text-slate-700 hover:border-slate-400"
                                                }`}
                                            >
                                                <input
                                                    type="radio"
                                                    name="channel"
                                                    value={channel}
                                                    checked={checked}
                                                    onChange={() => setData("channel", channel)}
                                                    className="sr-only"
                                                />
                                                <Icon size={18} aria-hidden="true" />
                                                {typeof label === "string" ? label : label[locale]}
                                            </label>
                                        );
                                    })}
                                </div>
                            </fieldset>
                        )}

                        <div>
                            <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-snug text-slate-700">
                                <input
                                    ref={refs.terms}
                                    type="checkbox"
                                    checked={data.terms}
                                    onChange={(e) => setData("terms", e.target.checked)}
                                    aria-invalid={Boolean(note("terms"))}
                                    className="mt-0.5 h-[18px] w-[18px] shrink-0 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                                />
                                <span>
                                    {t.agree[0]}{" "}
                                    <a href={policyLinks.terms || "#terms"} target="_blank" rel="noreferrer" className={textButton}>
                                        {t.agree[1]}
                                    </a>{" "}
                                    {t.agree[2]}{" "}
                                    <a href={policyLinks.privacy || "#privacy"} target="_blank" rel="noreferrer" className={textButton}>
                                        {t.agree[3]}
                                    </a>
                                    .
                                </span>
                            </label>
                            {note("terms") && (
                                <p role="alert" className="mt-1.5 text-sm text-rose-700">
                                    {note("terms")}
                                </p>
                            )}
                        </div>

                        <button type="submit" disabled={processing} className={`${primaryButton} ${ready || processing ? buttonOn : buttonOff}`}>
                            {processing ? <LoadingDots label={t.sending} /> : t.send}
                        </button>
                        {googleEnabled && (
                            <button type="button" onClick={() => setShowForm(false)} className={`${textButton} mx-auto block`}>
                                {t.otherWays}
                            </button>
                        )}
                    </form>
                </div>
            )}
        </>
    );
}

/* ------------------------------------------------------------------ Step 2 */

function VerifyStep({ t, signup, channels, onChecking }) {
    const inputRef = useRef(null);
    const [resendIn, setResendIn] = useState(signup.resendIn || 0);
    const [busy, setBusy] = useState(false);
    const [shake, setShake] = useState(0);
    const shakeBox = useShake(shake);
    const { data, setData, post, processing, errors, reset } = useForm({ code: "" });

    useEffect(() => {
        onChecking?.(processing);
    }, [processing]);

    useEffect(() => {
        setResendIn(signup.resendIn || 0);
    }, [signup.resendIn, signup.channel]);

    useEffect(() => {
        if (resendIn <= 0) return undefined;
        const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
        return () => clearTimeout(timer);
    }, [resendIn]);

    useEffect(() => {
        inputRef.current?.focus();
    }, [signup.channel]);

    const submit = (e) => {
        e.preventDefault();
        post("/register/verify", {
            preserveScroll: true,
            onError: () => {
                reset("code");
                setShake((n) => n + 1);
                inputRef.current?.focus();
            },
        });
    };

    const resend = (channel) => {
        setBusy(true);
        router.post("/register/resend", channel ? { channel } : {}, {
            preserveScroll: true,
            onFinish: () => setBusy(false),
            onSuccess: () => reset("code"),
        });
    };

    const otherChannel = channels.find((c) => c !== signup.channel);
    const [before, via, middle, to, after] = t.sent(signup.channel === "whatsapp" ? t.viaWhatsApp : t.viaEmail, signup.destination);
    const full = data.code.length === 6;

    return (
        <div className="mt-4">
            <p className="text-base leading-relaxed text-slate-600 sm:text-lg">
                {before}
                {via}
                {middle}
                <span className="font-semibold text-slate-900">{to}</span>
                {after}
            </p>

            <div ref={shakeBox}>
                <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
                    <Field t={t} id="signup-code" label={t.code} error={errors.code}>
                        <div className="relative">
                            <input
                                id="signup-code"
                                ref={inputRef}
                                type="text"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                pattern="[0-9]*"
                                maxLength={6}
                                value={data.code}
                                onChange={(e) => setData("code", e.target.value.replace(/\D/g, "").slice(0, 6))}
                                aria-invalid={Boolean(errors.code)}
                                placeholder="••••••"
                                className={`${full ? inputOk : inputClass} text-center text-2xl font-semibold tracking-[0.5em] tabular-nums placeholder:tracking-[0.5em]`}
                            />
                            {full && <OkTick />}
                        </div>
                    </Field>

                    <button type="submit" disabled={processing || !full} className={`${primaryButton} ${full || processing ? buttonOn : `${buttonOff} disabled:cursor-not-allowed`}`}>
                        {processing ? <LoadingDots label={t.checking} /> : t.verify}
                    </button>
                </form>
            </div>

            <div className="mt-8 space-y-3 border-t border-slate-200 pt-6 text-[15px] text-slate-600">
                <p>
                    {t.noCode}{" "}
                    <button type="button" onClick={() => resend()} disabled={busy || resendIn > 0} className={textButton}>
                        {resendIn > 0 ? t.againIn(resendIn) : t.again}
                    </button>
                </p>
                {otherChannel && (
                    <p>
                        <button type="button" onClick={() => resend(otherChannel)} disabled={busy || resendIn > 0} className={textButton}>
                            {otherChannel === "email" ? t.byEmail : t.byWhatsApp}
                        </button>
                    </p>
                )}
                <p>
                    <button type="button" onClick={() => router.post("/register/restart")} className={textButton}>
                        {t.change}
                    </button>
                </p>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ Bits */

function Field({ t, id, label, hint, error, children }) {
    return (
        <div>
            <div className="flex items-center gap-1.5">
                <label htmlFor={id} className="text-sm font-semibold text-slate-800">
                    {label}
                </label>
                {hint && <InfoTip label={t.about(label)}>{hint}</InfoTip>}
            </div>
            <div className="mt-2">{children}</div>
            {error && (
                <p role="alert" className="mt-1.5 text-sm text-rose-700">
                    {error}
                </p>
            )}
        </div>
    );
}

function FormError({ message, className = "" }) {
    if (!message) return null;
    return (
        <div role="alert" className={`flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 ${className}`}>
            <AlertCircle size={18} aria-hidden="true" className="mt-px shrink-0" />
            <span>{message}</span>
        </div>
    );
}
