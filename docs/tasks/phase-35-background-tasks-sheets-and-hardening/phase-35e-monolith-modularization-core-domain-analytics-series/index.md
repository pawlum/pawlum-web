# Phase 35E: Monolith Modularization — Core, Shared, Domain, Analytics & Series (`<= 400` Lines)

- **Status:** Planned (Ready for Execution after Phase 35D)
- **Target Version:** `v3.6.0` (shared pre-release hardening sweep — do **NOT** bump `package.json` / `package-lock.json`)
- **Branch:** `refactor/phase-35e-modularize-core-domain-analytics-series` (from `develop`)
- **Recommended Model:** **Gemini Helium (High)** for `35E.1`, `35E.2`, `35E.3` (clear mechanical pure-util extraction preserving `@Injectable` facades); **Gemini 4 Neon (Medium)** for `35E.4` (`SagaDetailModal` 1,236-line template + 730-line component decomposition).
- **Recommended Codex Model:** **GPT-6.2 Sol (High)** for `35E.1`–`35E.4`. Check the service facade contracts in `35E.1`–`35E.3` and the template interactions in `35E.4`.
- **Goal:** Decompose every non-static `.ts` file `> 400` lines across `src/app/core/`, `src/app/shared/`, `src/app/domain/`, `src/app/features/analytics/`, and `src/app/features/series/` (22 `.ts` files + `saga-detail-modal.html` `1,236` lines) into cohesive, single-responsibility modules `<= 400` lines while preserving 100% of public facades, component selectors, `data-testid` attributes, and existing test suites.

---

## Atomic Task Checklist

- [ ] **[Task 35E.1](task-35e.1-core-services-and-app-shell-split.md)** — Split Core Services, Utils & `App` Shell (`8` `.ts` files → `<= 400` lines each).
- [ ] **[Task 35E.2](task-35e.2-shared-and-domain-services-split.md)** — Split Shared Components (`entity-share-modal.ts`, `reading-familiar.ts`) & Domain Services/Utils (`books.service.ts`, `reading-stats.service.ts`, `series.service.ts`, `series.utils.ts`, `series-aggregation.utils.ts` — `7` `.ts` files → `<= 400` lines each).
- [ ] **[Task 35E.3](task-35e.3-analytics-engine-and-export-split.md)** — Split Analytics Service & Pure Utils (`analytics.service.ts`, `analytics-period.utils.ts`, `analytics-distributions.utils.ts`, `analytics-records.utils.ts`, `analytics-kpi.utils.ts`, `reading-card-export.utils.ts` — `6` `.ts` files → `<= 400` lines each).
- [ ] **[Task 35E.4](task-35e.4-saga-detail-modal-decomposition.md)** — Decompose `SagaDetailModal` (`saga-detail-modal.ts` `730` lines + `saga-detail-modal.html` `1,236` lines) into focused subcomponents (`<= 400` lines `.ts`, `<= 500` lines `.html`).

---

## Non-Negotiable Modularization Invariants

1. **Zero Public API Breaks:** Preserve every `@Injectable({ providedIn: 'root' })` service class name, public signal/method signature, and re-exported pure helper so callers and existing `.spec.ts` files require minimal or zero churn.
2. **Clean Architecture Boundaries (`AGENTS.md` Section 6):** `core/` and `shared/` NEVER import `features/`; `domain/` NEVER imports `features/`.
3. **Strict Typing & OnPush:** Zero `any`, zero `CommonModule`, standalone `OnPush`, native `@if`/`@for`/`@switch`, `input()`/`output()`/`inject()` only.
4. **Hard Line Cap:** Every refactored `.ts` file MUST be strictly `<= 400` lines (target `220–360` lines for comfortable future maintenance).
5. **Verification Gate:** Run targeted `npm run test:file -- <affected-specs>` while splitting, then `npm run verify:quiet` before committing each task.
