export { FunPetWidget } from './components/FunPetWidget';
export type { FunPetWidgetProps, ApiTelemetryEvent } from './components/FunPetWidget';

export {
  HAUNTED_THEMES,
  validateInlineSvg,
  getThemeLabel,
  type FunTheme,
  type PetBehaviour,
  type LocalizedText,
} from './lib/fun-themes';

export {
  HauntedSoundEngine,
  sharedSoundEngine,
  playThemeClickSound,
  playMilestoneSound,
  playCooldownSound,
  setSoundMuted,
  isSoundMuted,
  type SoundProfile,
} from './lib/fun-sound';

export {
  MILESTONES,
  checkMilestoneCrossing,
  triggerFullscreenEasterEgg,
  type MilestoneValue,
  type MilestoneOptions,
} from './lib/fun-easter-eggs';

export {
  getBeijingBusinessDate,
  shiftBusinessDate,
  getDailyThemeIndex,
  getTodayTheme,
} from './lib/fun-cst';

export {
  RATE_MAX_CLICKS,
  RATE_WINDOW_MS,
  RATE_COOLDOWN_MS,
  API_BATCH_SIZE,
  SlidingWindowRateLimiter,
  ClickBatcher,
  sanitizeCount,
  sanitizeDelta,
  type CounterSnapshot,
  type ApiSyncResponse,
} from './lib/fun-counter';
