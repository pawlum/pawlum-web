---
name: periodic-project-hardening
description: On-demand 8-pillar project health audit, token-efficiency remediation, DevTools/bundle/IndexedDB/PWA/security hardening, and Clean Architecture consolidation protocol. Activate whenever the user requests a periodic project hardening phase, post-milestone stabilization sweep, or general codebase audit after completing several feature phases.
---

# Periodic Project Hardening & Consolidation Protocol (On-Demand Reference)

> **Mission:** After developing several feature phases (e.g., every 4–6 phases, or whenever explicitly requested by the user), execute a deterministic, token-efficient **Project Hardening & Consolidation Sweep** (modeled after `Phase 12` and `Phase 23`). This protocol scales dynamically to any codebase size, any number of routes/domains, and any project maturity stage.

> **Codex model handoff:** Follow [the project model routing rules](../../../AGENTS.md#codex). Use the deep-analysis setting for the sweep and phase specification. Choose the executor per approved atomic task, using the critical implementation setting for cross-module or high-risk changes.

---

## 1. Low-Token Static Diagnostic Sweep (Run First — Never Read Files Blindly)

Before reading full source files or proposing tasks, use the current client's shell tool to collect diagnostic results. Run the production build separately with visible output.

```bash
# 1. File size & token monolith radar (flag TS/HTML/CSS/MD files > 350 lines)
find src docs -type f \( -name "*.ts" -o -name "*.html" -o -name "*.css" -o -name "*.md" \) ! -name "*.spec.ts" | xargs wc -l | sort -nr | head -n 30

# 2. Clean Architecture boundary & convention radar
grep -rn "from '.*features/" src/app/core/ src/app/shared/ || true
find src/app -name "*.component.ts" -o -name "*.component.html" -o -name "*.component.spec.ts"

# 3. Runtime performance, DevTools & anti-pattern radar
grep -rn "new Intl\.\|toLocaleDateString('sv')\|\.localeCompare(" src/app/ --include="*.ts" | grep -v "spec.ts" || true
grep -rn "transition-all" src/ || true
grep -rn "BehaviorSubject\|@HostBinding\|@HostListener\|\*ngIf\|\*ngFor\|ngClass\|ngStyle\|CommonModule" src/app/ || true
grep -rn "\bany\b" src/app/ --include="*.ts" | grep -v "spec.ts" | grep -v "//" || true
grep -rn "<img " src/app/ --include="*.html" | grep -v 'loading="lazy"' || true

# 4. Security, Zod v4 CSP, bounds, offlineMode & audit radar
sed -n '1p' src/main.ts
rg -n 'z\.config\(\{ jitless: true \}\)' src/app/core/zod-config.ts src/test-setup.ts
grep -rn "z\.string()\|z\.array(\|z\.record(" src/app/ --include="*.schema.ts" || true
grep -rn "fetch(" src/app/ --include="*.ts" | grep -v "spec.ts" || true
npm audit --audit-level=moderate || true
```

Review these diagnostics:

1. **DevTools Form `id`/`name` Check:** Scan all `<input>`, `<select>`, `<textarea>` in `src/app/**/*.html` for elements missing both `id` (`id=`, `[id]=`, `[attr.id]=`) and `name` (`name=`, `[name]=`, `[attr.name]=`).
2. **Production Bundle:** Run `npx ng build --configuration production --stats-json`. Record `Initial total` and any warnings from the terminal output. In `dist/pawlum/browser-stats.json`, find the actual `main-*.js` key under `outputs` and inspect its `inputs` to trace eager dependencies and missed tree shaking.
3. **Zod Bootstrap:** Verify that the first import in `src/main.ts` loads `src/app/core/zod-config.ts`. Check the `jitless` calls in that module and in `src/test-setup.ts`.

Use the diagnostic results to find the relevant source ranges.

---

## 2. The 8 Mandatory Audit & Hardening Pillars

Every Periodic Hardening Sweep MUST evaluate the entire application (especially domains added since the last hardening phase) against these 8 pillars:

### Pillar 1: AI Token Hygiene, Monolith Splitting, i18n Parity & Tooling Speed (Always Task X.1–X.2)

- **Modularization:** Review frequently edited files flagged by the size scan. Use the TypeScript and template targets in [the project guardrails](../../../AGENTS.md#6-anti-regression-guardrails) and the phase's acceptance criteria. Split a file when the split gives it clearer responsibilities or makes subsequent tasks easier to verify. Preserve public `@Injectable` facades. Treat long dictionaries and historical docs as review candidates.
- **Component & Modal Deduplication:** Audit sibling components (e.g., create vs edit modals) for >50% structural duplication and consolidate shared form factories/field components while preserving wrapper selectors.
- **i18n Parity & Hygiene:** Verify 100% `es`/`en` key and `{placeholder}` parity, prune dead unused i18n keys and unused preference fields, and eliminate any hardcoded UI strings or `aria-label` attributes outside `I18nService`.
- **Verification Gate Caching:** Verify `scripts/verify-quiet.mjs` covers all directories, uses `--cache` for ESLint/Prettier, type-checks unit + spec projects, and emits minimal console output.
- **Context Map Precision:** Verify the paths and symbols in `CONTEXT.md`, and check any line pointers in active task specs against the source. Keep policy in `AGENTS.md`, the source map in `CONTEXT.md`, and detailed procedures in skills.

### Pillar 2: Legal, Privacy, Security, CSP, ZIP & eBook/Zod Hardening

- **`/about` & Transparency Parity:** Check that `/about` accurately describes shipped features, local storage, Offline Mode, opt-in networking, hardware permissions, and backup capabilities. Compare its statements with the app, the external endpoints in `src/index.html`, the project's AGPL-3.0 `LICENSE`, and the third-party attributions.
- **Zod v4 Strict CSP (`jitless`) & Schema Bounds (`*.schema.ts`):**
  - Verify both entry points using the Zod bootstrap check in Section 1.
  - Every `z.string()` MUST enforce explicit `.max(...)` character bounds (IDs $\le 128$, titles/names $\le 300\text{–}500$, notes $\le 5,000\text{–}20,000$, base64 covers $\le 500,000$, encrypted ciphertext aligned with `MAX_BACKUP_FILE_BYTES`, ISO timestamps $\le 64$).
  - Every `z.number()` MUST enforce realistic `.min(...)` and `.max(...)` bounds (pages $\le 100,000$, years $\le 2100$, binary size $\le 1\text{ GiB}$).
  - Every `z.array()` and `z.record()` (including external API schemas and legacy raw `Book[]` import paths) MUST enforce explicit collection caps (`MAX_BACKUP_RECORDS = 25_000`, API caps $\le 100$) to prevent memory exhaustion / DoS.
- **ZIP Archive, Crypto & Import/Export Pipeline Guards:**
  - Verify `zip-archive.utils.ts` enforces `MAX_ZIP_ENTRIES`, per-entry `MAX_ZIP_ENTRY_BYTES`, cumulative `MAX_ZIP_TOTAL_UNCOMPRESSED_BYTES` (with streaming `reader.cancel()` inside `inflateRawBytes()`), CRC-32 validation, and rejects `..` path traversal and null bytes.
  - Enforce file size caps (`MAX_BACKUP_FILE_BYTES`), explicit extension & MIME whitelist checks, mandatory CSV headers, and **CSV Formula Injection (DDE) neutralization** (`=`, `+`, `-`, `@` prefixes) inside the **service/utils layer** (not only UI components).
  - Verify `backup-crypto.utils.ts` targets OWASP-aligned PBKDF2-SHA256 iterations (`>= 600_000` for new encryptions while preserving backward-compatible decryption) and authenticates envelope metadata (`format`, `version`, `payloadType`, `kdf`, `iterations`) via AES-GCM `additionalData` (AAD).
  - Verify cross-tab `BroadcastChannel` payloads in `TabSyncService` are strictly schema-validated and guard concurrent edits with `updatedAt` checks where applicable.
- **Same-Origin eBook / Untrusted HTML Sandboxing:**
  - Any third-party reader or `blob:` iframe rendering user-supplied HTML/XHTML/SVG (e.g., `foliate-js`) MUST sanitize inline `<script>`, `<iframe>`, `<object>`, `<embed>`, `<applet>`, `<base>`, `<meta http-equiv="refresh">`, `on*` event attributes, and `javascript:`/`vbscript:` URIs, AND inject `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; ...">` prior to `URL.createObjectURL()`. Avoid `sandbox="allow-same-origin allow-scripts"` on non-WebKit browsers.
- **Offline Mode & Image Pipeline Guards:**
  - Verify **every** `fetch()` and remote `new Image()` loader (`BookMetadataService`, `CoverEnrichmentService`, `ImageOptimizerService`, `CoverColorService`) enforces `appPreferences.offlineMode()` before touching the network.
  - Verify image pipelines enforce `AbortController`/load timeouts, `Content-Length` / byte-length limits before decoding, MIME whitelists, and `isSafeCoverUrl` checks.
  - Verify `src/index.html` CSP and `npm audit --audit-level=moderate` (0 vulnerabilities).

### Pillar 3: Local-First PWA, Offline App Shell & Brand Asset Parity

- **Service Worker & Manifest (`ngsw-config.json` & `public/manifest.webmanifest`):**
  - Run `npm run test:e2e:pwa` against the production Pages base path in Chromium and WebKit. Verify lazy route chunks, fonts and the PDF worker are precached for first offline use. Optional WASM tools may populate their cache on first use; review external cache groups separately. Set `PWA_PROFILE_CONNECTION=1` for the optional 10 Mbps / 80 ms shell installation profile, and compare the reported gzip bytes and time to cache readiness. Keep the JavaScript precache for unvisited offline routes.
  - Verify `public/manifest.webmanifest` includes installability-required raster PNG icons (`192x192`, `512x512`, and `maskable`), `id`, `scope`, `description`, `lang`, and palette-aligned `background_color`/`theme_color`.
- **Brand Assets & Document Head (`src/index.html`):**
  - Verify `public/favicon.svg`, `public/favicon.ico`, `<link rel="apple-touch-icon">`, and light/dark `<meta name="theme-color">` tags match Pawlum's active design tokens with no conflicting duplicates or framework placeholders.

### Pillar 4: IndexedDB ACID Resilience, Batch Writes & Cross-Service Portability Sync

- **Connection Lifecycle, Startup Memory & ACID Durability:**
  - Ensure `StorageAdapterService` handles `db.onclose`/`db.onversionchange`, uses a `settled` guard on `onerror`/`onabort` in **every** transaction helper (`set`, `putMany`, `remove`, `clearStore`, `replaceStore`), resolves writes on `transaction.oncomplete`, cleans stale `localStorage` fallback keys on IDB recovery (skipping redundant per-item `localStorage` deletes in `putMany` when no legacy fallback keys exist), maintains IndexedDB secondary indexes for large stores (`readingLogs` by `bookId`/`date`, `books` by `status`), and never calls `store.getAll()` on binary blob stores (`ebookFiles`, `bookCovers`) at startup (keep lightweight metadata stores updated atomically).
  - Verify domain services handle `storage.set() === false` (`QuotaExceededError`) cleanly instead of silently mutating in-memory signals.
- **Batch Mutations (1 Transaction + 1 Signal Emission):**
  - Audit all bulk operations (`DataHealthService.applyAllAutoFixes`, `EbookStorageService.cleanupOrphans`, `DataPortabilityService.restoreStagedEbooks` / `applyPreferences`, `SeriesService` bulk link/unlink). Never loop sequential `await storage.set()` or trigger $N$ intermediate Signal emissions; use single-transaction batch helpers (`putMany`, `deleteMany`, `replaceLibraryStores`).
- **Cross-Domain Portability, Rollback & Factory Reset Matrix:**
  - Inventory each app-owned store, preference, and cache from the storage schema and `CONTEXT.md`. Verify factory reset clears each applicable store and resets its in-memory state.
  - For backup and restore, record included, optional, and excluded data per format. Check merge and overwrite rollback, the storage quota breakdown, and orphan cleanup without requiring a page reload.
- **Bounded In-Memory & `ObjectURL` Caches:** Ensure every in-memory cache (`BookMetadataService`, `CoverColorService`, `CoverBlobService` `objectUrlCache`, `date-formatter.ts`) enforces an explicit LRU or max-entry cap **in RAM** (revoking evicted `ObjectURL`s safely) and defers reactive blob hydration via `queueMicrotask` to avoid synchronous template read spikes.

### Pillar 5: Runtime Algorithmic Efficiency, Reactivity Hygiene & Leak Prevention

- **Memoized `Intl.*` & Collation:** Never instantiate `new Intl.DateTimeFormat`, `new Intl.NumberFormat`, `new Intl.Collator`, `toLocaleDateString('sv')`, or un-memoized `.localeCompare()` inside templates, `computed()` signals, or `.sort()` loops. Route all formatting/collation through memoized helpers in `src/app/core/utils/date-formatter.ts`.
- **Single-Pass $O(N)$ Engines, Fast-Paths & Large-Scale Rendering:**
  - Decouple expensive all-time `computed()` datasets from fast-changing filter/period signals (e.g., `baseHybridData` vs `periodDataset`; `booksSearchIndex` + shared `secondaryFilteredBooks` with an **empty-criteria fast-path** returning `books()` directly; `logMetrics` vs `bookMetrics`).
  - Collapse chained `.filter().map().reduce()` multi-pass scans into single-pass `for` loops, hoist string normalization outside loops (including `CommandPalette` item indexing), debounce interactive search inputs, and avoid UTC vs local date mismatches.
  - Apply progressive windowing and paint containment to large galleries. Use real-size layout, style and paint containment for windowed cards, keep container queries at gallery level, and gate hover, ambient motion and cover tint work on scroll activity while preserving native hit testing and releasing on pointerdown.
  - Offload heavy CPU pipelines (`.ZIP` compression/decompression, PBKDF2/AES-GCM crypto, massive CSV/JSON parsing) to Web Workers (with safe fallback) to eliminate main-thread freezes on large libraries.
  - Gate and debounce expensive derived maintenance tasks (e.g., `computeStorageBreakdown` only when visible, without stringifying multi-MB base64 covers).
- **Structural Signal Equality (`equal`) & Effect Discipline:**
  - Add custom `equal` comparators to flat summary/KPI/bounds `computed()` signals so reference rotations with identical values do not re-render templates.
  - Never perform side-effects (signal allocation, timer scheduling) inside `computed()`. Wrap non-dependency reads inside `effect()` with `untracked()`.
- **Timer, Listener, DOM & `ObjectURL` Hygiene:**
  - Clean up every `setTimeout`/`setInterval`/event listener via `DestroyRef.onDestroy()` (including modal close transitions and blur handlers). Remove unused high-frequency timers.
  - Evict detached iframe/chapter `Document` cleanups on chapter navigation, avoid double style/layout effects, guard singleton async lifecycles with monotonic tokens, and defer `URL.revokeObjectURL()` (~1000ms) after `link.click()` for Safari/mobile download safety.

### Pillar 6: Bundle Size, Dependency Tree-Shaking, `@defer` & CSS Integrity

- **Dependency Tree-Shaking (`browser-stats.json`):**
  - Audit `main-*.js` inputs: ensure Zod imports tree-shake unused locales/JSON-schema processors, icon libraries emit pure SVG data via `<svg [lucideIcon]>` with cached `DocumentFragment` + `cloneNode(true)` mounts (and zero `CommonModule` imports in standalone components), and inactive i18n locales load lazily on switch.
  - Acknowledge legitimate lazy-chunk CommonJS dependencies via `allowedCommonJsDependencies` in `angular.json` so `ng build --configuration production` emits **0 warnings**.
- **`@defer` Secondary Trees:** Audit every route page (`DashboardPage`, `BooksPage`, `SeriesPage`, `StatsPage`, `SettingsPage`, `ReaderPage`, `App`). Any secondary modal, non-default tab, reader drawer/panel, or below-the-fold/hidden widget MUST be wrapped in `@defer`.
- **CSS & Media Integrity:**
  - Eliminate `transition-all` in favor of discrete properties; prune unused custom classes in `src/styles.css`; fix any undefined Tailwind v4 utility classes that silently generate no CSS.
  - Ensure every dynamic/cover `<img>` includes `loading="lazy" decoding="async"`.
- **Bundle Budget Tightening:** Check the raw initial bundle against the project limit in `AGENTS.md` and inspect the main chunk for eager feature dictionaries and Settings Search entries.

### Pillar 7: Clean Architecture Boundaries, Rule 11 Governance & DevTools A11y

- **Zero Dependency Inversion:** `src/app/core/` and `src/app/shared/` MUST NEVER import from `src/app/features/`. Cross-feature contracts belong in `src/app/core/models/` (with optional re-exports in features).
- **DRY Extraction (`src/app/shared/`):** Extract duplicated display helpers, form builders, or pure utilities shared by 2+ features into `src/app/shared/`.
- **Unified Angular 22+ Naming & Invariants:** 100% suffixless component filenames (`*.ts`, `*.html`, `*.spec.ts`), `ChangeDetectionStrategy.OnPush`, native `@if`/`@for`/`@switch`, `inject()`, and `host: { ... }` metadata.
- **Settings & Rule 11 Governance Audit:**
  - Verify every `data-setting-id` row in `/settings` is discoverable via `SETTINGS_SEARCH_ENTRIES` with bilingual keywords.
  - Verify every `[style.--book-tint]` element sets `[attr.data-book-tint-active]` and degrades to a neutral surface when `adaptiveCoverTint` is disabled.
  - Verify every animation, transition, `animate-pulse`, and hover lift/scale transform (`hover:-translate-y-*`, `group-hover:scale-*`, `active:scale-*`) is neutralized under **BOTH** `@media (prefers-reduced-motion: reduce)` **AND** `html[data-reduced-motion='reduce']`.
  - Verify every `<input>`, `<select>`, and `<textarea>` has a unique `id` or `name` (zero Chrome DevTools autofill/a11y warnings).

### Pillar 8: Regression Coverage & Documentation Parity (Tier-2 Sync)

- **Unit, Playwright E2E & Opt-In Performance Regression Specs:**
  - Audit for any non-model/non-i18n `.ts` file missing a `.spec.ts` (target ~100% file coverage on schemas/services/utils).
  - Every hardened security guard (Zod `jitless`, ZIP bomb, eBook XSS, `offlineMode`, CSV Formula Injection, AES-GCM AAD), batch transaction, rollback fix, or Rule 11 fix MUST include a targeted unit spec and/or Playwright E2E regression test (including zero-CSP/console-error boot check and `/about` parity check).
  - **Opt-In Performance Benchmarks (On-Demand Only):** Maintain dedicated, strictly **opt-in** synthetic Vitest micro-benchmarks (5,000+ books / 15,000+ logs) and single-worker (`--workers=1`) Playwright browser stress tests (frame average and p95, LCP/Long Tasks/CLS/JS Heap leak checks). NEVER include them in `npm run verify:quiet` or intermediate `Task X.Y` runs; execute them only on demand during Periodic Hardening sweeps or when explicitly recommended after high-impact data/UI phases.
- **Closeout & Anti-Regression Rules:** Apply [the project rules](../../../AGENTS.md#2-core-rules) for documentation, versioning, branch operations, and targeted regression coverage.

---

## 3. Execution Modes (How to Apply This Protocol)

When the user asks to apply the periodic hardening process, determine whether they want a **Full Hardening Phase** or an **Immediate Post-Phase Hardening Pass**:

### Mode A: Full Hardening Phase (`Phase XX: Final Hardening & Optimization`)

Use when 3+ feature phases have accumulated since the last hardening phase:

1. Run the **Section 1 Low-Token Static Diagnostic Sweep** + `browser-stats.json` forensics + DevTools console audit first.
2. Present the findings by pillar. Use the phase planning guidance in [CONTEXT.md](../../../CONTEXT.md#phase-planning) for unresolved architectural trade-offs.
3. Write the phase index and atomic task specs in dependency and risk order. Schedule modularization early when it helps later tasks and define a measurable target for bundle work.
4. Include exact `## Target Files & Line Pointers` in every `task-X.Y-*.md` file.

### Mode B: Immediate Post-Phase Hardening Sweep (Direct Execution)

Use when the user asks to directly audit and fix remaining rough edges right after finishing a phase:

1. Run the **Section 1 Low-Token Static Diagnostic Sweep**.
2. Group fixes into logical, atomic commits (`refactor`, `perf`, `fix`, `chore(security)`, `test`) following the 5-Step Iteration Loop (`Targeted Edit + Unit/Regression Spec` $\to$ `npm run verify:quiet` / `npm run test:e2e:quiet` $\to$ `Semantic Commit`).
3. Follow the project documentation sync rules for the scope of the pass.
