import { useForm, usePage } from "@inertiajs/react";
import { useRef, useState } from "react";
import { useLocale } from "../../content/uiText";
import { useChain } from "./AuthChain";
import {
    CardTitle,
    EMAIL_LOOKS_RIGHT,
    Field,
    Kicker,
    LoadingDots,
    Notice,
    OkTick,
    blueLink,
    buttonOff,
    buttonOn,
    inputClass,
    inputOk,
    localise,
    primaryButton,
    useShake,
} from "./authUi";

const TEXT = {
    en: {
        portal: "Partner Portal",
        title: "Reset your password",
        info: "We'll email a secure reset link if an account exists for that address.",
        email: "Email",
        send: "Send reset link",
        sending: "Sending",
        need: "Enter the email address you signed up with.",
        remembered: "Remembered it?",
        back: "Back to sign in",
    },
    sw: {
        portal: "Lango la Washirika",
        title: "Badilisha nenosiri",
        info: "Tutakutumia kiungo salama cha kubadilisha nenosiri ikiwa akaunti ya barua pepe hiyo ipo.",
        email: "Barua pepe",
        send: "Tuma kiungo",
        sending: "Inatuma",
        need: "Weka barua pepe uliyojisajili nayo.",
        remembered: "Umekumbuka?",
        back: "Rudi kuingia",
    },
};

/* The forgot-password card. The "link sent" note only shows while /password/forgot is open. */
export default function ForgotCard() {
    const page = usePage();
    const own = page.component === "Website/ForgotPassword";
    const locale = useLocale();
    const t = TEXT[locale];
    const { go } = useChain();
    const emailRef = useRef(null);
    const [missing, setMissing] = useState(false);
    const [shake, setShake] = useState(0);
    const shakeBox = useShake(shake);
    const { data, setData, post, processing, errors } = useForm({ email: "" });
    const ok = EMAIL_LOOKS_RIGHT.test(data.email.trim());

    const submit = (e) => {
        e.preventDefault();
        if (!ok) {
            setMissing(true);
            setShake((n) => n + 1);
            emailRef.current?.focus();
            return;
        }
        setMissing(false);
        post("/password/forgot", {
            preserveScroll: true,
            onError: () => {
                setShake((n) => n + 1);
                emailRef.current?.focus();
            },
        });
    };

    const error = localise(errors.email, locale) || (missing && !ok ? t.need : null);

    return (
        <>
            <Kicker info={t.info} infoLabel={t.title}>
                {t.portal}
            </Kicker>
            <CardTitle>{t.title}</CardTitle>
            <Notice>{own ? localise(page.props.status, locale) : null}</Notice>

            <div ref={shakeBox}>
                <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
                    <Field id="forgot-email" label={t.email} error={error}>
                        <div className="relative">
                            <input
                                ref={emailRef}
                                id="forgot-email"
                                type="email"
                                autoComplete="email"
                                placeholder="name@company.co.tz"
                                value={data.email}
                                onChange={(e) => setData("email", e.target.value)}
                                aria-invalid={Boolean(error)}
                                className={ok ? inputOk : inputClass}
                            />
                            {ok && <OkTick />}
                        </div>
                    </Field>
                    <button type="submit" disabled={processing} className={`${primaryButton} ${ok || processing ? buttonOn : buttonOff}`}>
                        {processing ? <LoadingDots label={t.sending} /> : t.send}
                    </button>
                </form>
            </div>

            <p className="mt-6 text-center text-[15px] text-slate-600">
                {t.remembered}{" "}
                <a
                    href="/login"
                    onClick={(e) => {
                        e.preventDefault();
                        go(1);
                    }}
                    className={blueLink}
                >
                    {t.back}
                </a>
            </p>
        </>
    );
}
