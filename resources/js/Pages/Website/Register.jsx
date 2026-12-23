import { Link, router, useForm, usePage } from "@inertiajs/react";
import { AlertCircle, ArrowRight, Eye, EyeOff, Mail, MessageCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import WebsiteLayout from "../../Components/WebsiteLayout";
import AuthSplit from "../../Components/AuthSplit";
import GoogleIcon from "../../Components/GoogleIcon";
import InfoTip from "../../Components/InfoTip";

const STEPS = { account: 1, verify: 2 };

const inputClass =
    "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-400 transition-colors focus:border-[#040D35] focus:outline-none focus:ring-2 focus:ring-[#040D35]/20";

const primaryButton =
    "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#040D35] px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-[#1A2563] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#040D35] disabled:cursor-wait disabled:opacity-70";

const textButton =
    "cursor-pointer rounded-sm text-[15px] font-semibold text-slate-800 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-[#040D35] hover:decoration-[#040D35] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#040D35] disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline";

const choiceButton =
    "flex w-full cursor-pointer items-center justify-center gap-3 rounded-full border border-slate-300 bg-white px-6 py-3 text-base font-semibold text-slate-900 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#040D35]";

const CHANNEL_LABEL = { whatsapp: "WhatsApp", email: "Email" };

export default function Register({ policyLinks = {}, channels = ["email"], signup = { step: "account" }, flash, notice = null }) {
    const step = signup?.step || "account";

    useEffect(() => {
        if (flash?.success) toast.success(flash.success);
    }, [flash?.success]);

    const title = step === "verify" ? "Enter your code." : "Become a RAVU partner.";

    return (
        <WebsiteLayout>
            <AuthSplit>
                <p className="text-sm font-medium text-[#040D35]">
                    Partner sign-up, step {STEPS[step] ?? 1} of 2
                </p>
                <h1 className="mt-3 text-4xl font-semibold leading-[1.05] tracking-[-0.03em] text-slate-950 text-balance sm:text-5xl">
                    {title}
                </h1>

                {step === "account" && <AccountStep channels={channels} policyLinks={policyLinks} notice={notice} />}
                {step === "verify" && <VerifyStep signup={signup} channels={channels} />}

                {step === "account" && (
                    <p className="mt-8 text-[15px] text-slate-600">
                        Already a partner?{" "}
                        <Link href="/login" className={textButton}>
                            Sign in
                        </Link>
                    </p>
                )}
            </AuthSplit>
        </WebsiteLayout>
    );
}

/* ------------------------------------------------------------------ Step 1 */

function AccountStep({ channels, policyLinks, notice }) {
    const googleEnabled = usePage().props.auth?.googleEnabled;
    const [visible, setVisible] = useState(false);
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
    const nameRef = useRef(null);

    useEffect(() => {
        if (formErrors) setShowForm(true);
    }, [formErrors]);

    const openForm = () => {
        setShowForm(true);
        requestAnimationFrame(() => nameRef.current?.focus());
    };

    const submit = (e) => {
        e.preventDefault();
        post("/register/account", { preserveScroll: true });
    };

    return (
        <>
            <FormError message={notice} className="mt-8" />

            {!showForm && (
                <>
                    {/* A full-page redirect to Google, not an Inertia visit. */}
                    <a
                        href="/auth/google/redirect?intent=signup"
                        className={`mt-8 ${choiceButton}`}
                    >
                        <GoogleIcon size={20} />
                        <span>Sign up with Google</span>
                    </a>
                    <button type="button" onClick={openForm} className={`mt-3 ${choiceButton}`}>
                        <Mail size={20} aria-hidden="true" className="text-slate-500" />
                        <span>Continue with email</span>
                    </button>
                    <p className="mt-4 text-center text-sm text-slate-500">
                        By signing up with Google you accept the{" "}
                        <a href={policyLinks.terms || "#terms"} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-[#040D35]">
                            partner terms
                        </a>{" "}
                        and{" "}
                        <a href={policyLinks.privacy || "#privacy"} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-[#040D35]">
                            privacy policy
                        </a>
                        .
                    </p>
                </>
            )}

            {showForm && (
                <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
                    <FormError message={errors.terms || errors.channel} />

                    <Field id="signup-name" label="Full name" error={errors.name}>
                        <input
                            ref={nameRef}
                            id="signup-name"
                            type="text"
                            required
                            autoComplete="name"
                            value={data.name}
                            onChange={(e) => setData("name", e.target.value)}
                            aria-invalid={Boolean(errors.name)}
                            className={inputClass}
                        />
                    </Field>

                    <Field id="signup-email" label="Email" error={errors.email !== notice ? errors.email : null}>
                        <input
                            id="signup-email"
                            type="email"
                            required
                            autoComplete="email"
                            placeholder="name@company.co.tz"
                            value={data.email}
                            onChange={(e) => setData("email", e.target.value)}
                            aria-invalid={Boolean(errors.email)}
                            className={inputClass}
                        />
                    </Field>

                    <Field id="signup-phone" label="Phone number" hint="Your WhatsApp number, e.g. 0712 345 678." error={errors.phone}>
                        <input
                            id="signup-phone"
                            type="tel"
                            required
                            autoComplete="tel"
                            inputMode="tel"
                            placeholder="0712 345 678"
                            value={data.phone}
                            onChange={(e) => setData("phone", e.target.value)}
                            aria-invalid={Boolean(errors.phone)}
                            className={inputClass}
                        />
                    </Field>

                    <Field id="signup-password" label="Password" hint="At least 8 characters." error={errors.password}>
                        <div className="relative">
                            <input
                                id="signup-password"
                                type={visible ? "text" : "password"}
                                required
                                minLength={8}
                                autoComplete="new-password"
                                value={data.password}
                                onChange={(e) => setData("password", e.target.value)}
                                aria-invalid={Boolean(errors.password)}
                                className={`${inputClass} pr-12`}
                            />
                            <button
                                type="button"
                                onClick={() => setVisible(!visible)}
                                className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-r-xl text-slate-500 transition-colors hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[#040D35]"
                                aria-label={visible ? "Hide password" : "Show password"}
                            >
                                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </Field>

                    {channels.length > 1 && (
                        <fieldset>
                            <legend className="text-sm font-semibold text-slate-800">Send my verification code by</legend>
                            <div className="mt-2 grid grid-cols-2 gap-3">
                                {channels.map((channel) => {
                                    const Icon = channel === "whatsapp" ? MessageCircle : Mail;
                                    const checked = data.channel === channel;
                                    return (
                                        <label
                                            key={channel}
                                            className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-4 py-3 text-[15px] font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#040D35] ${
                                                checked
                                                    ? "border-[#040D35] bg-[#EBF3FE] text-[#040D35]"
                                                    : "border-slate-300 text-slate-700 hover:border-slate-400"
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
                                            {CHANNEL_LABEL[channel]}
                                        </label>
                                    );
                                })}
                            </div>
                        </fieldset>
                    )}

                    <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-snug text-slate-700">
                        <input
                            type="checkbox"
                            checked={data.terms}
                            onChange={(e) => setData("terms", e.target.checked)}
                            className="mt-0.5 h-[18px] w-[18px] shrink-0 rounded border-slate-300 text-[#040D35] focus:ring-[#040D35]"
                        />
                        <span>
                            I agree to the{" "}
                            <a href={policyLinks.terms || "#terms"} target="_blank" rel="noreferrer" className={textButton}>
                                Terms
                            </a>{" "}
                            and{" "}
                            <a href={policyLinks.privacy || "#privacy"} target="_blank" rel="noreferrer" className={textButton}>
                                Privacy Policy
                            </a>
                            .
                        </span>
                    </label>

                    <button type="submit" disabled={processing} className={primaryButton}>
                        {processing ? "Sending code…" : "Send verification code"}
                        {!processing && <ArrowRight size={18} aria-hidden="true" />}
                    </button>
                    {googleEnabled && (
                        <button type="button" onClick={() => setShowForm(false)} className={`${textButton} mx-auto block`}>
                            Other ways to sign up
                        </button>
                    )}
                </form>
            )}
        </>
    );
}

/* ------------------------------------------------------------------ Step 2 */

function VerifyStep({ signup, channels }) {
    const inputRef = useRef(null);
    const [resendIn, setResendIn] = useState(signup.resendIn || 0);
    const [busy, setBusy] = useState(false);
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
        post("/register/verify", { preserveScroll: true, onError: () => reset("code") });
    };

    const resend = (channel) => {
        setBusy(true);
        router.post(
            "/register/resend",
            channel ? { channel } : {},
            { preserveScroll: true, onFinish: () => setBusy(false), onSuccess: () => reset("code") },
        );
    };

    const otherChannel = channels.find((c) => c !== signup.channel);
    const via = signup.channel === "whatsapp" ? "on WhatsApp" : "by email";

    return (
        <div className="mt-4">
            <p className="text-base leading-relaxed text-slate-600 sm:text-lg">
                We sent a 6-digit code {via} to <span className="font-semibold text-slate-900">{signup.destination}</span>. It
                expires in 10 minutes.
            </p>

            <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
                <Field id="signup-code" label="Verification code" error={errors.code}>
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
                        className={`${inputClass} text-center text-2xl font-semibold tracking-[0.5em] tabular-nums placeholder:tracking-[0.5em]`}
                    />
                </Field>

                <button type="submit" disabled={processing || data.code.length !== 6} className={primaryButton}>
                    {processing ? "Checking…" : "Verify and create account"}
                    {!processing && <ArrowRight size={18} aria-hidden="true" />}
                </button>
            </form>

            <div className="mt-8 space-y-3 border-t border-slate-200 pt-6 text-[15px] text-slate-600">
                <p>
                    Didn&apos;t get it?{" "}
                    <button type="button" onClick={() => resend()} disabled={busy || resendIn > 0} className={textButton}>
                        {resendIn > 0 ? `Send again in ${resendIn}s` : "Send again"}
                    </button>
                </p>
                {otherChannel && (
                    <p>
                        <button type="button" onClick={() => resend(otherChannel)} disabled={busy || resendIn > 0} className={textButton}>
                            {otherChannel === "email" ? "Get the code by email instead" : "Get the code on WhatsApp instead"}
                        </button>
                    </p>
                )}
                <p>
                    <button type="button" onClick={() => router.post("/register/restart")} className={textButton}>
                        Change email or phone
                    </button>
                </p>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ Bits */

function Field({ id, label, hint, optional = false, error, children }) {
    return (
        <div>
            <div className="flex items-center gap-1.5">
                <label htmlFor={id} className="text-sm font-semibold text-slate-800">
                    {label}
                    {optional && <span className="font-normal text-slate-500"> (optional)</span>}
                </label>
                {hint && <InfoTip label={`About ${label}`}>{hint}</InfoTip>}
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
