import { Link, router, useForm } from "@inertiajs/react";
import { AlertCircle, ArrowRight, Eye, EyeOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import WebsiteLayout from "../../Components/WebsiteLayout";
import workshopImg from "../../../imgs/fundRepairShop1.jpg";

function GoogleIcon({ size = 16 }) {
    return (
        <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
            <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
        </svg>
    );
}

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
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00289A] text-base font-semibold text-white">
            {initial}
        </div>
    );
}

export default function Login({ flash, auth, status }) {
    const remembered = auth?.rememberedProfile || null;

    const [visible, setVisible] = useState(false);
    const passwordRef = useRef(null);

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

    const handleSubmit = (e) => {
        e.preventDefault();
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
                            : role === "partner_reviewer"
                              ? "/partner-management"
                              : "/partner-dashboard",
                    );
                }
            },
            onError: () => {
                reset("password");
            },
        });
    };

    const firstName = remembered?.name?.split(/[\s(]/)[0] || "";
    const lastSeen = timeAgo(remembered?.last_login_at);
    const googleLabel =
        remembered?.provider === "google" && firstName
            ? `Continue as ${firstName}`
            : "Continue with Google";

    const inputClass =
        "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-400 transition-colors focus:border-[#1864E8] focus:outline-none focus:ring-2 focus:ring-[#1864E8]/20";

    return (
        <WebsiteLayout>
            <section className="bg-white py-12 sm:py-16 lg:py-20">
                <div className="mx-auto grid max-w-7xl items-stretch gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-16 lg:px-10">
                    <div className="mx-auto w-full max-w-md lg:col-span-5 lg:mx-0 lg:max-w-none lg:py-6">
                        <p className="text-sm font-medium text-[#1864E8]">
                            RAVU Partner Portal
                        </p>
                        <h1 className="mt-3 text-4xl font-bold leading-[1.05] tracking-[-0.03em] text-slate-950 text-balance sm:text-5xl">
                            {remembered
                                ? `Welcome back${firstName ? `, ${firstName}` : ""}.`
                                : "Sign in to RAVU."}
                        </h1>
                        <p className="mt-4 text-base leading-relaxed text-slate-600 text-pretty sm:text-lg">
                            For insurance, parts, garage and fuel partners, and
                            the RAVU team.
                        </p>

                        {status && (
                            <p
                                role="status"
                                className="mt-6 rounded-xl bg-[#EBF3FE] px-4 py-3 text-sm text-[#00289A]"
                            >
                                {status}
                            </p>
                        )}

                        {remembered && (
                            <div className="mt-8 flex items-center gap-3 border-y border-slate-200 py-4">
                                <Avatar profile={remembered} />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-[15px] font-semibold text-slate-950">
                                        {remembered.name || remembered.email}
                                    </p>
                                    <p className="truncate text-sm text-slate-600">
                                        {remembered.provider === "google"
                                            ? "Google"
                                            : "Email and password"}
                                        {lastSeen ? `, last signed in ${lastSeen}` : ""}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleForgetProfile}
                                    className="shrink-0 cursor-pointer rounded-sm text-sm font-semibold text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-[#00289A] hover:decoration-[#00289A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8]"
                                >
                                    Not you?
                                </button>
                            </div>
                        )}

                        {(errors.email || flash?.error) && (
                            <div
                                role="alert"
                                className="mt-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
                            >
                                <AlertCircle size={18} aria-hidden="true" className="mt-px shrink-0" />
                                <span>{errors.email || flash.error}</span>
                            </div>
                        )}

                        {/* Google sign-in is a full-page redirect, not an Inertia visit. */}
                        <a
                            href={googleHref}
                            className="mt-8 flex w-full items-center justify-center gap-3 rounded-full border border-slate-300 bg-white px-6 py-3 text-base font-semibold text-slate-900 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1864E8]"
                        >
                            <GoogleIcon size={20} />
                            <span>{googleLabel}</span>
                        </a>

                        <div className="my-7 flex items-center gap-4 text-sm text-slate-500">
                            <span className="h-px flex-1 bg-slate-200" />
                            <span>or use your email</span>
                            <span className="h-px flex-1 bg-slate-200" />
                        </div>

                        <form className="space-y-5" onSubmit={handleSubmit}>
                            <div>
                                <label
                                    htmlFor="login-email"
                                    className="block text-sm font-semibold text-slate-800"
                                >
                                    Email
                                </label>
                                <input
                                    id="login-email"
                                    type="email"
                                    required
                                    autoComplete="email"
                                    value={data.email}
                                    onChange={(e) => setData("email", e.target.value)}
                                    placeholder="name@company.co.tz"
                                    aria-invalid={Boolean(errors.email)}
                                    className={`mt-2 ${inputClass}`}
                                />
                            </div>

                            <div>
                                <div className="flex items-baseline justify-between gap-4">
                                    <label
                                        htmlFor="login-password"
                                        className="block text-sm font-semibold text-slate-800"
                                    >
                                        Password
                                    </label>
                                    <Link
                                        href="/password/forgot"
                                        className="rounded-sm text-sm font-medium text-[#00289A] underline decoration-[#00289A]/30 underline-offset-4 hover:decoration-[#00289A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8]"
                                    >
                                        Forgot password?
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
                            </div>

                            <label className="flex w-fit cursor-pointer select-none items-center gap-2.5 text-[15px] text-slate-700">
                                <input
                                    type="checkbox"
                                    checked={data.remember}
                                    onChange={(e) => setData("remember", e.target.checked)}
                                    className="h-[18px] w-[18px] rounded border-slate-300 text-[#00289A] focus:ring-[#1864E8]"
                                />
                                <span>Keep me signed in</span>
                            </label>

                            <button
                                type="submit"
                                disabled={processing}
                                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#00289A] px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-[#1864E8] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1864E8] disabled:cursor-wait disabled:opacity-70"
                            >
                                {processing ? "Signing in…" : "Sign in"}
                                {!processing && <ArrowRight size={18} aria-hidden="true" />}
                            </button>
                        </form>

                        <p className="mt-8 text-[15px] text-slate-600">
                            New partner?{" "}
                            <Link
                                href="/register"
                                className="rounded-sm font-semibold text-slate-900 underline decoration-slate-300 underline-offset-4 hover:text-[#00289A] hover:decoration-[#00289A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1864E8]"
                            >
                                Register your business
                            </Link>
                        </p>
                    </div>

                    <div className="hidden lg:col-span-7 lg:block">
                        <img
                            src={workshopImg}
                            alt="Mechanics at a RAVU partner workshop servicing a member's motorcycle"
                            decoding="async"
                            className="h-full max-h-[760px] w-full rounded-3xl object-cover object-[35%_center]"
                        />
                    </div>
                </div>
            </section>
        </WebsiteLayout>
    );
}
