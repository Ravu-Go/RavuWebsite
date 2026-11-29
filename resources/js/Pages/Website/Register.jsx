import { Link, router, useForm } from "@inertiajs/react";
import { AlertCircle, ArrowRight, Eye, EyeOff, LocateFixed, Mail, MapPin, MessageCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import WebsiteLayout from "../../Components/WebsiteLayout";
import workshopImg from "../../../imgs/fundRepairShop1.jpg";

// Used only when the server sends no categories; sent by name, never by id.
const DEFAULT_CATEGORIES = [
    "Spare Parts Dealers",
    "Motorcycle Workshops (Boda Boda & Bajaj)",
    "Vehicle Workshops & Garages",
    "Fuel & Energy Stations",
    "Insurance Providers & Brokers",
    "Vehicle Dealerships & Fleets",
    "Financial & Micro-credit Services",
    "Other Commercial Services",
].map((name) => ({ id: null, name }));

const STEPS = { account: 1, verify: 2, business: 3 };

const inputClass =
    "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-400 transition-colors focus:border-[#1864E8] focus:outline-none focus:ring-2 focus:ring-[#1864E8]/20";

const primaryButton =
    "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#00289A] px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-[#1864E8] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1864E8] disabled:cursor-wait disabled:opacity-70";

const textButton =
    "cursor-pointer rounded-sm text-[15px] font-semibold text-slate-800 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-[#00289A] hover:decoration-[#00289A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline";

const CHANNEL_LABEL = { whatsapp: "WhatsApp", email: "Email" };

export default function Register({ categories = [], policyLinks = {}, channels = ["email"], signup = { step: "account" }, flash }) {
    const step = signup?.step || "account";

    useEffect(() => {
        if (flash?.success) toast.success(flash.success);
    }, [flash?.success]);

    const heading = {
        account: { title: "Become a RAVU partner.", text: "Start with your sign-in details. Business details come after we confirm your contact." },
        verify: { title: "Enter your code.", text: null },
        business: { title: "Tell us about your business.", text: "This is what RAVU members see when they look for partners near them." },
    }[step];

    return (
        <WebsiteLayout>
            <section className="bg-white py-12 sm:py-16 lg:py-20">
                <div className="mx-auto grid max-w-7xl items-start gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-16 lg:px-10">
                    <div className="mx-auto w-full max-w-md lg:col-span-5 lg:mx-0 lg:max-w-none lg:py-6">
                        <p className="text-sm font-medium text-[#1864E8]">
                            Partner sign-up, step {STEPS[step]} of 3
                        </p>
                        <h1 className="mt-3 text-4xl font-bold leading-[1.05] tracking-[-0.03em] text-slate-950 text-balance sm:text-5xl">
                            {heading.title}
                        </h1>
                        {heading.text && (
                            <p className="mt-4 text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">{heading.text}</p>
                        )}

                        {step === "account" && <AccountStep channels={channels} policyLinks={policyLinks} />}
                        {step === "verify" && <VerifyStep signup={signup} channels={channels} />}
                        {step === "business" && <BusinessStep categories={categories} signup={signup} />}

                        {step === "account" && (
                            <p className="mt-8 text-[15px] text-slate-600">
                                Already a partner?{" "}
                                <Link href="/login" className={textButton}>
                                    Sign in
                                </Link>
                            </p>
                        )}
                    </div>

                    <div className="hidden lg:sticky lg:top-28 lg:col-span-7 lg:block">
                        <img
                            src={workshopImg}
                            alt="Mechanics at a RAVU partner workshop servicing a member's motorcycle"
                            decoding="async"
                            className="h-[min(760px,calc(100vh-9rem))] w-full rounded-3xl object-cover object-[35%_center]"
                        />
                    </div>
                </div>
            </section>
        </WebsiteLayout>
    );
}

/* ------------------------------------------------------------------ Step 1 */

function AccountStep({ channels, policyLinks }) {
    const [visible, setVisible] = useState(false);
    const { data, setData, post, processing, errors } = useForm({
        email: "",
        phone: "",
        password: "",
        channel: channels.includes("whatsapp") ? "whatsapp" : "email",
        terms: false,
    });

    const submit = (e) => {
        e.preventDefault();
        post("/register/account", { preserveScroll: true });
    };

    return (
        <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
            <FormError message={errors.terms || errors.channel} />

            <Field id="signup-email" label="Email" error={errors.email}>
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
                        className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-r-xl text-slate-500 transition-colors hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[#1864E8]"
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
                                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-4 py-3 text-[15px] font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#1864E8] ${
                                        checked
                                            ? "border-[#00289A] bg-[#EBF3FE] text-[#00289A]"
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
                    className="mt-0.5 h-[18px] w-[18px] shrink-0 rounded border-slate-300 text-[#00289A] focus:ring-[#1864E8]"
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
        </form>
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
                    {processing ? "Checking…" : "Verify and continue"}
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

/* ------------------------------------------------------------------ Step 3 */

function BusinessStep({ categories, signup }) {
    const availableCategories = categories.length > 0 ? categories : DEFAULT_CATEGORIES;
    const [locating, setLocating] = useState(false);
    const [locationError, setLocationError] = useState("");
    const { data, setData, post, processing, errors } = useForm({
        business_name: "",
        category_id: "",
        address: "",
        business_phone: "",
        latitude: "",
        longitude: "",
        name: "",
        position: "",
        preferred_communication: signup.channel === "email" ? "email" : "whatsapp",
    });

    const pinLocation = () => {
        if (!navigator.geolocation) {
            setLocationError("Your browser cannot share its location.");
            return;
        }
        setLocating(true);
        setLocationError("");
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
                setData((prev) => ({ ...prev, latitude: coords.latitude.toFixed(7), longitude: coords.longitude.toFixed(7) }));
                setLocating(false);
            },
            () => {
                setLocationError("Could not get your location. You can skip this.");
                setLocating(false);
            },
            { enableHighAccuracy: true, timeout: 10000 },
        );
    };

    const submit = (e) => {
        e.preventDefault();
        post("/register", {
            preserveScroll: true,
            onError: (errs) => {
                const first = Object.values(errs || {})[0];
                if (first) toast.error(first);
            },
        });
    };

    const categoryName =
        availableCategories.find((c) => String(c.id) === String(data.category_id))?.name || data.category_id;

    return (
        <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
            <p className="flex items-center gap-2 text-[15px] text-slate-600">
                <span className="font-semibold text-emerald-700">Confirmed:</span>{" "}
                {signup.channel === "whatsapp" ? `${signup.phone} on WhatsApp` : signup.email}
            </p>
            <FormError message={errors.email} />

            <Field id="biz-name" label="Business name" error={errors.business_name}>
                <input
                    id="biz-name"
                    type="text"
                    required
                    autoComplete="organization"
                    value={data.business_name}
                    onChange={(e) => setData("business_name", e.target.value)}
                    className={inputClass}
                />
            </Field>

            <Field id="biz-category" label="Category" hint="Pick one or type your own." error={errors.category_id}>
                <input
                    id="biz-category"
                    type="text"
                    required
                    list="business-category-options"
                    autoComplete="off"
                    placeholder="e.g. Motorcycle workshop"
                    value={categoryName}
                    onChange={(e) => {
                        const value = e.target.value;
                        const match = availableCategories.find((c) => c.name.toLowerCase() === value.trim().toLowerCase());
                        setData("category_id", match?.id ? String(match.id) : value);
                    }}
                    className={inputClass}
                />
                <datalist id="business-category-options">
                    {availableCategories.map((c) => (
                        <option key={c.id ?? c.name} value={c.name} />
                    ))}
                </datalist>
            </Field>

            <Field id="biz-address" label="Address" error={errors.address}>
                <input
                    id="biz-address"
                    type="text"
                    required
                    maxLength={255}
                    autoComplete="street-address"
                    placeholder="Street, area, city"
                    value={data.address}
                    onChange={(e) => setData("address", e.target.value)}
                    className={inputClass}
                />
            </Field>

            <div>
                <span className="block text-sm font-semibold text-slate-800">Map location <span className="font-normal text-slate-500">(optional)</span></span>
                {data.latitude && data.longitude ? (
                    <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-slate-300 px-4 py-3 text-[15px] text-slate-700">
                        <span className="flex items-center gap-2 tabular-nums">
                            <MapPin size={18} aria-hidden="true" className="text-[#1864E8]" />
                            {data.latitude}, {data.longitude}
                        </span>
                        <button type="button" onClick={() => setData((p) => ({ ...p, latitude: "", longitude: "" }))} className={textButton}>
                            Remove
                        </button>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={pinLocation}
                        disabled={locating}
                        className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-3 text-[15px] font-semibold text-slate-700 transition-colors hover:border-[#1864E8] hover:text-[#00289A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8] disabled:opacity-60"
                    >
                        <LocateFixed size={18} aria-hidden="true" />
                        {locating ? "Getting your location…" : "Use my current location"}
                    </button>
                )}
                <span className="mt-1.5 block text-sm text-slate-500">Only while you are at the business.</span>
                {(locationError || errors.latitude) && (
                    <span className="mt-1 block text-sm text-rose-700">{locationError || errors.latitude}</span>
                )}
            </div>

            <Field id="biz-phone" label="Business phone" optional hint="Leave blank to use your number." error={errors.business_phone}>
                <input
                    id="biz-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder={signup.phone}
                    value={data.business_phone}
                    onChange={(e) => setData("business_phone", e.target.value)}
                    className={inputClass}
                />
            </Field>

            <div className="grid gap-5 border-t border-slate-200 pt-6 sm:grid-cols-2">
                <Field id="contact-name" label="Your full name" error={errors.name}>
                    <input
                        id="contact-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={data.name}
                        onChange={(e) => setData("name", e.target.value)}
                        className={inputClass}
                    />
                </Field>
                <Field id="contact-position" label="Your role" optional error={errors.position}>
                    <input
                        id="contact-position"
                        type="text"
                        autoComplete="organization-title"
                        placeholder="e.g. Owner"
                        value={data.position}
                        onChange={(e) => setData("position", e.target.value)}
                        className={inputClass}
                    />
                </Field>
            </div>

            <button type="submit" disabled={processing} className={primaryButton}>
                {processing ? "Creating your account…" : "Create partner account"}
                {!processing && <ArrowRight size={18} aria-hidden="true" />}
            </button>
        </form>
    );
}

/* ------------------------------------------------------------------ Bits */

function Field({ id, label, hint, optional = false, error, children }) {
    return (
        <div>
            <label htmlFor={id} className="block text-sm font-semibold text-slate-800">
                {label}
                {optional && <span className="font-normal text-slate-500"> (optional)</span>}
            </label>
            <div className="mt-2">{children}</div>
            {hint && !error && <p className="mt-1.5 text-sm text-slate-500">{hint}</p>}
            {error && (
                <p role="alert" className="mt-1.5 text-sm text-rose-700">
                    {error}
                </p>
            )}
        </div>
    );
}

function FormError({ message }) {
    if (!message) return null;
    return (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertCircle size={18} aria-hidden="true" className="mt-px shrink-0" />
            <span>{message}</span>
        </div>
    );
}
