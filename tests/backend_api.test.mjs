import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MemoryCounterStore,
  ServerRateLimiter,
  handleClickerRequest,
} from '../examples/backend-api/core.ts';

test('backend-api: GET snapshot and batched POST with delta clamping', async () => {
  const store = new MemoryCounterStore({ businessDate: '2026-12-04', todayCount: 10, yesterdayCount: 5, totalCount: 100 });
  const rateLimiter = new ServerRateLimiter();
  const fixedNow = () => new Date('2026-12-04T10:00:00Z'); // 18:00 CST

  const getRes = await handleClickerRequest(new Request('https://example.test/api/fun-clicker'), {
    store,
    rateLimiter,
    now: fixedNow,
  });
  assert.equal(getRes.status, 200);
  const snap = await getRes.json();
  assert.equal(snap.todayCount, 10);
  assert.equal(snap.totalCount, 100);

  // Oversized delta=999 should be clamped to 40
  const postRes = await handleClickerRequest(
    new Request('https://example.test/api/fun-clicker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://example.test' },
      body: JSON.stringify({ delta: 999 }),
    }),
    { store, rateLimiter, now: fixedNow, getUserId: () => 'user-1' },
  );
  assert.equal(postRes.status, 200);
  const updated = await postRes.json();
  assert.equal(updated.acceptedDelta, 40);
  assert.equal(updated.todayCount, 50);
  assert.equal(updated.totalCount, 140);
  assert.equal(updated.myCount, 40);
  assert.equal(updated.authenticated, true);
});

test('backend-api: rejects negative deltas, blocks cross-site CSRF, rolls over CST 04:00, and enforces 429 rate limit', async () => {
  const store = new MemoryCounterStore({ businessDate: '2026-12-03', todayCount: 25, yesterdayCount: 8, totalCount: 80 });
  const rateLimiter = new ServerRateLimiter();
  let currentMs = new Date('2026-12-03T20:05:00Z').getTime(); // 2026-12-04 04:05 CST
  const now = () => new Date(currentMs);

  // Invalid delta -> 400
  const badDelta = await handleClickerRequest(
    new Request('https://example.test/api/fun-clicker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delta: -5 }),
    }),
    { store, rateLimiter, now },
  );
  assert.equal(badDelta.status, 400);

  // Cross-site POST -> 403
  const csrfRes = await handleClickerRequest(
    new Request('https://example.test/api/fun-clicker', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Sec-Fetch-Site': 'cross-site',
      },
      body: JSON.stringify({ delta: 1 }),
    }),
    { store, rateLimiter, now },
  );
  assert.equal(csrfRes.status, 403);

  // Valid POST triggers CST rollover: yesterday=25, today=10
  for (let i = 0; i < 3; i += 1) {
    const r = await handleClickerRequest(
      new Request('https://example.test/api/fun-clicker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta: 40 }),
      }),
      { store, rateLimiter, now, getClientIp: () => '1.2.3.4' },
    );
    assert.equal(r.status, 200);
    if (i === 0) {
      const json = await r.json();
      assert.equal(json.businessDate, '2026-12-04');
      assert.equal(json.yesterdayCount, 25);
      assert.equal(json.todayCount, 40);
    }
  }

  // 4th batch of 40 within 10s exceeds 120 -> 429 + Retry-After
  const limited = await handleClickerRequest(
    new Request('https://example.test/api/fun-clicker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delta: 1 }),
    }),
    { store, rateLimiter, now, getClientIp: () => '1.2.3.4' },
  );
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('Retry-After'), '30');
  const limitedBody = await limited.json();
  assert.equal(limitedBody.rateLimited, true);
  assert.equal(limitedBody.retryAfterSeconds, 30);

  // Recovers after 31s
  currentMs += 31_000;
  const recovered = await handleClickerRequest(
    new Request('https://example.test/api/fun-clicker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delta: 5 }),
    }),
    { store, rateLimiter, now, getClientIp: () => '1.2.3.4' },
  );
  assert.equal(recovered.status, 200);
});
