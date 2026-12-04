/**
 * Persistence and cross-instance event sync for widget preferences:
 * theme selection ('auto' or theme ID), mute state, collapsed orb state, and UI language.
 */

export type WidgetLanguage = 'en' | 'zh';

export interface WidgetPreferences {
  themeId: string; // 'auto' or a specific theme ID
  muted: boolean;
  collapsed: boolean;
  lang: WidgetLanguage;
}

export const PREFERENCE_CHANGE_EVENT = 'haunted-pet:preference-change';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getStorage(custom?: StorageLike | null): StorageLike | null {
  if (custom !== undefined) return custom;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getPreferenceStorageKey(storagePrefix = 'haunted_pet_'): string {
  return `${storagePrefix}prefs_v1`;
}

export function loadPreferences(
  storagePrefix = 'haunted_pet_',
  defaults: Partial<WidgetPreferences> = {},
  storage?: StorageLike | null,
): WidgetPreferences {
  const base: WidgetPreferences = {
    themeId: defaults.themeId ?? 'auto',
    muted: defaults.muted ?? false,
    collapsed: defaults.collapsed ?? false,
    lang: defaults.lang ?? 'en',
  };

  const store = getStorage(storage);
  if (!store) return base;

  try {
    const raw = store.getItem(getPreferenceStorageKey(storagePrefix));
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<WidgetPreferences> | null;
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      themeId: typeof parsed.themeId === 'string' && parsed.themeId ? parsed.themeId : base.themeId,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : base.muted,
      collapsed: typeof parsed.collapsed === 'boolean' ? parsed.collapsed : base.collapsed,
      lang: parsed.lang === 'zh' || parsed.lang === 'en' ? parsed.lang : base.lang,
    };
  } catch {
    return base;
  }
}

export function savePreferences(
  prefs: WidgetPreferences,
  storagePrefix = 'haunted_pet_',
  storage?: StorageLike | null,
): void {
  const store = getStorage(storage);
  if (store) {
    try {
      store.setItem(getPreferenceStorageKey(storagePrefix), JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }

  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent(PREFERENCE_CHANGE_EVENT, {
        detail: { storagePrefix, prefs },
      }),
    );
  }
}
