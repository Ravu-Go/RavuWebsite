import { router, usePage } from "@inertiajs/react";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import WebsiteLayout from "../WebsiteLayout";
import { useLocale } from "../../content/uiText";
import AuthChain from "./AuthChain";
import ForgotCard from "./ForgotCard";
import SignInCard from "./SignInCard";
import SignUpCard from "./SignUpCard";

/*
 * One chained page for /password/forgot, /login and /register. The three pages use this
 * as their persistent layout, so moving between them keeps the cards (and what was typed)
 * and only springs the chain across. Each move is a real visit that replaces the history
 * entry, so refresh and the back button land on the card that was showing.
 */
const PAGES = ["Website/ForgotPassword", "Website/Login", "Website/Register"];
const PATHS = ["/password/forgot", "/login", "/register"];

const TEXT = {
    en: { tabs: ["Forgot password", "Sign in", "Create account"], label: "Partner account", show: (name) => `Show ${name}` },
    sw: { tabs: ["Umesahau nenosiri", "Ingia", "Fungua akaunti"], label: "Akaunti ya mshirika", show: (name) => `Onyesha ${name}` },
};

export default function AuthShell() {
    const { component, props } = usePage();
    const t = TEXT[useLocale()];
    const fromPage = Math.max(0, PAGES.indexOf(component));
    const [active, setActive] = useState(fromPage);

    useEffect(() => setActive(fromPage), [fromPage]);

    useEffect(() => {
        if (props.flash?.success) toast.success(props.flash.success);
    }, [props.flash?.success]);

    const pick = (i) => {
        setActive(i);
        router.get(PATHS[i], {}, { preserveState: true, preserveScroll: true, replace: true });
    };

    return (
        <WebsiteLayout>
            <AuthChain
                active={active}
                onPick={pick}
                tabs={t.tabs}
                tabsLabel={t.label}
                showLabel={t.show}
                cards={[<ForgotCard key="forgot" />, <SignInCard key="signin" />, <SignUpCard key="signup" />]}
            />
        </WebsiteLayout>
    );
}

/* Each auth page renders nothing itself: the shell draws all three cards. */
export const authLayout = () => <AuthShell />;
