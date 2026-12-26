# Phase 35A: Background Task Engine, Non-Blocking Shell UI & Settings Governance

- **Status:** Completed (`v3.6.0` shared release — no version bump in `package.json` / `package-lock.json`)
- **Branch:** `feat/phase-35a-background-task-center-shell`
- **Target Version:** `3.6.0` (locked; shared across Phases 32, 33A, 33B, 34A, 34B, 34C, 35A, 35B, and the pre-release hardening sweep)
- **Bundle Budget Policy (Temporary for Phase 35):** Prioritize clean architecture and immediate shell responsiveness over awkward lazy workarounds. If the initial bundle exceeds `985kB`, raise `angular.json` `initial.maximumError` temporarily to `1050kB` (keeping `@defer` naturally on the expanded `<app-background-tasks-panel>` popover/sheet). The dedicated post-Phase 35 Performance & Hardening Sweep will audit and re-tighten the budget before releasing `v3.6.0` to `main`.

---

## 1. Objective

Build the foundational, Signal-first **Background Task Center** in `@core/*` and `@shared/*`:

1. A centralized, reactive `BackgroundTaskService` managing concurrent long-running Local-First tasks (deterministic `0–100%` or indeterminate progress, cancellation via `AbortController`, retry callbacks, result actions with cleanup hooks, bounded 10-item session history, configurable auto-dismiss timers for succeeded tasks, and persistent failed tasks).
2. Opt-in **Web Notifications API** alerts (`backgroundSystemNotifications`, default `false`) firing strictly when `document.hidden === true` on completion or failure, alongside `/settings?tab=general` governance (`backgroundTaskAutoDismiss`: `'5s' | '10s' | 'manual'`, `backgroundSystemNotifications`: `boolean`) persisted via `AppPreferencesService` + Zod v4.
3. A non-blocking, theme-aware shell UI:
   - Compact `<app-background-tasks-pill>` integrated into `<app-top-header>` when visible (hidden when there are no active or recent tasks).
   - Discreet floating fallback pill in `app.html` on headerless routes (`/settings`, `/reader/:id`, `/listen/:id`, or when `showTopHeader` is off), dynamically clearing `<app-bottom-nav>`, `<app-audiobook-mini-player>`, and `<app-reading-familiar>` (`hasFamiliarOverlayAbove`).
   - Expandable `<app-background-tasks-panel>` (`@defer`): anchored popover on desktop (`>= 768px`) and GPU-composited bottom-sheet on mobile (`< 768px`), honoring `reducedMotion`, `aria-live="polite"`, `>= 44×44px` touch targets, `320px` zero-overflow, and Feline yarn-thread progress styling under `themePack() === 'feline'`.

---

## 2. Atomic Tasks

- [x] **[Task 35A.1: Background Task Engine, Web Notifications Bridge & Settings Governance](task-35a.1-background-task-engine-notifications-and-settings.md)**
- [x] **[Task 35A.2: Non-Blocking Top Header Pill, Floating Fallback & Desktop Popover / Mobile Bottom-Sheet](task-35a.2-non-blocking-pill-popover-and-bottom-sheet-shell.md)**
- [x] **[Task 35A.3: Phase 35A Unit & Multi-Viewport Playwright E2E Verification](task-35a.3-unit-and-e2e-verification-phase-35a.md)**

---

## 3. Architectural Boundaries & Guardrails

- **Layer Boundaries:** `BackgroundTaskService`, `background-task.model.ts`, and `background-notifications.utils.ts` live in `@core/*` (zero `@domain/*` or `@features/*` imports). `<app-background-tasks-pill>` and `<app-background-tasks-panel>` live in `@shared/components/` (usable by `<app-top-header>` and `app.html`).
- **Memory & Cleanup:** Every auto-dismiss timer uses `DestroyRef.onDestroy()` cleanup; dismissing a task or evicting it beyond the 10-item history cap invokes optional `onDispose()` (e.g., to revoke Blob ObjectURLs in Phase 35B).
- **Reduced Motion & A11y:** Every spinner, progress transition, and bottom-sheet slide-up MUST honor `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)`. Every form control in `/settings` declares `id` and `name`.
- **i18n Parity:** Full `es` (default) + lazy `en` coverage. Keep `en` dictionaries in dedicated `*.en.i18n.ts` / `en.ts`.
