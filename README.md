# Haunted Page Pet 🎃👻

> A brand-new Halloween edition of an embeddable desktop-pet widget for personal blogs,
> visual galleries, documentation sites (Hexo / Hugo / VitePress), and web communities.
> Built with [Kiro](https://kiro.dev) for **Kiroween 2026 — Category: Costume Contest**.

---

## Why it stands out

- **Costume = Function** — 4 deeply crafted dual-state themes (**Ghost Cat**, **Pumpkin Pal**, **Vampire Bat**, **Haunted Lantern**), each pairing custom locally-bundled genuine-alpha figurines (idle + active states) with distinct physics (`spectral-float`, `crack-heal`, `inverted-hang`, `combo-glow`), bilingual (`EN` / `中文`) floating texts, and dedicated real-time audio synthesis.
- **Zero External Audio Files** — 100% of sounds (8+ theme recipes, milestone chimes, and cooldown feedback) are synthesized live via the **Web Audio API** using oscillators, a shared white-noise buffer, biquad filters, LFOs, and delay feedback. Zero `.mp3`/`.wav` assets, zero third-party CDN requests.
- **On-Demand Canvas Milestones** — Crossing `520`, **`666` (rolling mist + moonlight flash + glowing pumpkin rain)**, `888`, `1314`, or `9999` spawns a fixed full-screen Canvas 2D celebration (`<= 2.8s`, respects `prefers-reduced-motion`, pauses on hidden tabs) and removes the `<canvas>` node completely when done.
- **Shadow DOM Script Embed & React Component** — Drop into any static HTML site with one `<script>` tag (`dist/embed/haunted-page-pet.iife.js`) or mount `<FunPetWidget />` directly in React 18+.
- **Dual Mode + Multi-Runtime Backend Kit** — Works offline out of the box via `localStorage` (`mode="standalone"`), or batches clicks (`40` per request, `1.2s` debounce) against the included Cloudflare Worker (D1), Next.js App Router, or zero-dependency Node.js HTTP server (`examples/backend-api/`).

---

## Quick Start

```bash
npm install
npm run dev          # Start the Nocturne Gallery bilingual live demo
npm test             # Run Node 24 unit & API integration tests
npm run build        # Typecheck + build demo site (dist/)
npm run build:embed  # Build single-file Shadow DOM embed bundle (dist/embed/)
```

Or open `examples/vanilla-html/index.html` after running `npm run build:embed` to test zero-CSS-leakage script embedding on a plain static page.

---

## Embed Anywhere

### Option 1: One-Line Shadow DOM `<script>` Embed

```html
<script
  src="./dist/embed/haunted-page-pet.iife.js"
  data-lang="en"
  data-theme="ghost-cat"
  data-mode="standalone"
></script>
```

Or mount programmatically via `window.HauntedPagePet.mount({ lang: 'en', theme: 'pumpkin-pal' })`.

### Option 2: React `<FunPetWidget />`

```tsx
import { FunPetWidget } from 'haunted-page-pet';

export function App() {
  return (
    <FunPetWidget
      mode="standalone"
      lang="en"
      initialEdgeOffset={{ bottom: 140, right: 20 }}
    />
  );
}
```

### Props Reference

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `mode` | `'standalone' \| 'api'` | `'standalone'` | Local persistence with diurnal simulation, or batched API sync |
| `apiEndpoint` | `string` | `undefined` | Endpoint implementing `GET` / `POST /api/fun-clicker` |
| `customTransport` | `(delta: number) => Promise<ApiSyncResponse>` | `undefined` | Custom async transport (used by Demo's simulated API mode) |
| `storagePrefix` | `string` | `'haunted_pet_'` | `localStorage` key prefix |
| `themes` | `readonly FunTheme[]` | `HAUNTED_THEMES` | Custom or extended theme definitions |
| `lang` | `'en' \| 'zh'` | `'en'` | Bilingual UI & floating text bank language |
| `initialMuted` | `boolean` | `false` | Initial Web Audio mute state |
| `initialCollapsed` | `boolean` | Adaptive (`<= 640px`) | Start collapsed into the crystal orb badge |
| `enableSimulation` | `boolean` | `true` | Diurnal CST buzz simulation in standalone mode |
| `enableHotkey` | `boolean` | `true` | Press `[ L ]` outside inputs to trigger a pet click |
| `initialEdgeOffset` | `{ bottom?: number; right?: number }` | `{ bottom: 136, right: 20 }` | Safe resting offset to avoid overlapping host floating UI |

---

## Host-Page Coexistence (`z-index` & Styles)

- **CSS Isolation**: Script embed renders inside a closed-style **Shadow DOM**; React component wraps all CSS inside `@layer haunted-pet` with `.hpp-*` scoped class names.
- **`z-index` Layering**:
  - Host sticky headers: `100`
  - Host mobile bottom bars / utility stacks: `980` – `1000`
  - `FunPetWidget`: `1150` (with `initialEdgeOffset` keeping clear vertical separation above bottom-right utilities)
  - Milestone celebration Canvas: `9500` (`pointer-events: none`, auto-removed on completion)
  - Host full-screen gates / modals: `9999`
- **Theme Token Compatibility**: The Nocturne Gallery showcase uses `html[data-site-theme="..."]` + `.dark` CSS custom properties (`--bg-color`, `--surface-color`, `--accent-color`, `--glass-bg`, `--border-color`) across 6 light and dark palettes.

---

## Backend API Kit (`examples/backend-api/`)

Run the zero-dependency Node.js server locally in one command:

```bash
node examples/backend-api/node-server.mjs --port 8788
```

Or deploy `examples/backend-api/cloudflare-worker.ts` with Cloudflare D1 (`examples/backend-api/schema.sql`), or copy `examples/backend-api/nextjs-route.example.ts` into Next.js App Router. See [`examples/backend-api/README.md`](examples/backend-api/README.md) for the full `GET` / `POST` contract, `120 clicks / 10s` sliding-window rate limiter (`429 Retry-After`), and Beijing `04:00` CST rollover rules.

---

## How This Project Is Built (Kiro)

This project was developed spec-first using the `/.kiro` directory committed at the repository root:

- `.kiro/steering/` — `product.md`, `tech.md`, and `structure.md` governing zero external audio, locally bundled Alpha figurines, Beijing `04:00` CST business-day rollover, and strict CSS isolation.
- `.kiro/specs/` — Requirements, design, and synchronized task checklists for `core-widget`, `haunted-themes-audio`, and `milestone-effects`.
- `.kiro/hooks/` — Agent hooks (`on-save-typecheck-test.kiro.hook` and `on-spec-sync.kiro.hook`) keeping TypeScript checks, unit tests, and spec checklists synchronized.

## Disclosure

This is a **new project**, built from scratch during the Kiroween 2026 submission period (starting `2026-11-19`). It is inspired by the author's earlier open-source widget [page_pet_widget](https://github.com/DymINHK/page_pet_widget) (MIT). That earlier repository is not the submission; all code, dual-state vinyl-glass figurines, Nocturne Gallery demo, Shadow DOM embed bundle, and multi-runtime backend kit in this repository were newly built during the submission period.

## License

[MIT](LICENSE)
