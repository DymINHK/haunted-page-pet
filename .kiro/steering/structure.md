# Structure Steering — Haunted Page Pet

## Repository layout
```
haunted-page-pet/
  .kiro/
    steering/   product.md / tech.md / structure.md   (this file)
    specs/      core-widget/ haunted-themes-audio/ milestone-effects/
    hooks/      agent hooks for typecheck/test & spec sync
  src/
    assets/
      pets/                  locally bundled dual-state Alpha WebP figurines + orb badge
      gallery/               locally bundled 3:4 SFW Nocturne Gallery artwork covers
    components/
      FunPetWidget.tsx       flagship interactive widget component (standalone & API modes)
      FunPetWidget.css       @layer haunted-pet isolated styles & theme physics
    demo/
      NocturneGalleryApp.tsx bilingual EN/ZH visual gallery showcase + Haunted Studio
      nocturne-gallery.css   responsive 3:4 gallery grid & floating UI spacing
      site-themes.css        6-palette light/dark CSS token system
    lib/
      fun-themes.ts          4 flagship dual-state themes + SVG sanitizer
      fun-sound.ts           zero-external-audio Web Audio synthesizer (8+ recipes)
      fun-easter-eggs.ts     on-demand Canvas milestone engine (520/666/888/1314/9999)
      fun-counter.ts         counter model, 120/10s rate limiter, 40/batch sync & sanitising
      fun-cst.ts             Beijing CST 04:00 business-day & 3-day non-repeat rotation
      fun-theme-preference.ts theme, mute, collapse, and language preference store
      buzz-simulation.ts     standalone-mode community diurnal activity simulation
    index.ts                 library entrypoint
    embed.ts                 Shadow DOM single-script embed entrypoint
    main.tsx                 Nocturne Gallery demo entrypoint
  examples/
    vanilla-html/index.html  zero-build embed demo
    backend-api/             core.ts + Cloudflare Worker (D1) + Next.js Route + Node server
  tests/                     node --test suites
  .github/workflows/         GitHub Pages build & deploy workflow
  index.html / package.json / vite.config.ts / vite.embed.config.ts / README.md / LICENSE
```

## Rules
- One feature = one spec folder. Keep `.kiro/specs/*/tasks.md` checkboxes synchronized with
  implemented code and verified tests.
- `src/lib` modules stay framework-free (pure TypeScript) so they can be unit-tested directly
  without React or a browser bundler.
- The `/.kiro` directory is part of the deliverable: never gitignore it, never move it.
- Keep `examples/vanilla-html/index.html` and the Nocturne Gallery demo free of external audio or
  third-party CDN requests.
