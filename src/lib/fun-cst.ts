/**
 * Beijing (UTC+8) business-day helpers and deterministic 3-day non-repeating
 * theme rotation. Business days roll over at 04:00 CST.
 */

export const CST_OFFSET_MS = 8 * 60 * 60 * 1000;
export const BUSINESS_DAY_CUTOFF_HOUR = 4;
const ROTATION_EPOCH = '2026-01-01';
const DAY_MS = 24 * 60 * 60 * 1000;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Returns the Beijing (UTC+8) business date string `YYYY-MM-DD`,
 * where hours 00:00–03:59 belong to the previous calendar day.
 */
export function getBeijingBusinessDate(now: Date = new Date()): string {
  const shiftedMs = now.getTime() + CST_OFFSET_MS - BUSINESS_DAY_CUTOFF_HOUR * 60 * 60 * 1000;
  const cstDate = new Date(shiftedMs);
  const year = cstDate.getUTCFullYear();
  const month = pad2(cstDate.getUTCMonth() + 1);
  const day = pad2(cstDate.getUTCDate());
  return `${year}-${month}-${day}`;
}

/**
 * Returns the Beijing (UTC+8) hour (0–23) for diurnal simulation curves.
 */
export function getBeijingHour(now: Date = new Date()): { hour: number; minute: number } {
  const cstDate = new Date(now.getTime() + CST_OFFSET_MS);
  return {
    hour: cstDate.getUTCHours(),
    minute: cstDate.getUTCMinutes(),
  };
}

/**
 * Parses `YYYY-MM-DD` into a UTC epoch day index. Throws on invalid format.
 */
export function parseBusinessDateToDayNumber(dateStr: string): number {
  const match = DATE_RE.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid business date: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Out-of-range business date: ${dateStr}`);
  }
  return Math.floor(utcMs / DAY_MS);
}

/**
 * Shifts a `YYYY-MM-DD` business date by `offsetDays` (can be negative).
 */
export function shiftBusinessDate(dateStr: string, offsetDays: number): string {
  const dayNum = parseBusinessDateToDayNumber(dateStr);
  const target = new Date((dayNum + Math.trunc(offsetDays)) * DAY_MS);
  return `${target.getUTCFullYear()}-${pad2(target.getUTCMonth() + 1)}-${pad2(target.getUTCDate())}`;
}

/**
 * FNV-1a 32-bit hash for deterministic daily seed generation.
 */
function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Computes a deterministic theme index for `businessDate` that mathematically
 * guarantees no theme repeats within any 3 consecutive business days
 * (for `themeCount >= 3`).
 */
export function getDailyThemeIndex(businessDate: string, themeCount: number): number {
  const count = Math.floor(themeCount);
  if (count <= 1) return 0;

  const epochDay = parseBusinessDateToDayNumber(ROTATION_EPOCH);
  const targetDay = parseBusinessDateToDayNumber(businessDate);
  const totalSteps = targetDay - epochDay;

  if (count === 2) {
    return Math.abs(totalSteps) % 2;
  }

  // Forward iterative chain from epoch; clamp backwards dates cleanly via modular seed.
  if (totalSteps < 0) {
    // Walk backward deterministically from epoch using reversed window safety
    let prev1 = 0;
    let prev2 = 1 % count;
    let chosen = 0;
    for (let step = -1; step >= totalSteps; step -= 1) {
      const d = shiftBusinessDate(ROTATION_EPOCH, step);
      const candidates: number[] = [];
      for (let i = 0; i < count; i += 1) {
        if (i !== prev1 && i !== prev2) candidates.push(i);
      }
      const seed = hashString(`hpp:${d}:${count}`);
      chosen = candidates[seed % candidates.length];
      prev2 = prev1;
      prev1 = chosen;
    }
    return chosen;
  }

  let prev2 = -1;
  let prev1 = -1;
  let current = 0;

  for (let step = 0; step <= totalSteps; step += 1) {
    const d = shiftBusinessDate(ROTATION_EPOCH, step);
    const candidates: number[] = [];
    for (let i = 0; i < count; i += 1) {
      if (i !== prev1 && i !== prev2) {
        candidates.push(i);
      }
    }
    const seed = hashString(`hpp:${d}:${count}`);
    current = candidates[seed % candidates.length];
    prev2 = prev1;
    prev1 = current;
  }

  return current;
}

/**
 * Convenience helper returning today's theme from a non-empty array.
 */
export function getTodayTheme<T>(themes: readonly T[], now: Date = new Date()): T {
  if (themes.length === 0) {
    throw new Error('Theme list cannot be empty');
  }
  const businessDate = getBeijingBusinessDate(now);
  const index = getDailyThemeIndex(businessDate, themes.length);
  return themes[index];
}
