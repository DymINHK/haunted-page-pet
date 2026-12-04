/**
 * Counter model, input sanitization, sliding-window rate limiting,
 * viewport-relative position persistence, and 40-click API batching.
 */

import { getBeijingBusinessDate, shiftBusinessDate } from './fun-cst.ts';

export const RATE_MAX_CLICKS = 120;
export const RATE_WINDOW_MS = 10_000;
export const RATE_COOLDOWN_MS = 30_000;
export const API_BATCH_SIZE = 40;
export const API_SYNC_DEBOUNCE_MS = 1_200;
export const MAX_SAFE_COUNT = 1_000_000_000;

export type DockEdge = 'left' | 'right' | 'top';

export interface WidgetPositionRatio {
  xRatio: number;
  yRatio: number;
  edge: DockEdge;
}

export interface CounterSnapshot {
  businessDate: string;
  todayCount: number;
  yesterdayCount: number;
  totalCount: number;
  myCount: number;
  topCount: number;
}

export interface PersistedWidgetState {
  version: 1;
  counter: CounterSnapshot;
  position: WidgetPositionRatio | null;
}

export interface ApiSyncResponse {
  success: boolean;
  authenticated: boolean;
  businessDate: string;
  todayCount: number;
  yesterdayCount: number;
  totalCount: number;
  myCount: number;
  topCount: number;
  acceptedDelta?: number | null;
  rateLimited?: boolean;
  retryAfterSeconds?: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function sanitizeCount(value: unknown, max: number = MAX_SAFE_COUNT): number {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return 0;
    return Math.min(max, Math.max(0, Math.floor(parsed)));
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(0, Math.floor(value)));
}

export function sanitizeDelta(value: unknown, max: number = API_BATCH_SIZE): number {
  const safe = sanitizeCount(value, max);
  return safe;
}

export function clampRatio(value: unknown, fallback = 0.85): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

export function createInitialSnapshot(businessDate: string = getBeijingBusinessDate()): CounterSnapshot {
  return {
    businessDate,
    todayCount: 0,
    yesterdayCount: 0,
    totalCount: 0,
    myCount: 0,
    topCount: 0,
  };
}

/**
 * Rolls over daily counters when `currentBusinessDate` advances past `snapshot.businessDate`.
 */
export function rollOverSnapshotIfNeeded(
  snapshot: CounterSnapshot,
  currentBusinessDate: string = getBeijingBusinessDate(),
): CounterSnapshot {
  if (snapshot.businessDate === currentBusinessDate) {
    return snapshot;
  }
  const previousBusinessDate = shiftBusinessDate(currentBusinessDate, -1);
  const nextYesterday =
    snapshot.businessDate === previousBusinessDate ? sanitizeCount(snapshot.todayCount) : 0;

  return {
    businessDate: currentBusinessDate,
    todayCount: 0,
    yesterdayCount: nextYesterday,
    totalCount: sanitizeCount(snapshot.totalCount),
    myCount: sanitizeCount(snapshot.myCount),
    topCount: Math.max(sanitizeCount(snapshot.topCount), sanitizeCount(snapshot.myCount)),
  };
}

export function applyLocalClick(
  snapshot: CounterSnapshot,
  delta = 1,
  currentBusinessDate: string = getBeijingBusinessDate(),
): CounterSnapshot {
  const rolled = rollOverSnapshotIfNeeded(snapshot, currentBusinessDate);
  const safeDelta = sanitizeDelta(delta, API_BATCH_SIZE);
  if (safeDelta <= 0) return rolled;

  const nextMy = sanitizeCount(rolled.myCount + safeDelta);
  return {
    businessDate: rolled.businessDate,
    todayCount: sanitizeCount(rolled.todayCount + safeDelta),
    yesterdayCount: sanitizeCount(rolled.yesterdayCount),
    totalCount: sanitizeCount(rolled.totalCount + safeDelta),
    myCount: nextMy,
    topCount: Math.max(sanitizeCount(rolled.topCount), nextMy),
  };
}

/**
 * Reconciles optimistic local counter state with authoritative server response.
 * When server `acceptedDelta` is narrower than local optimistic clicks, server
 * counts take precedence.
 */
export function reconcileServerSnapshot(
  local: CounterSnapshot,
  server: ApiSyncResponse,
  pendingUnsentDelta = 0,
): CounterSnapshot {
  if (!server.success) return local;
  const safePending = sanitizeCount(pendingUnsentDelta, 10_000);
  const serverMy = sanitizeCount(server.myCount);
  const serverToday = sanitizeCount(server.todayCount);
  const serverTotal = sanitizeCount(server.totalCount);

  return {
    businessDate: typeof server.businessDate === 'string' && server.businessDate
      ? server.businessDate
      : local.businessDate,
    todayCount: sanitizeCount(serverToday + safePending),
    yesterdayCount: sanitizeCount(server.yesterdayCount),
    totalCount: sanitizeCount(serverTotal + safePending),
    myCount: sanitizeCount(serverMy + safePending),
    topCount: Math.max(sanitizeCount(server.topCount), sanitizeCount(serverMy + safePending)),
  };
}

/**
 * Sliding-window client rate limiter:
 * allows up to 120 clicks in any 10s window; exceeding triggers a 30s cooldown.
 */
export class SlidingWindowRateLimiter {
  private timestamps: number[] = [];
  private cooldownUntil = 0;
  private readonly maxClicks: number;
  private readonly windowMs: number;
  private readonly cooldownMs: number;

  constructor(
    maxClicks: number = RATE_MAX_CLICKS,
    windowMs: number = RATE_WINDOW_MS,
    cooldownMs: number = RATE_COOLDOWN_MS,
  ) {
    this.maxClicks = maxClicks;
    this.windowMs = windowMs;
    this.cooldownMs = cooldownMs;
  }

  private prune(now: number): void {
    const cutoff = now - this.windowMs;
    while (this.timestamps.length > 0 && this.timestamps[0] <= cutoff) {
      this.timestamps.shift();
    }
  }

  isCoolingDown(now: number = Date.now()): boolean {
    return now < this.cooldownUntil;
  }

  getCooldownRemainingMs(now: number = Date.now()): number {
    return Math.max(0, this.cooldownUntil - now);
  }

  getRecentCount(now: number = Date.now()): number {
    this.prune(now);
    return this.timestamps.length;
  }

  /**
   * Attempts to record a click at timestamp `now`.
   * Returns `{ allowed: true }` or `{ allowed: false, trippedCooldown: boolean, cooldownRemainingMs }`.
   */
  recordClick(now: number = Date.now()): {
    allowed: boolean;
    trippedCooldown: boolean;
    cooldownRemainingMs: number;
  } {
    if (now < this.cooldownUntil) {
      return {
        allowed: false,
        trippedCooldown: false,
        cooldownRemainingMs: this.cooldownUntil - now,
      };
    }

    this.prune(now);
    if (this.timestamps.length >= this.maxClicks) {
      this.cooldownUntil = now + this.cooldownMs;
      this.timestamps = [];
      return {
        allowed: false,
        trippedCooldown: true,
        cooldownRemainingMs: this.cooldownMs,
      };
    }

    this.timestamps.push(now);
    return {
      allowed: true,
      trippedCooldown: false,
      cooldownRemainingMs: 0,
    };
  }

  forceCooldown(seconds: number, now: number = Date.now()): void {
    const durationMs = Math.max(1000, sanitizeCount(seconds, 300) * 1000);
    this.cooldownUntil = Math.max(this.cooldownUntil, now + durationMs);
    this.timestamps = [];
  }

  reset(): void {
    this.timestamps = [];
    this.cooldownUntil = 0;
  }
}

export interface BatchFlushResult {
  synced: boolean;
  sentDelta: number;
  response?: ApiSyncResponse;
  error?: unknown;
}

/**
 * Batches clicks up to 40 per request with 1.2s trailing debounce.
 */
export class ClickBatcher {
  private pending = 0;
  private inFlight = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly transport: (delta: number) => Promise<ApiSyncResponse>;
  private readonly onSynced: (result: BatchFlushResult, remainingPending: number) => void;
  private readonly batchSize: number;
  private readonly debounceMs: number;

  constructor(
    transport: (delta: number) => Promise<ApiSyncResponse>,
    onSynced: (result: BatchFlushResult, remainingPending: number) => void,
    batchSize: number = API_BATCH_SIZE,
    debounceMs: number = API_SYNC_DEBOUNCE_MS,
  ) {
    this.transport = transport;
    this.onSynced = onSynced;
    this.batchSize = batchSize;
    this.debounceMs = debounceMs;
  }

  getPendingCount(): number {
    return this.pending;
  }

  enqueue(delta = 1): void {
    const safe = sanitizeDelta(delta, this.batchSize);
    if (safe <= 0) return;
    this.pending += safe;

    if (this.pending >= this.batchSize) {
      this.clearTimer();
      void this.flush();
      return;
    }

    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, this.debounceMs);
  }

  async flush(): Promise<BatchFlushResult | null> {
    if (this.inFlight || this.pending <= 0) return null;
    this.clearTimer();
    const chunk = Math.min(this.pending, this.batchSize);
    this.inFlight = true;
    this.pending -= chunk;

    try {
      const response = await this.transport(chunk);
      const result: BatchFlushResult = {
        synced: Boolean(response && response.success),
        sentDelta: chunk,
        response,
      };
      this.inFlight = false;
      this.onSynced(result, this.pending);
      if (this.pending > 0 && !response.rateLimited) {
        if (this.pending >= this.batchSize) {
          void this.flush();
        } else {
          this.timer = setTimeout(() => {
            this.timer = null;
            void this.flush();
          }, this.debounceMs);
        }
      }
      return result;
    } catch (error) {
      // Restore chunk on network error so standalone state never loses user clicks
      this.pending += chunk;
      this.inFlight = false;
      const result: BatchFlushResult = {
        synced: false,
        sentDelta: chunk,
        error,
      };
      this.onSynced(result, this.pending);
      return result;
    }
  }

  dispose(): void {
    this.clearTimer();
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}

export function getStateStorageKey(storagePrefix = 'haunted_pet_'): string {
  return `${storagePrefix}state_v1`;
}

export function loadPersistedState(
  storagePrefix = 'haunted_pet_',
  storage: StorageLike | null = typeof window !== 'undefined' ? window.localStorage : null,
  currentBusinessDate: string = getBeijingBusinessDate(),
): PersistedWidgetState {
  const fallback: PersistedWidgetState = {
    version: 1,
    counter: createInitialSnapshot(currentBusinessDate),
    position: null,
  };
  if (!storage) return fallback;

  try {
    const raw = storage.getItem(getStateStorageKey(storagePrefix));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedWidgetState> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const rawCounter = parsed.counter as Partial<CounterSnapshot> | undefined;
    const baseSnapshot: CounterSnapshot = {
      businessDate:
        rawCounter && typeof rawCounter.businessDate === 'string' && rawCounter.businessDate
          ? rawCounter.businessDate
          : currentBusinessDate,
      todayCount: sanitizeCount(rawCounter?.todayCount),
      yesterdayCount: sanitizeCount(rawCounter?.yesterdayCount),
      totalCount: sanitizeCount(rawCounter?.totalCount),
      myCount: sanitizeCount(rawCounter?.myCount),
      topCount: sanitizeCount(rawCounter?.topCount),
    };

    const rawPos = parsed.position as Partial<WidgetPositionRatio> | null | undefined;
    const position: WidgetPositionRatio | null =
      rawPos && typeof rawPos === 'object'
        ? {
            xRatio: clampRatio(rawPos.xRatio, 0.94),
            yRatio: clampRatio(rawPos.yRatio, 0.78),
            edge:
              rawPos.edge === 'left' || rawPos.edge === 'right' || rawPos.edge === 'top'
                ? rawPos.edge
                : 'right',
          }
        : null;

    return {
      version: 1,
      counter: rollOverSnapshotIfNeeded(baseSnapshot, currentBusinessDate),
      position,
    };
  } catch {
    return fallback;
  }
}

export function savePersistedState(
  state: PersistedWidgetState,
  storagePrefix = 'haunted_pet_',
  storage: StorageLike | null = typeof window !== 'undefined' ? window.localStorage : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(getStateStorageKey(storagePrefix), JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode security errors gracefully.
  }
}
