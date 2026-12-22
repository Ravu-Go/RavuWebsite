import WebsiteLayout from "../../Components/WebsiteLayout";
import CommunitySection from "../../Components/CommunitySection";
import {
    AppPromo,
    AudienceSection,
    Hero,
    MemberNetworkSection,
    StepsSection,
} from "../../Components/sections";

import { resolveMedia, useSiteContent } from "../../content";

export default function HowItWorks() {
    const { seo, hero, features, sides } = useSiteContent("howItWorks");
    const { memberNetwork } = useSiteContent("global");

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

            <StepsSection title="Three simple steps." steps={features} />

            <MemberNetworkSection network={memberNetwork} />

            <AudienceSection title={sides.title} highlight={sides.highlight} cards={sides.cards} />

            <AppPromo />

            <CommunitySection />
        </WebsiteLayout>
    );
}
