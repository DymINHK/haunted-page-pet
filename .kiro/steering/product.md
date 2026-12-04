# Product Steering — Haunted Page Pet

## What this is
An embeddable, interactive Halloween desktop-pet widget for personal blogs, visual galleries,
documentation sites (Hexo / Hugo / VitePress), and developer communities. Built for Kiroween 2026,
category **Costume Contest**.

## Who it is for
- Site and gallery owners who want a tactile, zero-backend interactive companion widget
- Visitors who click, drag, collapse, listen, and trigger community milestones together

## Product principles (apply in every change)
1. **The costume is functional.** Every haunted theme must change physical behaviour, dual-state
   visuals (idle & active states), floating texts, AND synthesized sounds together. A theme that
   only recolours the pet is a bug.
2. **Atmosphere never eats readability.** Spooky visuals must keep text contrast and
   interaction targets crisp across both dark and light host palettes. If fog or particles hide
   content, tone them down or confine them to transient milestone bursts.
3. **Zero external audio & zero third-party CDN requests.** All sound is synthesized live with
   the Web Audio API — zero `.mp3`/`.wav`/`.ogg` assets. Visual sprites are bespoke, locally
   bundled genuine-alpha WebP figurines paired with inline SVG fallbacks, requiring zero runtime
   CDN requests.
4. **Embed-first.** The widget must work when dropped into an arbitrary third-party page via
   Shadow DOM (`<script>`) or React (`<FunPetWidget />`): no global CSS pollution, no required
   backend, offline standalone mode by default, and clean z-index coexistence with host floating UI.
5. **Delight in small doses.** Milestone celebrations are full-screen but brief (`<= 2.8s`), and
   the Canvas used for them is created on demand and disposed of afterwards.
6. **Privacy by design.** No cookies, no tracking, no fingerprinting. State lives in
   `localStorage` under the `haunted_pet_` prefix only.

## Out of scope
- User accounts or login
- Mobile native apps or browser extensions
- Any runtime external audio or third-party CDN asset requests
