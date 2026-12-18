/**
 * What a business does, so the sidebar and the Overview show only what applies to it.
 *
 * One business, one dashboard: products and services are capabilities of the same partner account,
 * never separate accounts. The business says which it offers in Business Profile (offer_types); a
 * business that has not said yet, but already lists offerings, gets the kinds it lists. A brand-new
 * business that has said nothing sees both, so nothing it may need is hidden.
 */
export function businessCapabilities(business, offerings = []) {
    const declared = business?.offer_types || [];
    const listed = new Set(offerings.filter((o) => o.status === "active").map((o) => o.kind));
    const has = (kind) => declared.includes(kind) || listed.has(kind);
    const nothingKnown = declared.length === 0 && listed.size === 0;

    return {
        products: nothingKnown || has("product"),
        services: nothingKnown || has("service"),
        benefits: true,
    };
}
