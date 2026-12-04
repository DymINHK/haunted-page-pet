/**
 * Drop-in Next.js App Router route handler (`app/api/fun-clicker/route.ts`).
 * Replace `MemoryCounterStore` with your database-backed `CounterStore` in production.
 */

import { MemoryCounterStore, ServerRateLimiter, handleClickerRequest } from './core.ts';

export const dynamic = 'force-dynamic';

const store = new MemoryCounterStore();
const rateLimiter = new ServerRateLimiter();

export async function GET(request: Request): Promise<Response> {
  return handleClickerRequest(request, {
    store,
    rateLimiter,
  });
}

export async function POST(request: Request): Promise<Response> {
  return handleClickerRequest(request, {
    store,
    rateLimiter,
  });
}
