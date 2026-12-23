import WebsiteLayout from "../../Components/WebsiteLayout";
import {
    AppPromo,
    AudienceSection,
    Hero,
    MemberNetworkSection,
    StepsSection,
} from "../../Components/sections";

import { resolveMedia, useSiteContent } from "../../content";
import { useUiText } from "../../content/uiText";

export default function HowItWorks() {
    const { seo, hero, features, sides } = useSiteContent("howItWorks");
    const { memberNetwork } = useSiteContent("global");
    const t = useUiText();

    return (
        <WebsiteLayout seo={seo}>
            {/* ---------------------------------------------------------- HERO */}
            <Hero
                eyebrow={hero.eyebrow}
                title={hero.title}
                highlight={hero.highlight}
                text={hero.text}
                primary={hero.primaryCta}
                secondary={hero.secondaryCta}
                media={resolveMedia(hero.image)}
                mediaAlt={hero.imageAlt}
            />

            <StepsSection eyebrow={t.howItWorks} items={features} />

            <MemberNetworkSection network={memberNetwork} />

            <AudienceSection title={sides.title} highlight={sides.highlight} cards={sides.cards} />

            <AppPromo />

        </WebsiteLayout>
    );
}
