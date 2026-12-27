# Task 35H.3 — Final Full Verification, Guardrails & Pre-`v3.6.0` Tier-2 Documentation Sync

## Objective

Run the complete end-to-end verification matrix across unit tests, production bundle forensics, full Playwright E2E suite, and opt-in performance benchmarks; distill newly hardened lessons into `AGENTS.md` Section 6 (`Rule 12`); complete full Tier-2 Documentation Sync; and leave `develop` clean and verified for the public **`v3.6.0`** release to `main`.

---

## Target Files & Verification Matrix

### 1. Automated Gate Matrix (All MUST Pass Green)

1. `npm run verify:quiet` (`check` + `lint` + `format` + `test` + `build` — **0 warnings**, initial bundle `< 850 kB`).
2. `npx ng build --configuration production --stats-json` — record exact before/after initial bundle metrics (`1,024.67 kB` → `< 850 kB`) and confirm zero leaks in `main-*.js`.
3. Static guardrail verification:
   - `0` non-static `.ts` files `> 400` lines; `0` `.html` templates `> 600` lines.
   - `0` runtime `.localeCompare()` calls; `0` `CommonModule` imports; `0` co-exported `EN_*` i18n files; `0` unregistered `data-setting-id` rows; `0` `npm audit --audit-level=moderate` vulnerabilities.
4. `npm run test:perf` — record Vitest 5,000-book micro-benchmark numbers.
5. `npm run test:e2e:quiet` — full Playwright E2E suite (52+ specs) passing green.
6. `npm run test:e2e:perf` — single-worker Chromium CDP stress + `/books` & `/series` Scroll FPS benchmark passing green.

### 2. Living Anti-Regression Guardrails (`AGENTS.md` Section 6 — Rule 12)

Add concise 1-line guardrails to `AGENTS.md` Section 6 (and update `.agents/skills/periodic-project-hardening/SKILL.md` if applicable):

- **Scroll-Active Compositing:** Use `ScrollActivityService` (`html.pawlum-scrolling`) to suppress catalog card hover hit-testing and pause infinite ambient CSS animations strictly while scrolling (releasing immediately on `pointerdown`), prefer `contain: layout style paint` over mismatched `content-visibility: auto` on windowed galleries, and never nest `@container` inside repeating catalog cards.
- **Route-Scoped Lazy i18n & Command Palette:** Keep feature-only i18n domains (`settings`, `analytics`, `reader`, `explore`, `series`) and `SETTINGS_SEARCH_ENTRIES` lazy-loaded outside `main.js`, and keep `initial` production bundle strictly `< 850 kB` (0 warnings).

### 3. Full Tier-2 Documentation Sync (`AGENTS.md` Rule 3)

- **Version Lock:** Keep `package.json` and `package-lock.json` at **`3.6.0`** (shared release version for Phases 32–35H).
- Mark all `index.md` checklists in `phase-35d` through `phase-35h` as `Completed`.
- Update `docs/TASKS.md` (move `Phase 35D–35H` to `Completed Phases` with verified before/after telemetry).
- Update `docs/ROADMAP.md` (remove the Pre-Release Hardening Sweep pending note, leaving `Phase 36` as next planned milestone).
- Update `CONTEXT.md` Section 2 & Section 3 (add `ScrollActivityService`, `lazy-i18n.resolver.ts`, modular `src/styles/{base,forms,modals,cards,motion}.css`, and newly split subcomponents/utils with exact structure).
- Update `docs/DESIGN_SYSTEM.md` (document `src/styles/` modular stylesheets & `html.pawlum-scrolling` scroll-guard tokens).
- Update `README.md` & `README.es.md` (reflect `v3.6.0` final hardening metrics, 60 FPS scroll engine, `< 850 kB` bundle, and modular architecture).
- Execute safe branch hygiene (`AGENTS.md` Rule 5 / `.agents/skills/release-lifecycle/SKILL.md`): integrate hardening branches into `develop` and safely delete (`git branch -d`) merged feature branches (never force-delete `-D` and never delete `main`/`develop`).
