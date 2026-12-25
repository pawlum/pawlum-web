# AGENTS.md - Project Protocols & Agent Operating System

> Language: English | [Leer en Español](README.es.md)

## 1. Project Mission

Build and maintain **Pawlum**, a minimalist, visual, private, **Local-First** reading tracker, saga manager, session logger, and analytics PWA using **Angular 22+**, **TypeScript (strict)**, **Tailwind CSS v4**, **Vitest**, and **Playwright**.

## 2. Core Rules

1. **Language:** Source code, identifiers, comments, commits, PRs, skills, and `docs/` strictly in **English**. End-user UI strings default to **Spanish (`es`)** via `src/app/core/i18n/` (`README.es.md` is the sole Spanish doc mirror).
2. **SSOT & Strict Typing:** Domain models/bounds live in `src/app/domain/books/models/book.model.ts` and `src/app/features/books/models/catalog-filter.model.ts`. Validate persistent/external data with **Zod** schemas. **NO `any`** (use explicit types/generics/`unknown`) and **NO `// TODO`** or mocked implementations.
3. **Two-Tier Doc Sync:**
   - **Tier 1 (Per-Task):** Mark `[x]` in `docs/tasks/phase-XX-<name>/index.md` only (update `CONTEXT.md` only if new files/services were added). Do NOT edit `README*.md`, `docs/TASKS.md`, or `docs/DESIGN_SYSTEM.md` on intermediate subtasks.
   - **Tier 2 (Per-Phase):** Bump version in `package.json`/`package-lock.json` (Rule 10), move phase to `Completed Phases` in `docs/TASKS.md`, prune from `docs/ROADMAP.md`, mark phase `index.md` as `Completed`, sync `CONTEXT.md`, `docs/DESIGN_SYSTEM.md`, `README.md`, `README.es.md`, integrate into `develop`, and run branch cleanup.
4. **Tests:** Every feature/service/pipe/component requires Vitest + TestBed unit/component tests. Every bug fix requires a regression test. UI/navigation/responsive/flow changes require Playwright E2E (`tests/e2e/`).
5. **Branching & Releases:** `main` (production, GitHub Pages) and `develop` (daily integration). For full autonomous PR/release lifecycle (`develop` → `main`, CI, tag, GitHub Release, deploy check) and safe branch cleanup (`git branch -d`), load `.agents/skills/release-lifecycle/SKILL.md`. Never force-delete (`-D`) or delete `main`/`develop`.
6. **Verification Gate:** Iterate with `npm run test:file -- <spec-path>`. Before commit, run `npm run verify:quiet` (auto-fixes format/lint, runs `check`+`lint`+`format`+`test`+`build` in ~6 lines). Run `npm run test:e2e` for UI/layout/flow changes.
7. **Mobile & WCAG 2.1 AA:** Zero horizontal overflow down to `320px–375px`, touch targets `>= 44x44px`, `100dvh` safety, full keyboard/a11y. Load `.agents/skills/responsive-mobile-design/SKILL.md` for complex layouts/modals.
8. **Token & JIT Hygiene:** Use `CONTEXT.md` for targeted `StartLine`/`EndLine` reads; load `.agents/skills/*/SKILL.md` strictly on demand. Load `.agents/skills/concise-mode/SKILL.md` on mechanical tasks to cut output tokens.
9. **Periodic Hardening:** On milestone sweeps or user request, load `.agents/skills/periodic-project-hardening/SKILL.md`.
10. **Semantic Versioning:** Every completed phase, feature, or user-facing fix MUST bump `package.json` + `package-lock.json` (`npm version <patch|minor|major> --no-git-tag-version`) so `/about` stays accurate.
11. **Settings & Reduced-Motion Governance:** Before adding user-facing features/effects, evaluate whether `/settings` needs a toggle/control (persist via `AppPreferencesService` + Zod, expose in right tab, register in `SETTINGS_SEARCH_ENTRIES`, translate `es`/`en`). Every animation, transition, hover transform, or tint effect MUST honor `html[data-reduced-motion='reduce']`, `@media (prefers-reduced-motion: reduce)`, `adaptiveCoverTint`, and `offlineMode` where applicable.
12. **Living Guardrails:** When fixing easily regressed DevTools, CSP, IndexedDB, portability, bundle, or runtime issues, add a 1-line rule to Section 6 (and update `periodic-project-hardening` if relevant) plus a regression test.
13. **Autonomous Phase Splitting:** When planning or documenting a complex phase where splitting it into cohesive sub-phases (`XXA`/`XXB`, ~2–4 atomic tasks each under `docs/tasks/phase-XX/`) improves reasoning quality, architectural isolation, and token efficiency, perform the split autonomously without asking first (sharing the same target version when appropriate).

## 3. Dynamic Model Routing & Quota Optimization

- **Tier 1 — Fast Implementation (`Gemini Helium` Low/Medium/High; supersedes legacy `Hydrogen`):** Default for well-specified `Task X.Y` specs, i18n, Tailwind v4 UI tweaks, simple unit specs, Tier-1 checkboxes, and lightweight workers (~half the per-token rate of Neon; use **Helium High** for medium logic with clear specs).
- **Tier 2 — Architecture, Docs & Complex Engineering (`Gemini 4 Neon` Medium/High / `Orchestrator (Neon)`):** Default for `/grill-me`, task specs, Tier-2 syncs, debugging, complex Signals/IndexedDB/Zod/crypto/Worker logic, multi-file refactors, Playwright E2E, and visual/CSS reviews (**Neon High/XHigh** for deep architecture only).
- **Tier 3 — Escalation (`Carbon` / `Claude`):** Reserve strictly for rare bottlenecks when Neon is insufficient.
- **`invoke_subagent`:** Accepts `'inherit' | 'flash_lite' | 'flash' | 'pro'` only. On Neon/Helium, pass `Model: "inherit"` for `research`/`self`; on heavy weekly models, pass `"flash"`/`"flash_lite"`. Always pass `Model: "flash"` for `browser` unless requested otherwise.
- **Session Hygiene:** Proactively give 1-line UI model switch tips at phase/task transitions and recommend fresh chat or `/compact` after each atomic `Task X.Y`.

## 4. Iteration Loop

`[Targeted Spec] -> [Minimal Edit + Tests] -> [npm run verify:quiet] -> [Two-Tier Doc Sync] -> [Semantic Commit]`

Use Conventional Commits (`feat`, `fix`, `refactor`, `test`, `docs`, `style`, `chore`).

## 5. Angular 22+ Invariants

- **Components:** Standalone `OnPush`, native `@if`/`@for (track ...)`/`@switch` (never `*ngIf`/`*ngFor`).
- **Reactivity:** `signal()`, `computed()`, `effect()`, `input()`, `output()`, `model()`, `viewChild()`. No `BehaviorSubject` for UI/service state; never mutate signals in place.
- **DI & Host:** `inject()` and `host: { ... }` only (never `@HostBinding`/`@HostListener`).
- **Style & Media:** Tailwind v4 with `[class]`/`[style]` (never `ngClass`/`ngStyle`/`transition-all`). Dynamic/base64 `<img>` uses `loading="lazy" decoding="async"`.
- **Persistence:** `IndexedDB` primary + `LocalStorage` fallback + `QuotaExceededError` handling via `StorageAdapterService`.

## 6. Anti-Regression Guardrails

- **Form A11y:** Every `<input>`, `<select>`, and `<textarea>` MUST declare `id` or `name`.
- **CSP & Zod v4:** Keep `import './app/core/zod-config'` (`z.config({ jitless: true })`) FIRST in `src/main.ts` and `src/test-setup.ts`. Always use `import * as z from 'zod'` (never `import { z } from 'zod'`, enforced by ESLint) so Zod v4 tree-shakes its 64 locales, and enforce `.min()`/`.max()` on all strings/numbers/arrays/records. Never add `'unsafe-eval'`, `'unsafe-inline'` to `script-src`, or inline `<script>` tags (`inlineCritical: false` in `angular.json`).
- **Bundle, Icons & i18n:** Register icons in `src/app/core/icons/lucide-icons.ts` via `<svg [lucideIcon]>` (never import `@lucide/angular` classes or `CommonModule`). Keep `en.ts` lazy-loaded inside `I18nService` with `EN_*` dictionaries in dedicated `*.en.i18n.ts` files (never co-exported with `ES_*`). Wrap secondary modals, non-default tabs, and below-the-fold widgets in `@defer`.
- **Security, Offline & eBooks:** Gate every `fetch()` and remote `new Image()` on `appPreferences.offlineMode()`. Sanitize `blob:` iframe HTML via `foliate-sanitizer.utils.ts` + `<meta CSP script-src 'none'>`. Enforce ZIP bounds, MIME/size limits, and CSV formula-injection neutralization (`=`, `+`, `-`, `@`). Encrypted backups: PBKDF2-SHA256 `>= 600_000` + AES-GCM `additionalData` (AAD), preserving legacy decryption.
- **IndexedDB, Memory & ACID:** Never `getAll()` binary stores (`ebookFiles`, `bookCovers`) at startup. Use single-transaction batch helpers (`putMany`, `deleteMany`, multi-store ACID) with 1 signal emission. Enforce ref-counted LRU caps in `CoverBlobService` (never evict `refCount > 0`), and ALWAYS resolve `Book.coverUrl` through `ResolveCoverPipe` or `CoverBlobService`. Cascade-delete dependent logs/covers/eBooks/annotations and include every store/preference/cache in `factoryResetAllData()` and backup export/import.
- **Runtime & Frame Budget:** Never call `new Intl.*`, `toLocaleDateString('sv')`, or un-memoized `.localeCompare()` inside templates, `computed()`, or `.sort()` loops — use `src/app/core/utils/date-formatter.ts`. No side effects inside `computed()`. Clean up timers/listeners/observers via `DestroyRef.onDestroy()`. Short-circuit empty filters, debounce search inputs, use progressive windowing + `content-visibility: auto` on galleries, and offload heavy CPU tasks (ZIP, crypto, massive CSV/JSON) to Web Workers when feasible.
- **Perf Benchmarks (Opt-In):** NEVER run `test:perf` or `test:e2e:perf` inside `verify:quiet` or intermediate tasks; run on demand or during hardening phases only.
- **Architecture & CSS:** Enforce `@core/*`, `@shared/*`, `@domain/*`, `@features/*` boundaries (`core`/`shared` never import `domain`/`features`; `domain` never imports `features`). No undefined Tailwind tokens or `transition-all`. Keep source files modular (`< 400 lines`).
- **Brand, Theme Defaults & Shell Deduplication:** Keep `feline` as the default Theme Pack, keep `<app-brand-logo>` permanently full-color across all themes (never auto-monochrome), allow the Reading Familiar in any theme pack (respecting `/settings` hide & `/reader/:id`), and keep `+ Add Book` exclusively in `<app-top-header>` (never duplicate it in the desktop or mobile dock).
- **Symmetry, Clickable Entities & Cover Fallbacks:** Enforce full-width button/toolbar symmetry down to `320px–412px` (Pixel 10) with zero orphan wraps (see `responsive-mobile-design` skill), make book references clickable to open the book in lists/histories, and fall back to the first book's cover whenever a saga/collection lacks its own cover.
- **Card Stacking & Touch-Safe Autofocus:** Add `isolate` to card cover containers so internal badges/layers never paint over `<app-reading-familiar>` or `<app-top-header>`, and gate modal text-input autofocus behind `shouldAutofocusTextInput()` (`src/app/core/utils/device-input.utils.ts`) to prevent unsolicited mobile virtual keyboards.

## 7. Key Scripts

- `npm run verify:quiet` — Default pre-commit gate (`check`+`lint`+`format`+`test`+`build`, compact output).
- `npm run verify:fast:quiet` — Fast gate without production build.
- `npm run test:file -- <spec-path>` — Single Vitest spec, zero noise.
- `npm run test:e2e` — Playwright E2E suite.
- `npm run test:perf` / `npm run test:e2e:perf` — Opt-in synthetic micro-benchmarks / `--workers=1` browser stress & CDP telemetry.
- `npm run verify` / `npm run verify:fast` — Verbose CI gates.
