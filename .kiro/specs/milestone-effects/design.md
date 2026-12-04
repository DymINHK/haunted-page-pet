# Design — Milestone Effects

## Engine (`fun-easter-eggs.ts`)
- Crossing detection (`checkMilestoneCrossing(prev, next)`) returns the highest milestone
  satisfying `prev < m <= next`; never fires on initial hydration.
- Creates a single `<canvas data-haunted-milestone="true">` (`position: fixed; inset: 0;
  pointer-events: none; z-index: 9500`) on demand, runs a `requestAnimationFrame` loop with
  bounded `devicePixelRatio` (`<= 2`) and viewport-scaled particle budget, then cleans up
  all listeners and removes the Canvas element.
- Effect variants:
  - `520`: Luminous rose-gold & violet fireflies drifting upward
  - `666` (Headline): Layered volumetric mist sprites + soft moonlight radial flash + carved glowing pumpkin-rune rain
  - `888`: Shimmering molten-amber talisman coin downpour
  - `1314`: Amethyst & moonlight starfield sparkle with ghost comet trails
  - `9999`: Combined nocturnal finale (mist + comet trails + golden pumpkin downpour)

## Performance Guardrails
- Particle count scales smoothly with viewport area and halves under `prefers-reduced-motion`.
- Automatically pauses frame progress while `document.visibilityState === 'hidden'`.
