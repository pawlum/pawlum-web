# Phase 35D: Scroll Engine 60 FPS Overhaul, Runtime Efficiency & Initial Bundle Reduction (< 850 kB)

- **Status:** Completed (2026-12-31)
- **Target Version:** `v3.6.0` (shared pre-release hardening sweep — do **NOT** bump `package.json` / `package-lock.json`)
- **Branch:** `perf/phase-35d-scroll-bundle-and-hardening` (from `develop`)
- **Recommended Model:** **Gemini 4 Neon (Medium/High)** for `35D.1` & `35D.2` (complex browser compositing, CDP scroll physics, route-lazy i18n architecture); **Gemini Helium (High)** for `35D.3` & `35D.4` (CSS split, collator cleanup, Zod/Settings/About sync).
- **Recommended Codex Model:** **GPT-6.2 Sol (High)** to implement `35D.1`–`35D.4` from the specs. Use **GPT-6.3 Astra (High)** for a fresh diagnosis or a redesign of scroll/compositing or bundle/i18n architecture in `35D.1` or `35D.2`.
- **Goal:** Eliminate `/books` and `/series` scroll jank (down & up) while preserving 100% of animations and UX, bring initial production bundle strictly below **`850 kB`** (`0` Angular build warnings, down from `1.02 MB`), modularize `src/styles.css`, eliminate un-memoized `.localeCompare()`, and close remaining Zod/Factory Reset/Settings Search/`/about` gaps.

---

## Verified Baseline Telemetry (2026-12-27, Pre-Hardening)

- **Initial Bundle:** `1,024.67 kB` (`main-*.js`: `787.60 kB` raw / `193.68 kB` gzip; `styles-*.css`: `218.16 kB` raw / `22.85 kB` gzip) — **exceeds `850 kB` warning budget by `+174.67 kB`**.
- **`/books` Grid Wheel Scroll (Chromium CDP, 4× CPU throttle, 200–360 WebP cover books):**
  - Baseline: `avg = 26.6–28.4 ms` (~35 FPS), `p95 = 50.0 ms`, `max = 200 ms`, `75–183` dropped frames (`> 33 ms`), `58` layouts (`92.9 ms`), `200` style recalcs (`244.9 ms`).
  - Proven A/B Target: `avg = 16.8 ms` (60 FPS locked), `p95 = 16.8 ms`, `0–1` dropped frames, `0` layouts (`0.0 ms`), `0` style recalcs (`0.0 ms`).
- **`/books` Compact Wheel Scroll (4× CPU):** `153` layouts (`204.9 ms`) down / `106` layouts (`122.5 ms`) up caused by `content-visibility: auto` height mismatch.
- **`/series` Initial Stress DOM (120 sagas):** `16,456` DOM nodes in `large-scale.perf.spec.ts`.

---

## Atomic Task Checklist

- [x] **[Task 35D.1](task-35d.1-scroll-engine-60fps-books-and-series.md)** — 60 FPS Scroll Engine (`ScrollActivityService`, scroll-only hover & ambient animation pause, `contain: layout style paint`, remove per-card `@container`, `CoverColorService` scroll pause, progressive batch tuning for `/books` & `/series`).
- [x] **[Task 35D.2](task-35d.2-bundle-halving-and-route-lazy-i18n.md)** — Initial Bundle Reduction (`< 850 kB`, 0 warnings): remove `CommonModule`, lazy-load `SETTINGS_SEARCH_ENTRIES` in `CommandPaletteDataService`, split 4 co-exported `EN_*` files, and implement route-scoped lazy ES/EN i18n domains (`settings`, `analytics`, `reader`, `explore`, `series`).
- [x] **[Task 35D.3](task-35d.3-css-modularization-and-collator-hygiene.md)** — Modularize `src/styles.css` (`687` → `< 80` lines), purge dead `books-page.css` rules, audit Tailwind CSS size & `angular.json` budgets, and replace all 10 runtime `.localeCompare()` call sites with memoized `Intl.Collator` / ISO comparisons.
- [x] **[Task 35D.4](task-35d.4-security-zod-reset-settings-and-about-sync.md)** — Harden 3 Zod schema bounds, fix `executeFactoryReset()` audiobook & background-task cleanup, register/align all 10 mismatched `data-setting-id` search entries, update `/about` (`es` + `en`) to full `v3.6.0` parity, and align PWA `theme-color` & manifest description.

---

## Guardrails & Verification

- **Zero Lost Animations:** Every card hover lift (`hover:-translate-y-1`), cover zoom (`group-hover:scale-105`), adaptive cover tint glow, streak flame flicker, and Reading Familiar animation MUST remain 100% functional whenever the user is not actively mid-scroll.
- **Reduced Motion (`AGENTS.md` Rule 11):** Every new CSS rule MUST remain neutralized under both `@media (prefers-reduced-motion: reduce)` and `html[data-reduced-motion='reduce']`.
- **Gate:** Run `npm run verify:quiet` after each task. After `35D.2` and `35D.3`, run `npx ng build --configuration production --stats-json` with visible output and confirm `Initial total` is strictly below `850 kB` raw with zero build warnings. Use `dist/pawlum/browser-stats.json` to trace module contributions.

## Closeout Verification

- Production initial bundle: `813.79 kB` raw, without build warnings; version remains `3.6.0`.
- Chromium production sampling with 360 WebP covers, 4× CPU throttling, and already-mounted cards: Grid and Compact averaged approximately `16.7 ms` per frame on repeat passes, with 1–2 layouts. The first Grid downward pass recorded 3 layouts while images entered view.
- Unit, integration, and full Playwright E2E gates are recorded at closeout; the permanent broader CDP benchmark remains planned for Phase 35H.
