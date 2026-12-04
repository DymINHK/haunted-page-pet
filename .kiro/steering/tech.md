# Tech Steering — Haunted Page Pet

## Stack
- TypeScript (strict) + React 18+ + Vite 5.4+
- Web Audio API for 100% live sound synthesis; Canvas 2D for milestone effects
- Locally bundled genuine-alpha WebP figurines + sanitized inline SVG fallbacks
- Shadow DOM (`haunted-page-pet.iife.js`) for style-isolated single-script embedding
- `localStorage` for standalone persistence; optional multi-runtime API kit in `examples/backend-api/`
- Tests: Node 24 built-in test runner (`node --test tests/*.test.mjs`)

## Hard rules
1. **Zero external audio files & zero runtime CDN dependencies.** Every sound is synthesized at
   runtime from oscillators, shared noise buffers, biquad filters, and gain envelopes. Every visual
   asset is bundled locally (inline in the embed bundle, local static chunk in Vite). Reject any
   external `.mp3`/`.wav` or third-party CDN URL.
2. **Genuine Alpha sprites only.** Pet artwork must carry true `RGBA` alpha transparency with clean
   edges—never checkerboard backgrounds or opaque boxes. Inline SVG fallbacks are sanitized before
   DOM insertion.
3. **Sanitise before DOM.** All floating texts, SVG strings, and counter inputs are validated and
   clamped; never inject unsanitised user input into the DOM.
4. **Rate-limit interaction.** Client-side and server-side: more than 120 clicks in 10s triggers a
   30s cooldown. Counter deltas are validated and clamped (`1..40`) before they are applied or sent.
5. **Clean up effects.** Any Canvas or AudioNode graph created for an effect must be stopped,
   disconnected, and removed from the DOM when the effect ends. No leaked canvases or orphaned nodes.
6. **Business day = Beijing time (UTC+8), day boundary 04:00.** Theme rotation and daily
   counters use this definition everywhere; do not use local midnight.
7. **Accessibility floor & modern browser baseline.** Target modern browsers (native HTML
   `popover="auto"`, Pointer Events, CSS `@layer`, `dvh`, `prefers-reduced-motion`). Interactive
   elements keep visible `:focus-visible` focus, the pet can be muted, and `[ L ]` hotkey ignores
   focused text inputs.

## Conventions
- Storage keys are prefixed `haunted_pet_`
- Theme definitions are data (`FunTheme` objects), not per-theme React components
- Sound recipes are pure deterministic audio-graph builders keyed by `(soundProfile, variant, combo)`
