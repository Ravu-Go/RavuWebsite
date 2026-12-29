import { router, useForm, usePage } from "@inertiajs/react";
import { Eye, EyeOff, Mail, MessageCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import GoogleIcon from "../GoogleIcon";
import { useLocale } from "../../content/uiText";
import { useChain } from "./AuthChain";
import {
    CardTitle,
    EMAIL_LOOKS_RIGHT,
    Field,
    FormError,
    Kicker,
    LoadingDots,
    OkTick,
    blueLink,
    buttonOff,
    buttonOn,
    choiceButton,
    inputClass,
    inputOk,
    primaryButton,
    textButton,
    useShake,
} from "./authUi";

const STEPS = { account: 1, verify: 2 };

const TEXT = {
    en: {
        stepOf: (n) => `Partner sign-up, step ${n} of 2`,
        titleAccount: "Become a RAVU partner.",
        titleVerify: "Enter your code",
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
        stepOf: (n) => `Usajili wa mshirika, hatua ${n} kati ya 2`,
        titleAccount: "Kuwa mshirika wa RAVU.",
        titleVerify: "Weka msimbo wako",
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

const CHANNEL_LABEL = { whatsapp: "WhatsApp", email: { en: "Email", sw: "Barua pepe" } };

/* The sign-up card: the account form, then the code step. */
export default function SignUpCard() {
    const { policyLinks = {}, channels = ["email"], signup = { step: "account" }, notice: pageNotice } = usePage().props;
    const own = usePage().component === "Website/Register";
    const notice = own ? pageNotice : null;
    const step = signup?.step || "account";
    const locale = useLocale();
    const t = TEXT[locale];
    const { go } = useChain();

    return (
        <>
            <Kicker>{t.stepOf(STEPS[step] ?? 1)}</Kicker>
            <CardTitle>{step === "verify" ? t.titleVerify : t.titleAccount}</CardTitle>

            {step === "account" && <AccountStep t={t} locale={locale} channels={channels} policyLinks={policyLinks} notice={notice} />}
            {step === "verify" && <VerifyStep t={t} signup={signup} channels={channels} />}

            {step === "account" && (
                <p className="mt-6 text-center text-[15px] text-slate-600">
                    {t.haveAccount}{" "}
                    <a
                        href="/login"
                        onClick={(e) => {
                            e.preventDefault();
                            go(1);
                        }}
                        className={blueLink}
                    >
                        {t.signIn}
                    </a>
                </p>
            )}
        </>
    );
}

/* ------------------------------------------------------------------ Step 1 */

function AccountStep({ t, locale, channels, policyLinks, notice }) {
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
            <FormError message={notice} className="mt-5" />

            {!showForm && (
                <>
                    {/* A full-page redirect to Google, not an Inertia visit. */}
                    <a href="/auth/google/redirect?intent=signup" className={`mt-6 ${choiceButton}`}>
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
                    <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
                        <FormError message={errors.channel} />

                        <Field id="signup-name" label={t.name} error={note("name")}>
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

                        <Field id="signup-email" label={t.email} error={note("email")}>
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

                        <Field id="signup-phone" label={t.phone} hint={t.phoneHint} hintLabel={t.about(t.phone)} error={note("phone")}>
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

                        <Field id="signup-password" label={t.password} hint={t.passwordHint} hintLabel={t.about(t.password)} error={note("password")}>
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

function VerifyStep({ t, signup, channels }) {
    const inputRef = useRef(null);
    const [resendIn, setResendIn] = useState(signup.resendIn || 0);
    const [busy, setBusy] = useState(false);
    const [shake, setShake] = useState(0);
    const shakeBox = useShake(shake);
    const { data, setData, post, processing, errors, reset } = useForm({ code: "" });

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
                <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
                    <Field id="signup-code" label={t.code} error={errors.code}>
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
