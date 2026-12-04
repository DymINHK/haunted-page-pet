import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBeijingBusinessDate,
  shiftBusinessDate,
  getDailyThemeIndex,
} from '../src/lib/fun-cst.ts';
import {
  RATE_MAX_CLICKS,
  RATE_COOLDOWN_MS,
  API_BATCH_SIZE,
  SlidingWindowRateLimiter,
  ClickBatcher,
  sanitizeCount,
  sanitizeDelta,
  applyLocalClick,
  rollOverSnapshotIfNeeded,
  reconcileServerSnapshot,
  createInitialSnapshot,
  loadPersistedState,
  savePersistedState,
} from '../src/lib/fun-counter.ts';
import { getDisplayCounts } from '../src/lib/buzz-simulation.ts';
import { loadPreferences, savePreferences } from '../src/lib/fun-theme-preference.ts';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
  };
}

test('fun-cst: Beijing 04:00 business-day rollover boundary', () => {
  // 2026-10-31 03:59:59 CST == 2026-10-30 19:59:59 UTC -> still 2026-10-30
  const beforeCutoff = new Date('2026-10-30T19:59:59Z');
  assert.equal(getBeijingBusinessDate(beforeCutoff), '2026-10-30');

  // 2026-10-31 04:00:00 CST == 2026-10-30 20:00:00 UTC -> becomes 2026-10-31
  const atCutoff = new Date('2026-10-30T20:00:00Z');
  assert.equal(getBeijingBusinessDate(atCutoff), '2026-10-31');

  assert.equal(shiftBusinessDate('2026-10-31', 1), '2026-11-01');
  assert.equal(shiftBusinessDate('2026-03-01', -1), '2026-02-28');
});

test('fun-cst: 4-theme daily rotation guarantees no repeat within any 3 consecutive days over 400 days', () => {
  const seen = [];
  let date = '2026-01-01';
  for (let i = 0; i < 400; i += 1) {
    const idx = getDailyThemeIndex(date, 4);
    assert.ok(idx >= 0 && idx < 4, `Index out of range: ${idx}`);
    if (i >= 1) {
      assert.notEqual(idx, seen[i - 1], `Repeated on consecutive days at ${date}`);
    }
    if (i >= 2) {
      assert.notEqual(idx, seen[i - 2], `Repeated within 3-day window at ${date}`);
    }
    seen.push(idx);
    date = shiftBusinessDate(date, 1);
  }
});

test('fun-counter: sanitizes dirty inputs and handles CST day rollover', () => {
  assert.equal(sanitizeCount(NaN), 0);
  assert.equal(sanitizeCount(-42), 0);
  assert.equal(sanitizeCount(' 123.9 '), 123);
  assert.equal(sanitizeCount(9e15), 1_000_000_000);
  assert.equal(sanitizeDelta(999), API_BATCH_SIZE);
  assert.equal(sanitizeDelta(-5), 0);

  const day1 = applyLocalClick(createInitialSnapshot('2026-12-03'), 12, '2026-12-03');
  assert.equal(day1.todayCount, 12);
  assert.equal(day1.totalCount, 12);

  const day2 = rollOverSnapshotIfNeeded(day1, '2026-12-04');
  assert.equal(day2.businessDate, '2026-12-04');
  assert.equal(day2.todayCount, 0);
  assert.equal(day2.yesterdayCount, 12);
  assert.equal(day2.totalCount, 12);
});

test('fun-counter: rate limiter trips 30s cooldown after 120 clicks in 10s and recovers', () => {
  const limiter = new SlidingWindowRateLimiter();
  let now = 1_000_000;

  for (let i = 0; i < RATE_MAX_CLICKS; i += 1) {
    const res = limiter.recordClick(now + i * 20);
    assert.equal(res.allowed, true);
    assert.equal(res.trippedCooldown, false);
  }

  const trip = limiter.recordClick(now + RATE_MAX_CLICKS * 20);
  assert.equal(trip.allowed, false);
  assert.equal(trip.trippedCooldown, true);
  assert.equal(trip.cooldownRemainingMs, RATE_COOLDOWN_MS);
  assert.equal(limiter.isCoolingDown(now + RATE_MAX_CLICKS * 20 + 1000), true);

  // Still blocked at +29s
  const midCooldown = limiter.recordClick(now + RATE_MAX_CLICKS * 20 + 29_000);
  assert.equal(midCooldown.allowed, false);

  // Recovers after 30s
  const recovered = limiter.recordClick(now + RATE_MAX_CLICKS * 20 + RATE_COOLDOWN_MS + 1);
  assert.equal(recovered.allowed, true);
});

test('fun-counter: ClickBatcher flushes at 40 clicks and reconciles authoritative server count', async () => {
  const sentDeltas = [];
  const batcher = new ClickBatcher(
    async (delta) => {
      sentDeltas.push(delta);
      return {
        success: true,
        authenticated: false,
        businessDate: '2026-12-04',
        todayCount: 100,
        yesterdayCount: 50,
        totalCount: 500,
        myCount: 35,
        topCount: 120,
        acceptedDelta: 35,
      };
    },
    () => {},
  );

  for (let i = 0; i < API_BATCH_SIZE; i += 1) {
    batcher.enqueue(1);
  }

  // Wait one microtask turn for immediate 40-batch flush
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(sentDeltas, [40]);
  assert.equal(batcher.getPendingCount(), 0);
  batcher.dispose();

  const local = applyLocalClick(createInitialSnapshot('2026-12-04'), 40, '2026-12-04');
  const reconciled = reconcileServerSnapshot(
    local,
    {
      success: true,
      authenticated: false,
      businessDate: '2026-12-04',
      todayCount: 100,
      yesterdayCount: 50,
      totalCount: 500,
      myCount: 35,
      topCount: 120,
      acceptedDelta: 35,
    },
    2,
  );
  assert.equal(reconciled.myCount, 37);
  assert.equal(reconciled.todayCount, 102);
  assert.equal(reconciled.totalCount, 502);
});

test('persistence & simulation: storage round-trip and diurnal curve sanity', () => {
  const store = createMemoryStorage();
  const state = {
    version: 1,
    counter: applyLocalClick(createInitialSnapshot('2026-12-04'), 7, '2026-12-04'),
    position: { xRatio: 0.92, yRatio: 0.74, edge: 'right' },
  };
  savePersistedState(state, 'haunted_pet_', store);
  const loaded = loadPersistedState('haunted_pet_', store, '2026-12-04');
  assert.equal(loaded.counter.myCount, 7);
  assert.equal(loaded.position?.edge, 'right');

  savePreferences(
    { themeId: 'pumpkin-pal', muted: true, collapsed: false, lang: 'zh' },
    'haunted_pet_',
    store,
  );
  const prefs = loadPreferences('haunted_pet_', {}, store);
  assert.equal(prefs.themeId, 'pumpkin-pal');
  assert.equal(prefs.muted, true);
  assert.equal(prefs.lang, 'zh');

  const simOn = getDisplayCounts(5, 10, true, new Date('2026-12-04T12:00:00Z'));
  const simOff = getDisplayCounts(5, 10, false, new Date('2026-12-04T12:00:00Z'));
  assert.ok(simOn.today > 5);
  assert.equal(simOff.today, 5);
  assert.equal(simOff.yesterday, 10);
});
