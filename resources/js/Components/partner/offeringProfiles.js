/*
 * How Products & Services adapts to the business type a partner chose in Business Registration.
 *
 * Each profile names what the business usually adds first, the words the add/edit form uses,
 * suggested categories, and the pricing models that make sense. Everything still saves into the
 * same offering fields, so a partner can always pick the other kind or type their own category.
 * Types are matched by name (the RAVU app's business types); anything else uses the general profile.
 */

const ALL_PRICING = ["fixed", "starting_from", "range", "quote", "free"];

const GENERAL = {
    primary: null,
    intro: "List the products and services your business provides, one by one.",
    empty: "Add your first product or service, such as an oil change or a set of tyres. Add more any time.",
    product: {
        name: "Product name",
        namePlaceholder: "e.g. Car tyre 175/65 R14",
        description: "What is included, sizes or brands.",
        categories: [],
        price: "Regular price",
    },
    service: {
        name: "Service name",
        namePlaceholder: "e.g. Oil change",
        description: "What is included and how long it takes.",
        categories: [],
        price: "Price",
        pricing: ALL_PRICING,
        defaultPricing: "fixed",
    },
};

const PROFILES = {
    "maintenance & repairs": {
        primary: "service",
        intro: "List the repairs and servicing you do, and any parts or products you sell.",
        empty: "Add your first service, such as an oil change or a brake check. Add parts you sell as products.",
        service: {
            namePlaceholder: "e.g. Full service, oil change, wheel alignment",
            description: "What the job includes, which vehicles, and how long it takes.",
            categories: ["Servicing", "Engine", "Brakes", "Tyres & wheels", "Electrical", "Body & paint", "Car wash"],
        },
        product: {
            namePlaceholder: "e.g. Engine oil 10W-40, 4 litres",
            categories: ["Oils & fluids", "Tyres", "Batteries", "Accessories"],
        },
    },
    "spare parts": {
        primary: "product",
        intro: "List the parts you sell, and services such as fitting if you offer them.",
        empty: "Add your first part, such as brake pads or a battery. Add fitting as a service if you do it.",
        product: {
            name: "Part name",
            namePlaceholder: "e.g. Front brake pads, Bajaj Boxer",
            description: "Brand, part number and which vehicles it fits.",
            categories: ["Engine parts", "Brakes", "Tyres & tubes", "Batteries", "Lights & electrical", "Body parts", "Accessories"],
        },
        service: {
            namePlaceholder: "e.g. Part fitting",
            categories: ["Fitting", "Diagnostics"],
        },
    },
    insurance: {
        primary: "service",
        intro: "List the insurance covers you offer RAVU members.",
        empty: "Add your first cover, such as third-party motor insurance.",
        service: {
            name: "Cover name",
            namePlaceholder: "e.g. Third-party motor cover",
            description: "What it covers, who can buy it and for how long.",
            categories: ["Motor", "Health", "Life", "Personal accident", "Property", "Business"],
            price: "Premium",
            pricing: ["fixed", "starting_from", "range", "quote"],
            defaultPricing: "starting_from",
        },
        product: {
            namePlaceholder: "e.g. Insurance sticker holder",
        },
    },
    "legal assistance": {
        primary: "service",
        intro: "List the legal services you offer RAVU members.",
        empty: "Add your first service, such as a consultation or help with a traffic case.",
        service: {
            namePlaceholder: "e.g. First consultation, traffic case representation",
            description: "What you handle, what the client brings and how long it takes.",
            categories: ["Consultation", "Traffic cases", "Contracts", "Documents & notary", "Business registration"],
            price: "Fee",
            pricing: ["fixed", "starting_from", "range", "quote", "free"],
            defaultPricing: "quote",
        },
        product: {
            namePlaceholder: "e.g. Contract template pack",
        },
    },
    "health & welfare": {
        primary: null,
        intro: "List the care you provide and the health products you sell.",
        empty: "Add your first service, such as a general check-up, or a product your pharmacy sells.",
        service: {
            namePlaceholder: "e.g. General check-up, eye test",
            description: "What is included, who it is for and how long it takes.",
            categories: ["Clinic", "Dental", "Eye care", "Lab tests", "Wellness"],
            price: "Fee",
        },
        product: {
            namePlaceholder: "e.g. First aid kit",
            description: "Brand, size or strength.",
            categories: ["Pharmacy", "First aid", "Eyewear", "Wellness products"],
        },
    },
    "training & business": {
        primary: "service",
        intro: "List the courses, training and business services you offer.",
        empty: "Add your first course or service, such as driving lessons or safety training.",
        service: {
            name: "Course or service name",
            namePlaceholder: "e.g. Motorcycle driving course",
            description: "What it covers, how long it runs and what members get at the end.",
            categories: ["Driving lessons", "Safety training", "Business skills", "Financial literacy", "Certification"],
            price: "Fee",
        },
        product: {
            namePlaceholder: "e.g. Highway Code handbook",
            categories: ["Books & materials"],
        },
    },
};

/** The profile for a business type, filled in from the general one. */
export function offeringProfile(businessType) {
    const own = PROFILES[String(businessType || "").trim().toLowerCase()] || {};

    return {
        ...GENERAL,
        ...own,
        product: { ...GENERAL.product, ...(own.product || {}) },
        service: { ...GENERAL.service, ...(own.service || {}) },
    };
}
