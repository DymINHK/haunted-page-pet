/**
 * Diurnal community activity simulation for standalone static sites.
 * Ensures newly embedded sites display organic non-zero daily rhythm without
 * making any backend or network requests.
 */

import { getBeijingBusinessDate, getBeijingHour, parseBusinessDateToDayNumber, shiftBusinessDate } from './fun-cst.ts';

function dayWave(dateStr: string): number {
  const dayNum = parseBusinessDateToDayNumber(dateStr);
  return 0.85 + ((dayNum * 37) % 31) / 100; // deterministic 0.85 .. 1.15 multiplier
}

/**
 * Smooth cumulative CST (04:00 -> 04:00) activity curve peaking in evening/late night.
 */
export function getSimulatedTodayBuzz(now: Date = new Date()): number {
  const businessDate = getBeijingBusinessDate(now);
  const { hour, minute } = getBeijingHour(now);
  const hoursIntoBusinessDay = ((hour - 4 + 24) % 24) + minute / 60;
  const progress = Math.min(1, Math.max(0, hoursIntoBusinessDay / 24));

  // S-curve + nocturnal bump around 21:00–01:00 CST
  const eased = Math.pow(progress, 1.35) * 320 + Math.sin(progress * Math.PI) * 68;
  return Math.max(12, Math.floor(eased * dayWave(businessDate)));
}

export function getSimulatedYesterdayBuzz(now: Date = new Date()): number {
  const yesterday = shiftBusinessDate(getBeijingBusinessDate(now), -1);
  return Math.floor(360 * dayWave(yesterday));
}

export function getDisplayCounts(
  realToday: number,
  realYesterday: number,
  enableSimulation: boolean,
  now: Date = new Date(),
): { today: number; yesterday: number } {
  if (!enableSimulation) {
    return {
      today: Math.max(0, Math.floor(realToday)),
      yesterday: Math.max(0, Math.floor(realYesterday)),
    };
  }
  return {
    today: Math.max(0, Math.floor(realToday)) + getSimulatedTodayBuzz(now),
    yesterday: Math.max(0, Math.floor(realYesterday)) + getSimulatedYesterdayBuzz(now),
  };
}
