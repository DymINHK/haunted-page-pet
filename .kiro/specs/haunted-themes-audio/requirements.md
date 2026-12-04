# Requirements — Haunted Themes & Audio

## R1 Flagship Dual-State Theme System
As a visitor, I want each haunted costume to transform the pet's art, physical behaviour,
bilingual personality, and live synthesized soundscape.
- THE SYSTEM SHALL ship 4 deeply crafted flagship themes:
  1. **Ghost Cat** (`spectral-float`)
  2. **Pumpkin Pal** (`crack-heal`)
  3. **Vampire Bat** (`inverted-hang`)
  4. **Haunted Lantern** (`combo-glow`)
- Each theme SHALL provide bespoke dual-state Alpha WebP artwork (`idleSprite` &
  `activeSprite`), a sanitized inline SVG fallback, accent/glow colours, bilingual (`en`/`zh`)
  names, action words, floating-text banks, a distinct physical behaviour profile, and at
  least 2 synthesized Web Audio sound recipes.
- WHEN the Beijing (UTC+8) 04:00 business day rolls over THE SYSTEM SHALL rotate the default
  theme deterministically so no theme repeats within any 3 consecutive days.
- A visitor SHALL be able to switch themes manually via an accessible popover picker; the
  choice SHALL persist.

## R2 Zero-Asset Web Audio Synthesis
As a site owner, I want rich Halloween audio with zero external audio files to host or break.
- THE SYSTEM SHALL synthesize 100% of sounds at runtime using the Web Audio API
  (oscillators, shared noise buffers, biquad filters, LFOs, delay feedback, gain envelopes)
  and SHALL make ZERO network requests for `.mp3`, `.wav`, or `.ogg` audio files.
- WHEN a visitor mutes the widget THE SYSTEM SHALL stay silent and persist the choice.
- Sounds SHALL only start after a user gesture (browser autoplay policy).

## Theme Sound Recipes
- **Ghost Cat**: (1) sine-glide ghost wail with delay echo; (2) formant-filtered soft synth mew
- **Pumpkin Pal**: (1) lowpass-swept noise burst pop + punchy thump; (2) hollow wooden knock
- **Vampire Bat**: (1) AM LFO high-frequency wing flutter; (2) descending FM ultrasonic screech
- **Haunted Lantern**: (1) twin-bandpass woody shrine knock; (2) combo-pitched filtered flame whoosh
