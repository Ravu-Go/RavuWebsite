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
        menu: "Menu",
        menuSections: {
            "/": [["ecosystem", "What is RAVU?"], ["members", "Members in the centre"], ["steps", "Four simple steps"], ["who", "Who RAVU is for"]],
            "/membership": [["who", "Who it's for"], ["why-join", "Why join RAVU"], ["how-to-join", "How to join"]],
            "/partners": [["why-partner", "Why partner with RAVU"], ["how-to-apply", "How to become a partner"]],
            "/about-ravu": [["story", "Our story"], ["vision", "Vision and mission"], ["how-we-work", "How we work"], ["journey", "From Dar es Salaam to Africa"]],
            "/support": [["joining", "Joining"], ["member-id", "Member ID"], ["benefits", "Using benefits"], ["team", "Reach the RAVU team"]],
        },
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
        menu: "Menyu",
        menuSections: {
            "/": [["ecosystem", "RAVU ni nini?"], ["members", "Wanachama katikati"], ["steps", "Hatua nne rahisi"], ["who", "RAVU ni ya nani"]],
            "/membership": [["who", "Ni ya nani"], ["why-join", "Kwa nini ujiunge na RAVU"], ["how-to-join", "Jinsi ya kujiunga"]],
            "/partners": [["why-partner", "Kwa nini ushirikiane na RAVU"], ["how-to-apply", "Jinsi ya kuwa mshirika"]],
            "/about-ravu": [["story", "Hadithi yetu"], ["vision", "Dira na dhamira"], ["how-we-work", "Jinsi tunavyofanya kazi"], ["journey", "Kutoka Dar es Salaam hadi Afrika"]],
            "/support": [["joining", "Kujiunga"], ["member-id", "Kitambulisho"], ["benefits", "Kutumia faida"], ["team", "Wasiliana na timu ya RAVU"]],
        },
    },
};

/** The visitor's language for the public pages: "en" (default) or "sw". */
export function useLocale() {
    return usePage().props.site?.locale === "sw" ? "sw" : "en";
}

export function useUiText() {
    return TEXT[useLocale()];
}
