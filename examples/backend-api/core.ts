/**
 * Shared backend clicker engine for Haunted Page Pet.
 * Framework-agnostic core used by Cloudflare Workers (D1), Next.js App Router,
 * Node HTTP server, and the Nocturne Gallery's in-browser simulated API mode.
 */

import { getBeijingBusinessDate, shiftBusinessDate } from '../../src/lib/fun-cst.ts';

export const MAX_DELTA_PER_REQUEST = 40;
export const SERVER_RATE_MAX_CLICKS = 120;
export const SERVER_RATE_WINDOW_MS = 10_000;
export const SERVER_RATE_COOLDOWN_MS = 30_000;

export interface ClickerGlobalState {
  businessDate: string;
  todayCount: number;
  yesterdayCount: number;
  totalCount: number;
}

export interface ClickerSnapshot extends ClickerGlobalState {
  myCount: number;
  topCount: number;
}

export interface ClickerResponsePayload extends ClickerSnapshot {
  success: boolean;
  authenticated: boolean;
  acceptedDelta: number | null;
  rateLimited: boolean;
  retryAfterSeconds: number;
  error?: string;
}

export interface CounterStore {
  getSnapshot(currentBusinessDate: string, userId: string | null): Promise<ClickerSnapshot>;
  increment(
    currentBusinessDate: string,
    userId: string | null,
    delta: number,
  ): Promise<{ snapshot: ClickerSnapshot; acceptedDelta: number }>;
}

export function sanitizeInt(value: unknown, max = 1_000_000_000): number {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 0;
    return Math.min(max, Math.max(0, Math.floor(value)));
  }
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value.trim());
    if (!Number.isFinite(n)) return 0;
    return Math.min(max, Math.max(0, Math.floor(n)));
  }
  return 0;
}

export function rollGlobalState(
  state: ClickerGlobalState,
  currentBusinessDate: string,
): ClickerGlobalState {
  if (state.businessDate === currentBusinessDate) {
    return state;
  }
  const prevDate = shiftBusinessDate(currentBusinessDate, -1);
  return {
    businessDate: currentBusinessDate,
    todayCount: 0,
    yesterdayCount: state.businessDate === prevDate ? sanitizeInt(state.todayCount) : 0,
    totalCount: sanitizeInt(state.totalCount),
  };
}

/**
 * Validates that a POST request is not a cross-site CSRF attempt.
 */
export function isCrossSiteRequest(request: Request): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite === 'cross-site') return true;

  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const reqUrl = new URL(request.url);
    const originUrl = new URL(origin);
    return originUrl.origin !== reqUrl.origin;
  } catch {
    return true;
  }
}

/**
 * Per-client sliding-window rate limiter tracking click volume (max 120 clicks per 10s).
 */
export class ServerRateLimiter {
  private readonly buckets = new Map<string, { events: Array<{ at: number; weight: number }>; cooldownUntil: number }>();

  checkAndConsume(
    clientKey: string,
    delta: number,
    now: number = Date.now(),
  ): { allowed: true; acceptedDelta: number } | { allowed: false; retryAfterSeconds: number } {
    let bucket = this.buckets.get(clientKey);
    if (!bucket) {
      bucket = { events: [], cooldownUntil: 0 };
      this.buckets.set(clientKey, bucket);
    }

    if (now < bucket.cooldownUntil) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.cooldownUntil - now) / 1000)),
      };
    }

    const cutoff = now - SERVER_RATE_WINDOW_MS;
    bucket.events = bucket.events.filter((e) => e.at > cutoff);

    const recentClicks = bucket.events.reduce((sum, e) => sum + e.weight, 0);
    if (recentClicks >= SERVER_RATE_MAX_CLICKS) {
      bucket.cooldownUntil = now + SERVER_RATE_COOLDOWN_MS;
      bucket.events = [];
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(SERVER_RATE_COOLDOWN_MS / 1000),
      };
    }

    const remainingBudget = SERVER_RATE_MAX_CLICKS - recentClicks;
    const acceptedDelta = Math.min(delta, remainingBudget);
    bucket.events.push({ at: now, weight: acceptedDelta });

    if (recentClicks + delta > SERVER_RATE_MAX_CLICKS) {
      bucket.cooldownUntil = now + SERVER_RATE_COOLDOWN_MS;
      bucket.events = [];
    }

    return { allowed: true, acceptedDelta };
  }
}

/**
 * In-memory CounterStore suitable for standalone Node servers, tests, and local simulation.
 */
export class MemoryCounterStore implements CounterStore {
  private state: ClickerGlobalState;
  private readonly userCounts = new Map<string, number>();

  constructor(initial?: Partial<ClickerGlobalState>, now: Date = new Date()) {
    this.state = {
      businessDate: initial?.businessDate ?? getBeijingBusinessDate(now),
      todayCount: sanitizeInt(initial?.todayCount ?? 0),
      yesterdayCount: sanitizeInt(initial?.yesterdayCount ?? 0),
      totalCount: sanitizeInt(initial?.totalCount ?? 0),
    };
  }

  private getTopCount(): number {
    let top = 0;
    for (const count of this.userCounts.values()) {
      if (count > top) top = count;
    }
    return top;
  }

  async getSnapshot(currentBusinessDate: string, userId: string | null): Promise<ClickerSnapshot> {
    this.state = rollGlobalState(this.state, currentBusinessDate);
    const myCount = userId ? (this.userCounts.get(userId) ?? 0) : 0;
    return {
      ...this.state,
      myCount,
      topCount: Math.max(this.getTopCount(), myCount),
    };
  }

  async increment(
    currentBusinessDate: string,
    userId: string | null,
    delta: number,
  ): Promise<{ snapshot: ClickerSnapshot; acceptedDelta: number }> {
    this.state = rollGlobalState(this.state, currentBusinessDate);
    const safeDelta = Math.min(MAX_DELTA_PER_REQUEST, Math.max(1, Math.floor(delta)));

    this.state = {
      businessDate: currentBusinessDate,
      todayCount: this.state.todayCount + safeDelta,
      yesterdayCount: this.state.yesterdayCount,
      totalCount: this.state.totalCount + safeDelta,
    };

    let myCount = 0;
    if (userId) {
      myCount = (this.userCounts.get(userId) ?? 0) + safeDelta;
      this.userCounts.set(userId, myCount);
    }

    return {
      acceptedDelta: safeDelta,
      snapshot: {
        ...this.state,
        myCount,
        topCount: Math.max(this.getTopCount(), myCount),
      },
    };
  }
}

export interface HandleClickerOptions {
  store: CounterStore;
  rateLimiter: ServerRateLimiter;
  getUserId?: (request: Request) => Promise<string | null> | string | null;
  getClientIp?: (request: Request) => string;
  now?: () => Date;
  skipCsrfCheck?: boolean;
}

function buildJsonResponse(payload: ClickerResponsePayload, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      Vary: 'Cookie',
      ...extraHeaders,
    },
  });
}

export async function handleClickerRequest(
  request: Request,
  options: HandleClickerOptions,
): Promise<Response> {
  const now = options.now ? options.now() : new Date();
  const businessDate = getBeijingBusinessDate(now);
  const userId = options.getUserId ? await options.getUserId(request) : null;
  const authenticated = Boolean(userId);

  if (request.method === 'GET') {
    const snap = await options.store.getSnapshot(businessDate, userId);
    return buildJsonResponse({
      success: true,
      authenticated,
      ...snap,
      acceptedDelta: null,
      rateLimited: false,
      retryAfterSeconds: 0,
    });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ success: false, error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json; charset=utf-8', Allow: 'GET, POST' },
    });
  }

  if (!options.skipCsrfCheck && isCrossSiteRequest(request)) {
    const snap = await options.store.getSnapshot(businessDate, userId);
    return buildJsonResponse(
      {
        success: false,
        authenticated,
        ...snap,
        acceptedDelta: 0,
        rateLimited: false,
        retryAfterSeconds: 0,
        error: 'Cross-site POST blocked',
      },
      403,
    );
  }

  let body: { delta?: unknown } = {};
  try {
    body = (await request.json()) as { delta?: unknown };
  } catch {
    body = {};
  }

  const rawDelta = Number(body.delta);
  if (!Number.isFinite(rawDelta) || rawDelta <= 0) {
    const snap = await options.store.getSnapshot(businessDate, userId);
    return buildJsonResponse(
      {
        success: false,
        authenticated,
        ...snap,
        acceptedDelta: 0,
        rateLimited: false,
        retryAfterSeconds: 0,
        error: 'delta must be a positive integer',
      },
      400,
    );
  }

  const clampedDelta = Math.min(MAX_DELTA_PER_REQUEST, Math.max(1, Math.floor(rawDelta)));
  const clientKey =
    userId ??
    options.getClientIp?.(request) ??
    request.headers.get('cf-connecting-ip') ??
    request.headers.get('x-forwarded-for') ??
    'anonymous';

  const limit = options.rateLimiter.checkAndConsume(clientKey, clampedDelta, now.getTime());
  if (!limit.allowed) {
    const snap = await options.store.getSnapshot(businessDate, userId);
    return buildJsonResponse(
      {
        success: false,
        authenticated,
        ...snap,
        acceptedDelta: 0,
        rateLimited: true,
        retryAfterSeconds: limit.retryAfterSeconds,
        error: 'Rate limit exceeded',
      },
      429,
      { 'Retry-After': String(limit.retryAfterSeconds) },
    );
  }

  const { snapshot, acceptedDelta } = await options.store.increment(
    businessDate,
    userId,
    limit.acceptedDelta,
  );

  return buildJsonResponse({
    success: true,
    authenticated,
    ...snapshot,
    acceptedDelta,
    rateLimited: false,
    retryAfterSeconds: 0,
  });
}
