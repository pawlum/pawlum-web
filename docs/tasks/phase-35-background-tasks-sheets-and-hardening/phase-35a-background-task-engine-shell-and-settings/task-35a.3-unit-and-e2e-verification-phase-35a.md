# Task 35A.3: Phase 35A Unit & Multi-Viewport Playwright E2E Verification

## Objective

Add comprehensive component unit tests for `<app-background-tasks-pill>` and `<app-background-tasks-panel>`, plus a multi-viewport Playwright E2E suite verifying the shell integration, settings governance, reduced-motion compliance, and mobile ergonomics before merging Phase 35A into `develop`.

## Target Files & Line Pointers

- **New:** `src/app/shared/components/background-tasks-pill/background-tasks-pill.spec.ts`
- **New:** `src/app/shared/components/background-tasks-panel/background-tasks-panel.spec.ts`
- **New:** `tests/e2e/phase-35a-background-task-center-shell.spec.ts`
- **Edit:** `docs/tasks/phase-35-background-tasks-sheets-and-hardening/phase-35a-background-task-engine-shell-and-settings/index.md` (mark Phase 35A tasks `[x]` and status `Completed`)

## Test Coverage Checklist

### 1. Component Unit Tests (Vitest + TestBed)

- `background-tasks-pill.spec.ts`:
  - Hidden when `BackgroundTaskService` has no tasks.
  - Renders running count/percentage, failed state badge, and completed state badge.
  - Toggles panel open/closed on click.
- `background-tasks-panel.spec.ts`:
  - Renders running, completed (with custom action buttons), and failed (with Retry) items.
  - Cancel button invokes `cancelTask(id)`; Retry button invokes `retryTask(id)`; Clear button removes only completed/cancelled tasks and keeps running/failed tasks.
  - Escape key closes the panel.

### 2. Playwright E2E (`tests/e2e/phase-35a-background-task-center-shell.spec.ts`)

- **Desktop (`1280×800`):**
  - Idle state: `background-tasks-pill-header` is not rendered on `/`.
  - `/settings?tab=general`: change `backgroundTaskAutoDismiss` to `'10s'` and verify persistence across reload; search for `"segundo plano"` / `"background"` in Settings Search and verify jump-to-section.
  - System notifications toggle displays safe state when `Notification` is denied/unsupported without throwing console errors.
- **Mobile (`375×812` & `320×568`):**
  - Zero horizontal overflow (`scrollWidth <= clientWidth`) on `/` and `/settings?tab=general`.
  - Touch targets `>= 44×44px` on the settings controls.

## Verification Gate

1. `npm run verify:quiet` — all 5 gates green.
2. `npx playwright test tests/e2e/phase-35a-background-task-center-shell.spec.ts` — 100% passing.
3. Mark Phase 35A `index.md` checkboxes `[x]` and `Completed`, merge into `develop`, push, and proceed to Phase 35B.
