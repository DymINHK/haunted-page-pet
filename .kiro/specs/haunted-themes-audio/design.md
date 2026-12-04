# Design — Haunted Themes & Audio

## Theme Data Model (`fun-themes.ts`)
```ts
export type PetBehaviour = 'spectral-float' | 'crack-heal' | 'inverted-hang' | 'combo-glow';
export type SoundProfile = 'ghost-cat' | 'pumpkin-pal' | 'vampire-bat' | 'haunted-lantern';

export interface FunTheme {
  id: string;
  name: { en: string; zh: string };
  subtitle: { en: string; zh: string };
  actionWord: { en: string; zh: string };
  accentColor: string;
  glowColor: string;
  secondaryColor: string;
  behaviour: PetBehaviour;
  soundProfile: SoundProfile;
  floatTexts: { en: string[]; zh: string[] };
  idleSprite?: string;
  activeSprite?: string;
  svgFallback: string;
}
```
Themes are pure data objects rendered through one unified widget pipeline, making daily
rotation, manual switching, and custom site themes effortless.

## Deterministic 3-Day Non-Repeating Rotation (`fun-cst.ts`)
- Starting from a fixed epoch (`2026-01-01`), each Beijing business day deterministically
  selects from the `(N - 2)` themes not used on `day - 1` or `day - 2`. With `N = 4` themes,
  every day picks from 2 valid non-repeating candidates, guaranteeing zero repeats inside any
  3-day window across a full year and beyond.

## Web Audio Sound Engine (`fun-sound.ts`)
- Lazily creates a single `AudioContext`, resumed on first user pointer/keyboard gesture.
- Allocates one shared 1.5s white-noise `AudioBuffer` reused across all noise recipes.
- Routes every recipe through a master `GainNode` for mute/volume control and disconnects
  all temporary nodes on `ended` / timer completion.
