import { usePage } from "@inertiajs/react";

/**
 * Short interface words on the public pages that are not part of the editable
 * content (store badges, small labels). Page copy lives in resources/content.
 */
const TEXT = {
    en: {
        getItOn: "Get it on",
        downloadOn: "Download on the",
        backToTop: "Back to top",
        chatWithUs: "Chat with us",
        registerInterest: "Register interest",
        whoHelps: "Who helps:",
        next: "Next",
        exploreWays: "Explore the ways RAVU supports its members",
        businessType: "Business type",
        all: "All",
        product: "Product",
        service: "Service",
        limited: "Limited availability",
        save: "Save",
        appliesAll: "Everything at this business",
        appliesSelected: "Selected products and services",
        minPurchase: "On purchases from",
        until: "Until",
        fourSteps: "Four simple steps.",
        howItWorks: "How it works",
        menuExplore: "Explore",
        menuMembers: "For members",
        menuBusiness: "For business",
        menuCompany: "Company",
        partnerCardTitle: "Reach verified riders, drivers and vehicle owners.",
    },
    sw: {
        getItOn: "Ipate kwenye",
        downloadOn: "Pakua kwenye",
        backToTop: "Rudi juu",
        chatWithUs: "Ongea nasi",
        registerInterest: "Onyesha nia yako",
        whoHelps: "Wanaosaidia:",
        next: "Inayofuata",
        exploreWays: "Angalia njia ambazo RAVU inawasaidia wanachama wake",
        businessType: "Aina ya biashara",
        all: "Zote",
        product: "Bidhaa",
        service: "Huduma",
        limited: "Zinapatikana kwa uchache",
        save: "Okoa",
        appliesAll: "Kila kitu kwenye biashara hii",
        appliesSelected: "Bidhaa na huduma zilizochaguliwa",
        minPurchase: "Kwa manunuzi kuanzia",
        until: "Hadi",
        fourSteps: "Hatua nne rahisi.",
        howItWorks: "Jinsi inavyofanya kazi",
        menuExplore: "Gundua",
        menuMembers: "Kwa wanachama",
        menuBusiness: "Kwa biashara",
        menuCompany: "Kampuni",
        partnerCardTitle: "Wafikie waendeshaji, madereva na wamiliki wa vyombo waliothibitishwa.",
    },
};

/** The visitor's language for the public pages: "en" (default) or "sw". */
export function useLocale() {
    return usePage().props.site?.locale === "sw" ? "sw" : "en";
}

export function useUiText() {
    return TEXT[useLocale()];
}
