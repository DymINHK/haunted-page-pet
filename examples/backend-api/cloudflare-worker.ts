/**
 * Cloudflare Worker adapter for Haunted Page Pet multiplayer counter API.
 * Uses Cloudflare D1 (`env.DB`) with atomic conditional SQL updates to avoid
 * lost increments under concurrency, and falls back to an in-memory store
 * if `env.DB` is unbound during local experimentation.
 */

import {
  MemoryCounterStore,
  ServerRateLimiter,
  handleClickerRequest,
  type ClickerSnapshot,
  type CounterStore,
} from './core.ts';
import { shiftBusinessDate } from '../../src/lib/fun-cst.ts';

interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

export interface WorkerEnv {
  DB?: D1DatabaseLike;
}

class D1CounterStore implements CounterStore {
  private readonly db: D1DatabaseLike;

  constructor(db: D1DatabaseLike) {
    this.db = db;
  }

  private async readState(currentBusinessDate: string, userId: string | null): Promise<ClickerSnapshot> {
    const row = await this.db
      .prepare('SELECT business_date, today_count, yesterday_count, total_count FROM clicker_global WHERE id = 1')
      .first<{
        business_date: string;
        today_count: number;
        yesterday_count: number;
        total_count: number;
      }>();

    const prevDate = shiftBusinessDate(currentBusinessDate, -1);
    let todayCount = 0;
    let yesterdayCount = 0;
    let totalCount = 0;

    if (row) {
      totalCount = Math.max(0, Number(row.total_count) || 0);
      if (row.business_date === currentBusinessDate) {
        todayCount = Math.max(0, Number(row.today_count) || 0);
        yesterdayCount = Math.max(0, Number(row.yesterday_count) || 0);
      } else if (row.business_date === prevDate) {
        yesterdayCount = Math.max(0, Number(row.today_count) || 0);
      }
    }

    const userRow = userId
      ? await this.db
          .prepare('SELECT click_count FROM clicker_users WHERE user_id = ?')
          .bind(userId)
          .first<{ click_count: number }>()
      : null;

    const topRow = await this.db
      .prepare('SELECT COALESCE(MAX(click_count), 0) AS top_count FROM clicker_users')
      .first<{ top_count: number }>();

    const myCount = Math.max(0, Number(userRow?.click_count) || 0);
    const topCount = Math.max(myCount, Number(topRow?.top_count) || 0);

    return {
      businessDate: currentBusinessDate,
      todayCount,
      yesterdayCount,
      totalCount,
      myCount,
      topCount,
    };
  }

  async getSnapshot(currentBusinessDate: string, userId: string | null): Promise<ClickerSnapshot> {
    return this.readState(currentBusinessDate, userId);
  }

  async increment(
    currentBusinessDate: string,
    userId: string | null,
    delta: number,
  ): Promise<{ snapshot: ClickerSnapshot; acceptedDelta: number }> {
    const prevDate = shiftBusinessDate(currentBusinessDate, -1);

    // Atomic single-statement upsert handling CST 04:00 day rollover cleanly
    await this.db
      .prepare(
        `INSERT INTO clicker_global (id, business_date, today_count, yesterday_count, total_count, updated_at)
         VALUES (1, ?, ?, 0, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(id) DO UPDATE SET
           yesterday_count = CASE
             WHEN clicker_global.business_date = excluded.business_date THEN clicker_global.yesterday_count
             WHEN clicker_global.business_date = ? THEN clicker_global.today_count
             ELSE 0
           END,
           today_count = CASE
             WHEN clicker_global.business_date = excluded.business_date THEN clicker_global.today_count + excluded.today_count
             ELSE excluded.today_count
           END,
           total_count = clicker_global.total_count + excluded.total_count,
           business_date = excluded.business_date,
           updated_at = CURRENT_TIMESTAMP`,
      )
      .bind(currentBusinessDate, delta, delta, prevDate)
      .run();

    if (userId) {
      await this.db
        .prepare(
          `INSERT INTO clicker_users (user_id, click_count, updated_at)
           VALUES (?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id) DO UPDATE SET
             click_count = clicker_users.click_count + excluded.click_count,
             updated_at = CURRENT_TIMESTAMP`,
        )
        .bind(userId, delta)
        .run();
    }

    const snapshot = await this.readState(currentBusinessDate, userId);
    return { snapshot, acceptedDelta: delta };
  }
}

const fallbackMemoryStore = new MemoryCounterStore();
const rateLimiter = new ServerRateLimiter();

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/api/fun-clicker') {
      return new Response('Not Found', { status: 404 });
    }
    const store = env.DB ? new D1CounterStore(env.DB) : fallbackMemoryStore;
    return handleClickerRequest(request, {
      store,
      rateLimiter,
      getUserId: (req) => req.headers.get('x-pet-user-id'),
    });
  },
};
