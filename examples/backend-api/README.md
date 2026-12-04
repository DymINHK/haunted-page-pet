# Backend API Kit (`/api/fun-clicker`)

Haunted Page Pet ships a shared, framework-agnostic TypeScript engine (`core.ts`) plus three ready-to-run runtime adapters for multiplayer click synchronization:

1. **Cloudflare Workers + D1** (`cloudflare-worker.ts` + `schema.sql`) — atomic SQLite upsert with CST 04:00 business-day rollover.
2. **Next.js App Router** (`nextjs-route.example.ts`) — drop-in `GET` / `POST` route handler.
3. **Zero-dependency Node.js HTTP Server** (`node-server.mjs`) — run locally in one command:
   ```bash
   node examples/backend-api/node-server.mjs --port 8788
   ```

## Wire Contract

### `GET /api/fun-clicker`
```json
{
  "success": true,
  "authenticated": false,
  "businessDate": "2026-12-04",
  "todayCount": 142,
  "yesterdayCount": 388,
  "totalCount": 1920,
  "myCount": 0,
  "topCount": 310,
  "acceptedDelta": null,
  "rateLimited": false,
  "retryAfterSeconds": 0
}
```

### `POST /api/fun-clicker`
Request body:
```json
{ "delta": 15 }
```
- Clamps `delta` to `1..40` per batched request.
- Blocks cross-site requests via `Sec-Fetch-Site` / `Origin` checks (`403`).
- Enforces sliding-window rate limit (`120` clicks / `10s` → `429` + `Retry-After: 30`).
