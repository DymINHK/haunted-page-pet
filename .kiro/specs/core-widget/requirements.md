# Requirements — Core Widget

## R1 Embeddable widget
As a site owner, I want to add the pet to my page with one script tag or one React
component, so that I need no backend and no build changes.
- WHEN the widget is loaded on a page THE SYSTEM SHALL render the pet with zero
  network requests for external audio files or third-party CDN resources.
- WHEN the host page uses its own CSS THE SYSTEM SHALL NOT leak global styles into it
  (via Shadow DOM in script-embed mode and `@layer haunted-pet` + `.hpp-*` prefix in React mode).
- WHEN the host page includes floating controls at the bottom-right THE SYSTEM SHALL
  position itself with configurable offset and clean `z-index` layering to avoid overlap.

## R2 Click interaction
As a visitor, I want clicking the pet to feel responsive and rewarding.
- WHEN a visitor clicks the pet THE SYSTEM SHALL increment the counter, transition
  the pet sprite to its active state briefly, play the active theme's synthesized sound,
  and show a floating text from the theme's bilingual (`en` / `zh`) text bank.
- WHEN clicks exceed 120 within 10 seconds THE SYSTEM SHALL enter a 30-second
  cooldown, show a visual cooldown timer ring, and ignore further clicks until expiry.

## R3 Dragging
As a visitor, I want to move the pet out of my way.
- WHEN a pointer moves less than 5px THE SYSTEM SHALL treat the gesture as a click.
- WHEN a visitor drags the pet THE SYSTEM SHALL follow the pointer, clamp to the
  viewport, snap to the nearest edge on release, and persist viewport-relative ratios.

## R4 Collapsed form and hotkey
- WHEN a visitor collapses the widget THE SYSTEM SHALL shrink it to a small round
  haunted crystal orb that can be re-expanded with one click.
- WHEN a visitor presses the `L` key outside text inputs THE SYSTEM SHALL register a click interaction.

## R5 Persistence and modes
- THE SYSTEM SHALL persist counter, position, mute, language, and theme preference in
  `localStorage` under the `haunted_pet_` prefix (standalone mode).
- WHERE an API endpoint or custom transport is configured THE SYSTEM SHALL batch clicks
  (40 per request, 1.2s debounce) and reconcile with server counts, falling back to
  standalone behaviour on network failure.
- Daily counters SHALL roll over on the Beijing (UTC+8) 04:00 business-day boundary.
