/// <reference types="vite/client" />
/**
 * Attaches locally bundled genuine-alpha WebP figurine assets onto `FunTheme`
 * definitions for browser/Vite builds (and the inline Shadow DOM embed bundle).
 */

import type { FunTheme } from '../lib/fun-themes';
import ghostCatIdleUrl from '../assets/pets/ghost-cat-idle.webp';
import ghostCatActiveUrl from '../assets/pets/ghost-cat-active.webp';
import pumpkinPalIdleUrl from '../assets/pets/pumpkin-pal-idle.webp';
import pumpkinPalActiveUrl from '../assets/pets/pumpkin-pal-active.webp';
import vampireBatIdleUrl from '../assets/pets/vampire-bat-idle.webp';
import vampireBatActiveUrl from '../assets/pets/vampire-bat-active.webp';
import hauntedLanternIdleUrl from '../assets/pets/haunted-lantern-idle.webp';
import hauntedLanternActiveUrl from '../assets/pets/haunted-lantern-active.webp';
import hauntedOrbUrl from '../assets/pets/haunted-orb.webp';

export const PET_SPRITE_MAP: Record<string, { idle: string; active: string }> = {
  'ghost-cat': { idle: ghostCatIdleUrl, active: ghostCatActiveUrl },
  'pumpkin-pal': { idle: pumpkinPalIdleUrl, active: pumpkinPalActiveUrl },
  'vampire-bat': { idle: vampireBatIdleUrl, active: vampireBatActiveUrl },
  'haunted-lantern': { idle: hauntedLanternIdleUrl, active: hauntedLanternActiveUrl },
};

export const HAUNTED_ORB_SPRITE = hauntedOrbUrl;

export function attachBuiltInSprites(themes: readonly FunTheme[]): FunTheme[] {
  return themes.map((theme) => {
    const builtin = PET_SPRITE_MAP[theme.id];
    if (!builtin) return theme;
    return {
      ...theme,
      idleSprite: theme.idleSprite ?? builtin.idle,
      activeSprite: theme.activeSprite ?? builtin.active,
    };
  });
}
