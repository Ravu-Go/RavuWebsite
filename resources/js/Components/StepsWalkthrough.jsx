import { useEffect, useRef, useState } from "react";
import {
    BadgeCheck,
    Building2,
    CircleCheck,
    FileText,
    Fuel,
    HeartPulse,
    MapPin,
    ShieldCheck,
    Store,
    UserRound,
    Wrench,
} from "lucide-react";
import logoImg from "../../imgs/Logo.png";
import { keyFor } from "../content";
import { useLocale } from "../content/uiText";

/**
 * How to join, as a phone walkthrough: the steps scroll on one side while a
 * phone stays in view and shows the screen for the step being read. The step
 * at the middle of the screen is the active one (IntersectionObserver only,
 * nothing is measured while scrolling). The screens are simple drawings, not
 * real app screens. Only transform and opacity animate.
 */

const WORDS = {
    en: {
        membership: "Membership for riders and drivers",
        downloading: "Downloading…",
        install: "Install",
        createAccount: "Create your account",
        fullName: "Full name",
        phone: "Phone number",
        nationalId: "National ID",
        submit: "Submit",
        detailsChecked: "Details checked",
        myMemberId: "My Member ID",
        ravuMember: "RAVU Member",
        verifiedMember: "Verified member",
        activeMember: "Active member",
        partnersNear: "Partners near you",
        showCounter: "Show at the counter",
        memberVerified: "Member verified",
        checksSeconds: "The partner checks it in seconds",
        thankYou: "Thank you",
        service: "Service",
        done: "Done",
        memberOffer: "RAVU member offer",
        applied: "Applied",
        youSave: "You save",
        regularCustomer: "Partner gains a regular customer",
        portal: "Partner Portal",
        registerBusiness: "Register your business",
        businessName: "Business name",
        category: "Business category",
        location: "Location",
        continue: "Continue",
        documents: "Documents",
        licence: "Business licence",
        registration: "Registration certificate",
        uploaded: "Uploaded",
        verification: "Verification",
        underReview: "Under review",
        approved: "Approved",
        approvedText: "Your business is approved on RAVU.",
        offerTitle: "Member offer",
        offer: "Offer",
        yourOffer: "Your offer",
        appliesTo: "Applies to",
        everything: "Everything at this business",
        saveOffer: "Save offer",
        teamBranches: "Team and branches",
        mainBranch: "Main branch",
        secondBranch: "Second branch",
        manager: "Manager",
        cashier: "Cashier",
        added: "Added",
        checkMemberId: "Check Member ID",
        offerApplied: "Offer applied",
    },
    sw: {
        membership: "Uanachama kwa waendeshaji na madereva",
        downloading: "Inapakua…",
        install: "Sakinisha",
        createAccount: "Fungua akaunti yako",
        fullName: "Jina kamili",
        phone: "Namba ya simu",
        nationalId: "Kitambulisho cha Taifa",
        submit: "Tuma",
        detailsChecked: "Taarifa zimehakikiwa",
        myMemberId: "Kitambulisho changu",
        ravuMember: "Mwanachama wa RAVU",
        verifiedMember: "Mwanachama aliyethibitishwa",
        activeMember: "Mwanachama hai",
        partnersNear: "Washirika karibu nawe",
        showCounter: "Onyesha kaunta",
        memberVerified: "Mwanachama amethibitishwa",
        checksSeconds: "Mshirika anakihakiki kwa sekunde chache",
        thankYou: "Asante",
        service: "Huduma",
        done: "Imekamilika",
        memberOffer: "Ofa ya mwanachama wa RAVU",
        applied: "Imetumika",
        youSave: "Unaokoa",
        regularCustomer: "Mshirika anapata mteja wa kudumu",
        portal: "Partner Portal",
        registerBusiness: "Sajili biashara yako",
        businessName: "Jina la biashara",
        category: "Aina ya biashara",
        location: "Mahali",
        continue: "Endelea",
        documents: "Nyaraka",
        licence: "Leseni ya biashara",
        registration: "Cheti cha usajili",
        uploaded: "Imepakiwa",
        verification: "Uhakiki",
        underReview: "Inakaguliwa",
        approved: "Imeidhinishwa",
        approvedText: "Biashara yako imeidhinishwa kwenye RAVU.",
        offerTitle: "Ofa kwa wanachama",
        offer: "Ofa",
        yourOffer: "Ofa yako",
        appliesTo: "Inahusu",
        everything: "Kila kitu kwenye biashara hii",
        saveOffer: "Hifadhi ofa",
        teamBranches: "Timu na matawi",
        mainBranch: "Tawi kuu",
        secondBranch: "Tawi la pili",
        manager: "Meneja",
        cashier: "Keshia",
        added: "Imeongezwa",
        checkMemberId: "Hakiki Kitambulisho",
        offerApplied: "Ofa imetumika",
    },
};

function Top({ children }) {
    return (
        <div className="ravu-pw-top">
            <img src={logoImg} alt="" />
            <span>{children}</span>
        </div>
    );
}

function Ok({ children, className = "" }) {
    return (
        <div className={`ravu-pw-ok ${className}`}>
            <CircleCheck aria-hidden="true" />
            {children}
        </div>
    );
}

function Scan({ w }) {
    return (
        <>
            <div className="ravu-pw-qr">
                <div className="ravu-pw-qrg" />
                <i />
            </div>
            <div className="ravu-pw-ver">
                <BadgeCheck aria-hidden="true" />
                {w}
            </div>
        </>
    );
}

function memberScreens(w) {
    return [
        <>
            <Top>RAVU</Top>
            <div className="ravu-pw-card">
                <div className="ravu-pw-app">
                    <img src={logoImg} alt="" />
                    <div>
                        <b>RAVU</b>
                        <div className="ravu-pw-muted">{w.membership}</div>
                    </div>
                </div>
                <div className="ravu-pw-bar"><i /></div>
                <div className="ravu-pw-muted mt-2">{w.downloading}</div>
            </div>
            <span className="ravu-pw-btn">{w.install}</span>
        </>,
        <>
            <Top>{w.createAccount}</Top>
            <div className="ravu-pw-card">
                <div className="ravu-pw-field">{w.fullName}</div>
                <div className="ravu-pw-field">{w.phone}</div>
                <div className="ravu-pw-field">{w.nationalId}</div>
                <span className="ravu-pw-btn">{w.submit}</span>
                <Ok>{w.detailsChecked}</Ok>
            </div>
        </>,
        <>
            <Top>{w.myMemberId}</Top>
            <div className="ravu-pw-mid">
                <div className="ravu-pw-mid-head">
                    <span className="ravu-pw-face"><UserRound aria-hidden="true" /></span>
                    <img src={logoImg} alt="" />
                </div>
                <b>{w.ravuMember}</b>
                <small>{w.verifiedMember}</small>
                <div className="ravu-pw-idn">RV ••• ••• •••</div>
                <span className="ravu-pw-act"><i />{w.activeMember}</span>
            </div>
        </>,
        <>
            <Top>{w.partnersNear}</Top>
            <div className="ravu-pw-map">
                <span className="ravu-pw-me" />
                <span className="ravu-pw-pin" style={{ left: "18%", top: "20%", "--d": "0.1s" }}><Wrench aria-hidden="true" /></span>
                <span className="ravu-pw-pin" style={{ left: "66%", top: "28%", "--d": "0.3s" }}><Fuel aria-hidden="true" /></span>
                <span className="ravu-pw-pin" style={{ left: "30%", top: "68%", "--d": "0.5s" }}><ShieldCheck aria-hidden="true" /></span>
                <span className="ravu-pw-pin" style={{ left: "72%", top: "70%", "--d": "0.7s" }}><HeartPulse aria-hidden="true" /></span>
            </div>
        </>,
        <>
            <Top>{w.showCounter}</Top>
            <Scan w={w.memberVerified} />
            <div className="ravu-pw-muted mt-1.5 text-center">{w.checksSeconds}</div>
        </>,
        <>
            <Top>{w.thankYou}</Top>
            <div className="ravu-pw-card">
                <div className="ravu-pw-rc"><span>{w.service}</span><span>{w.done}</span></div>
                <div className="ravu-pw-rc"><span>{w.memberOffer}</span><span className="ravu-pw-green">{w.applied}</span></div>
            </div>
            <div className="ravu-pw-gain">
                <div><UserRound aria-hidden="true" />{w.youSave}</div>
                <div><Store aria-hidden="true" />{w.regularCustomer}</div>
            </div>
        </>,
    ];
}

function partnerScreens(w) {
    return [
        <>
            <Top>{w.portal}</Top>
            <div className="ravu-pw-card">
                <b className="ravu-pw-h">{w.registerBusiness}</b>
                <div className="ravu-pw-field">{w.businessName}</div>
                <div className="ravu-pw-field">{w.category}</div>
                <div className="ravu-pw-field">{w.location}</div>
                <span className="ravu-pw-btn">{w.continue}</span>
            </div>
        </>,
        <>
            <Top>{w.documents}</Top>
            {[w.licence, w.registration].map((label, i) => (
                <div key={label} className="ravu-pw-card ravu-pw-doc" style={{ "--d": `${0.3 + i * 0.6}s` }}>
                    <span className="ravu-pw-doc-icon"><FileText aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                        <b>{label}</b>
                        <div className="ravu-pw-bar"><i /></div>
                    </div>
                    <CircleCheck className="ravu-pw-doc-tick" aria-hidden="true" />
                </div>
            ))}
        </>,
        <>
            <Top>{w.verification}</Top>
            <div className="ravu-pw-card ravu-pw-review">
                <span className="ravu-pw-biz"><Building2 aria-hidden="true" /></span>
                <b>{w.businessName}</b>
                <div className="ravu-pw-badges">
                    <span className="ravu-pw-badge ravu-pw-badge-wait">{w.underReview}</span>
                    <span className="ravu-pw-badge ravu-pw-badge-ok"><BadgeCheck aria-hidden="true" />{w.approved}</span>
                </div>
                <Ok className="ravu-pw-ok-late">{w.approvedText}</Ok>
            </div>
        </>,
        <>
            <Top>{w.offerTitle}</Top>
            <div className="ravu-pw-card">
                <div className="ravu-pw-label">{w.offer}</div>
                <div className="ravu-pw-field ravu-pw-typing"><span>{w.yourOffer}</span><i /></div>
                <div className="ravu-pw-label mt-3">{w.appliesTo}</div>
                <div className="ravu-pw-field">{w.everything}</div>
                <span className="ravu-pw-btn">{w.saveOffer}</span>
            </div>
        </>,
        <>
            <Top>{w.teamBranches}</Top>
            {[
                { icon: MapPin, title: w.mainBranch, sub: w.manager },
                { icon: UserRound, title: w.cashier, sub: w.mainBranch },
                { icon: MapPin, title: w.secondBranch, sub: w.manager },
                { icon: UserRound, title: w.cashier, sub: w.secondBranch },
            ].map((row, i) => {
                const Icon = row.icon;
                return (
                    <div key={i} className="ravu-pw-card ravu-pw-person" style={{ "--d": `${0.15 + i * 0.3}s` }}>
                        <span className="ravu-pw-doc-icon"><Icon aria-hidden="true" /></span>
                        <div className="min-w-0 flex-1">
                            <b>{row.title}</b>
                            <div className="ravu-pw-muted">{row.sub}</div>
                        </div>
                        <span className="ravu-pw-added">{w.added}</span>
                    </div>
                );
            })}
        </>,
        <>
            <Top>{w.checkMemberId}</Top>
            <Scan w={w.memberVerified} />
            <Ok className="ravu-pw-ok-center">{w.offerApplied}</Ok>
        </>,
    ];
}

export default function StepsWalkthrough({ steps = [], variant = "member" }) {
    const locale = useLocale();
    const w = WORDS[locale] ?? WORDS.en;
    const screens = variant === "partner" ? partnerScreens(w) : memberScreens(w);
    const [active, setActive] = useState(0);
    const listRef = useRef(null);
    const stickRef = useRef(null);

    useEffect(() => {
        const list = listRef.current;
        if (!list || typeof IntersectionObserver === "undefined") return undefined;
        let observer;
        // Wide screens: the step at the middle of the screen is active. On
        // phones the phone mock sits at the top, so the reading line is set
        // low in the space under it, and the active step stays in view.
        // Measured once and on resize, never while scrolling.
        const watch = () => {
            observer?.disconnect();
            let rootMargin = "-45% 0px -45% 0px";
            if (window.matchMedia("(max-width: 1023px)").matches) {
                const stick = stickRef.current;
                const top = parseFloat(getComputedStyle(stick).top) + stick.offsetHeight;
                const line = Math.round(top + (window.innerHeight - top) * 0.82);
                rootMargin = `-${line}px 0px -${Math.max(window.innerHeight - line - 2, 0)}px 0px`;
            }
            observer = new IntersectionObserver(
                (entries) => {
                    entries.forEach((entry) => {
                        if (entry.isIntersecting) setActive(Number(entry.target.dataset.step));
                    });
                },
                { rootMargin },
            );
            list.querySelectorAll("[data-step]").forEach((el) => observer.observe(el));
        };
        watch();
        let timer;
        const onResize = () => {
            clearTimeout(timer);
            timer = setTimeout(watch, 200);
        };
        window.addEventListener("resize", onResize);
        return () => {
            observer?.disconnect();
            clearTimeout(timer);
            window.removeEventListener("resize", onResize);
        };
    }, [steps.length]);

    return (
        <div className="ravu-pw mt-10 sm:mt-14">
            <div ref={stickRef} className="ravu-pw-stick" aria-hidden="true">
                <div className="ravu-pw-glow" />
                <div className="ravu-pw-frame">
                    <div className="ravu-pw-phone">
                        <div className="ravu-pw-notch" />
                        <div className="ravu-pw-screen">
                            {screens.slice(0, Math.max(steps.length, 1)).map((screen, i) => (
                                <div key={i} className={`ravu-pw-sc ${i === active ? "is-on" : ""}`}>
                                    {screen}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            <ol ref={listRef} className="ravu-pw-steps">
                {steps.map((step, i) => (
                    <li
                        key={keyFor(step, i)}
                        data-step={i}
                        className={`ravu-pw-step ${i === active ? "is-on" : ""}`}
                        aria-current={i === active ? "step" : undefined}
                    >
                        <span className="ravu-pw-n">{i + 1}</span>
                        <h3 className="mt-4 text-2xl font-semibold tracking-[-0.02em] text-slate-950 sm:mt-5 lg:text-[32px] lg:leading-tight">
                            {step.title}
                        </h3>
                        <p className="mt-2.5 max-w-md text-base leading-relaxed text-slate-600 sm:text-lg">{step.text}</p>
                        <div className="ravu-pw-prog" aria-hidden="true">
                            {steps.map((_, k) => (
                                <i key={k} className={k <= i ? "is-f" : ""} />
                            ))}
                        </div>
                    </li>
                ))}
            </ol>
        </div>
    );
}
