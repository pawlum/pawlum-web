# Phase 35H: Performance Benchmarks, Critical Regressions & Pre-`v3.6.0` Release Sync

- **Status:** Ready for Execution (Final Hardening Gate before releasing `v3.6.0` to `main`)
- **Target Version:** `v3.6.0` (keep `package.json` / `package-lock.json` at `3.6.0` — ready for `develop` → `main` release via `.agents/skills/release-lifecycle/SKILL.md`)
- **Branch:** `test/phase-35h-perf-regressions-and-release-sync` (from `develop`)
- **Recommended Model:** **Gemini 4 Neon (Medium)** for `35H.1`, `35H.2`, `35H.3` (Playwright CDP telemetry, multi-viewport E2E regressions, final Tier-2 doc & guardrail consolidation).
- **Recommended Codex Model:** **GPT-6.2 Sol (High)** for `35H.1`–`35H.3` (benchmarking, regression coverage, and release closeout). Use **GPT-6.3 Astra (High)** if the benchmarks reveal a regression that needs a system-wide diagnosis.
- **Goal:** Lock in every scroll, bundle, security, and architecture gain with permanent automated performance benchmarks (IndexedDB v10 + Chromium CDP Scroll FPS assertions), direct unit specs for high-value uncovered modules, a dedicated hardening Playwright E2E suite, new `AGENTS.md` Section 6 anti-regression guardrails, and full Tier-2 documentation sync.

---

## Atomic Task Checklist

- [x] **[Task 35H.1](task-35h.1-perf-benchmarks-idb-v10-and-scroll-fps.md)** — Upgrade Opt-In Performance Benchmarks (`tests/perf/large-scale.perf.spec.ts` → IDB v10 + Chromium CDP `/books` Grid/Detailed/Compact & `/series` Scroll FPS/Layout/RecalcStyle regression suite + expanded `src/app/perf/large-scale.perf.ts` micro-benchmarks).
- [ ] **[Task 35H.2](task-35h.2-critical-unit-specs-and-hardening-e2e.md)** — Add direct unit `.spec.ts` coverage for 10 critical uncovered modules + multi-viewport Playwright E2E `tests/e2e/phase-35-hardening-sweep.spec.ts` (zero CSP/console/autofill warnings, lazy i18n `es`↔`en`, Settings Search highlights, Factory Reset audiobook cleanup, `/about` `v3.6.0`, hover animation recovery post-scroll).
- [ ] **[Task 35H.3](task-35h.3-final-verification-guardrails-and-tier2-sync.md)** — Final Full Verification (`verify:quiet`, `test:perf`, `test:e2e`, `test:e2e:perf`, raw `Initial total` below `850 kB` with zero build warnings, 0 `>400`-line logic files), `AGENTS.md` Section 6 anti-regression guardrails, Tier-2 Doc Sync (`CONTEXT.md`, `TASKS.md`, `ROADMAP.md`, `DESIGN_SYSTEM.md`, `README.md`, `README.es.md`), and branch hygiene (`develop` ready for `v3.6.0` release).

---

## Release Readiness Checklist (Exit Criteria for `v3.6.0`)

- Initial production bundle `< 850 kB` raw with **0 build warnings**.
- `/books` Grid/Detailed/Compact scroll (down & up, 4× CPU CDP): `avg <= 18.5 ms`, `layouts <= 3` on mounted scroll, `recalcStyle <= 25` on mounted scroll, and 100% hover/ambient animations intact at rest.
- `0` non-static `.ts` logic files `> 400` lines; `0` `.html` templates `> 600` lines; `0` `.localeCompare()` runtime calls; `0` `CommonModule` imports; `0` co-exported `EN_*` i18n files; `0` unregistered `data-setting-id` entries; `0` `npm audit` vulnerabilities.
- Full `npm run verify:quiet`, `npm run test:e2e`, `npm run test:perf`, and `npm run test:e2e:perf` passing green.
