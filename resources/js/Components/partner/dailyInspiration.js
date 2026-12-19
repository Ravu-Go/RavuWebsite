/*
 * The short inspirational line on the partner dashboard greeting.
 *
 * Messages follow the business type chosen in Business Registration (the RAVU app's business types,
 * matched by name). A new one is picked each day: the pick is seeded by the local date and the business,
 * so it stays the same all day, changes tomorrow, and differs between partners.
 */

const GENERAL = [
    "Every member you serve today is a chance to earn a customer for life.",
    "Great service is remembered long after the price is forgotten.",
    "Small kindnesses at your counter build big reputations.",
    "Today is a fresh chance to make someone's day a little easier.",
    "Your care is what turns a visit into a recommendation.",
    "Keep showing up. Steady work builds a strong business.",
    "The best advert for your business is a happy customer.",
];

const MESSAGES = {
    "maintenance & repairs": [
        "Every vehicle you fix keeps a family moving. Keep up the great work.",
        "Good work under the bonnet builds trust that lasts for years.",
        "A job done right the first time is the best advert you have.",
        "Your skill keeps riders and drivers safe on the road today.",
        "Every smooth ride out of your workshop starts with your care.",
        "Precision today means peace of mind for your customers tomorrow.",
        "The road runs better because of hands like yours.",
    ],
    "spare parts": [
        "The right part at the right time gets someone back on the road.",
        "Honest advice and genuine parts keep customers coming back.",
        "Every part you sell keeps a vehicle, and a livelihood, moving.",
        "Your knowledge saves customers time, money and worry.",
        "Quality parts, fair prices, happy customers. That is your edge.",
        "A well-stocked counter and a friendly word go a long way.",
        "You help keep the wheels turning. Make it a great day.",
    ],
    insurance: [
        "Every cover you write is peace of mind for a family.",
        "Protection is a promise. Thank you for keeping it.",
        "You help people face tomorrow with confidence.",
        "Clear advice today saves heartache later.",
        "Trust is built one honest conversation at a time.",
        "When the unexpected happens, your work makes all the difference.",
        "Helping people feel secure is work worth being proud of.",
    ],
    "legal assistance": [
        "Every question you answer helps someone stand on firmer ground.",
        "Fair advice changes lives. Thank you for giving it.",
        "Your guidance turns worry into a clear way forward.",
        "Justice starts with people willing to help. That is you.",
        "Patience and clarity are gifts to every client you meet.",
        "Standing up for others is work that truly matters.",
        "Each case you take on is someone's peace of mind.",
    ],
    "health & welfare": [
        "Your care today helps someone feel better tomorrow.",
        "Every patient you welcome with kindness heals a little faster.",
        "Health is wealth, and you help people protect it.",
        "A gentle word can be as powerful as any medicine.",
        "Thank you for looking after the people who keep us moving.",
        "Your compassion makes a real difference in every visit.",
        "Caring for others is the noblest work there is.",
    ],
    "training & business": [
        "Every skill you teach opens a new door for someone.",
        "You are building the leaders and entrepreneurs of tomorrow.",
        "Knowledge shared is knowledge multiplied. Keep teaching.",
        "Each lesson today plants a seed for someone's success.",
        "Growth starts with learning, and you make it possible.",
        "Your guidance helps good ideas become strong businesses.",
        "Invest in people today and watch them shine tomorrow.",
    ],
};

/** A small, stable string hash (FNV-1a), so the same day and business always give the same message. */
function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

export function dailyInspiration(businessType, seed = "", date = new Date()) {
    const list = MESSAGES[String(businessType || "").trim().toLowerCase()] || GENERAL;
    const day = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

    return list[hash(`${day}|${seed}`) % list.length];
}
