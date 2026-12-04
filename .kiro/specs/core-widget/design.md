# Design — Core Widget

## Components
- `FunPetWidget.tsx` + `FunPetWidget.css` — flagship widget component.
  Props: `mode` (`'standalone' | 'api'`), `apiEndpoint?`, `customTransport?`, `storagePrefix`,
  `themes?`, `lang?` (`'en' | 'zh'`), `initialMuted?`, `initialCollapsed?`,
  `enableSimulation?`, `enableHotkey?`, `initialEdgeOffset?`, `onCountChange?`,
  `onThemeChange?`, `onApiTelemetry?`, `className?`, `style?`.
- `src/embed.ts` — builds `dist/embed/haunted-page-pet.iife.js` mounting `<FunPetWidget />`
  inside an isolated Shadow DOM root with styles and pet sprites bundled inline.

## State model (`fun-counter.ts`)
- `todayCount`, `yesterdayCount`, `totalCount`, `myCount`, `topCount` — non-negative
  integers, sanitised on load and on every delta (non-finite / negative / oversized deltas
  are clamped).
- `SlidingWindowRateLimiter`: tracks timestamps in a 10s window; trips 30s cooldown when
  exceeding 120 clicks.
- Gesture state machine via Pointer Events: `idle` → `pressed` (records origin) →
  `dragging` once pointer movement reaches 5px → `released` (edge snap + ratio persist) |
  `clicked` (if released below 5px threshold).

## Persistence
- One versioned JSON blob (`${storagePrefix}state_v1`) containing counter snapshot,
  viewport-relative position (`xRatio`, `yRatio`, `edge`), and business date.

## API mode & Backend Kit (`examples/backend-api/`)
- `GET` → `{ success, authenticated, businessDate, todayCount, yesterdayCount, totalCount, myCount, topCount }`
- `POST { delta }` → `{ ...snapshot, acceptedDelta, rateLimited, retryAfterSeconds }`
- `examples/backend-api/core.ts` implements shared validation, 120/10s rate limit (`429`),
  CST 04:00 rollover, and CSRF checks across Cloudflare Workers (D1), Next.js App Router,
  and Node.js HTTP server adapters.
