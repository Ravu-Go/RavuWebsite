---
name: RAVU website
description: Membership site for Tanzania's riders, drivers and vehicle owners, and the businesses that serve them
colors:
  ravu-navy: "#00289A"
  action-blue: "#1864E8"
  action-blue-hover: "#2F76F0"
  ink: "#020617"
  body-slate: "#475569"
  label-slate: "#475569"
  ground-white: "#FFFFFF"
  ground-mist: "#F6F8FB"
  tint-blue: "#EBF3FE"
  night-navy: "#050B17"
  stats-panel: "#08132A"
  link-sky: "#38BDF8"
typography:
  display:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "4.5rem"
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-0.035em"
  section-heading:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.75rem"
    fontWeight: 700
    lineHeight: 1.06
    letterSpacing: "-0.03em"
  card-heading:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.4rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.025em"
  lede:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.625
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    letterSpacing: "0.2em"
rounded:
  card: "24px"
  badge: "10px"
  pill: "9999px"
spacing:
  section-y: "96px"
  section-y-lg: "112px"
  gutter: "20px"
  gutter-lg: "40px"
  container: "1280px"
components:
  button-primary:
    backgroundColor: "{colors.ravu-navy}"
    textColor: "{colors.ground-white}"
    rounded: "{rounded.pill}"
    padding: "14px 28px"
  button-primary-hover:
    backgroundColor: "{colors.action-blue}"
  button-close:
    backgroundColor: "{colors.action-blue}"
    textColor: "{colors.ground-white}"
    rounded: "{rounded.pill}"
    padding: "14px 28px"
  link-secondary:
    textColor: "{colors.ink}"
  card:
    backgroundColor: "{colors.ground-white}"
    rounded: "{rounded.card}"
  store-badge:
    backgroundColor: "#000000"
    textColor: "{colors.ground-white}"
    rounded: "{rounded.badge}"
---

# Design System: RAVU website

## Overview

A plain, bright membership site read mostly on phones, outdoors, between trips. The home page sets the pattern every public page follows: one centred claim with its action, the page's own photograph full width beneath it, then one thing per screen. Colour is restrained (white and pale mist grounds, navy and one action blue), and the page closes on a dark navy band with the pilot facts and the footer. RAVU's own photography and app screens carry the personality; the interface stays quiet around them.

## Colors

### Primary
- **RAVU navy `#00289A`**: primary buttons, links in the scroll cards, the Chat with us button.
- **Action blue `#1864E8`**: hover states, the active underline in the card list, check marks, the footer's closing button, card labels.

### Neutral
- **Ink `#020617`** for headings, **body slate `#475569`** for body copy and small caps labels on white and mist.
- **Mist `#F6F8FB`** for bands such as the scroll-card section; **tint blue `#EBF3FE`** for discount badges and icon discs.
- **Night navy `#050B17`** for the footer and the stats band's base, **stats panel `#08132A`** behind the pilot figures, **sky `#38BDF8`** for links on dark.

### Named Rules
- **One colour per heading.** Headings never switch colour mid-line; emphasis comes from size and weight.
- **Targets are labelled as targets.** Discount figures read "up to" and carry "target" where the partners have not signed.

## Typography

Inter throughout (brand commitment), self-hosted through the build.

### Hierarchy
- Hero h1: 4.5rem desktop, 2.6rem phone, bold, tight tracking, balanced lines.
- Section h2: up to 2.75rem, bold. Card h3 in the scroll section: up to 2.4rem.
- Lede: 1.25rem; body 1rem (15px in dense lists); small caps label 0.75rem with 0.2em tracking, used once above a section heading as on the home page.
- Body copy uses `text-wrap: pretty`, headings `text-wrap: balance` (app.css).

## Layout

- Container 1280px with 20px gutters (40px from lg). Sections 64–112px vertical padding.
- **Page order (all public pages):** hero (centred text, actions, full-bleed photo), three-point strip, pinned scroll cards (left column pinned, one card per screen on desktop with scroll snapping), the page's own sections, the app split section (phones 7/12, text 5/12), the stats band, the footer.
- Phones: no pinning; each card shows its photo on top. Stats stack to one column under 480px.

## Elevation & Depth

Mostly flat: hairline borders (`slate-200/80`) on white cards, a soft offset shadow under the app phones and the floating buttons only. No glass, no gradients as decoration.

## Shapes

24px radius on cards and photos, pills for buttons, chips and the Chat with us button, 10px on store badges.

## Components

### Buttons
- Primary: navy pill, white text, arrow icon; hover action blue. Secondary: underlined text link beside it.
- Store badges: black, 1px `#A6A6A6` border, Apple and Google Play marks; non-link "Coming soon" until store URLs are set (`global.appLinks`).

### Cards / Containers
- Scroll cards (`StickyShowcase`): white card, label + discount badge row, large heading, description, divided check list, navy pill action.
- No cards inside cards; inner groups use a top or left divider instead.

### Floating actions
- Bottom right on every public page: navy "Chat with us" pill (WhatsApp, number in `global.chat`), and a round back-to-top button that appears after one screen of scrolling.

### Footer
- Closing row (heading, one action, partner link), the RAVU name large with a factual line, three link columns, legal row.
