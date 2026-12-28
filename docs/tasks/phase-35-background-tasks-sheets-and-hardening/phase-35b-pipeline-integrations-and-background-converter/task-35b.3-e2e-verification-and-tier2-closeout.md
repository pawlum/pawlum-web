# Task 35B.3: Phase 35B Multi-Viewport E2E Verification & Tier-2 Closeout

## Objective

Verify all integrated Phase 35B background pipelines end-to-end with multi-viewport Playwright tests and perform the Tier-2 documentation closeout for Phase 35 (keeping `package.json` / `package-lock.json` locked at `3.6.0`).

## Target Files & Line Pointers

- **New:** `tests/e2e/phase-35b-background-pipelines-and-converter.spec.ts`
- **Edit (Tier-2 Closeout — Gemini Neon Medium):**
  - `docs/tasks/phase-35-background-tasks-sheets-and-hardening/phase-35b-pipeline-integrations-and-background-converter/index.md` (mark all tasks `[x]` and status `Completed`)
  - `docs/tasks/phase-35-in-progress-operation-notifications/index.md` (mark `Completed`)
  - `docs/TASKS.md` (move Phase 35A & 35B to `Completed Phases`, document pre-release Hardening Sweep next)
  - `docs/ROADMAP.md` (prune Phase 35; keep Phases 36–37)
  - `CONTEXT.md` (add `BackgroundTaskService`, `background-task.model`, `background-notifications.utils`, `background-tasks-pill`, `background-tasks-panel`, and new E2E specs)
  - `docs/DESIGN_SYSTEM.md` (document Background Task Pill, Desktop Popover, and Mobile Bottom-Sheet patterns + Feline yarn progress bar)
  - `README.md` & `README.es.md` (add concise highlight for the Background Task Center & non-blocking background converter)

## Playwright E2E Test Plan (`tests/e2e/phase-35b-background-pipelines-and-converter.spec.ts`)

1. **Backgroundable Format Conversion (`1280×800` & `375×812`):**
   - Seed a book with a linked `.txt` / `.md` eBook, open `BookDetailModal` → **Convert format**, select `.EPUB`, start conversion, verify the **Continue in background** button (`ebook-converter-minimize-btn`) or live task completion in `<app-background-tasks-pill>`.
   - Open `<app-background-tasks-panel>` (popover on desktop, bottom-sheet on `375px` mobile), verify completed conversion card renders **Download** and **Replace eBook** actions, and verify zero horizontal overflow at `320px`.
2. **`.ZIP` Backup Export on Headerless `/settings?tab=data` (`1280×800` & `320×568`):**
   - Trigger `.ZIP` backup export in `/settings?tab=data`.
   - Verify the floating fallback pill (`background-tasks-pill-floating`) appears on `/settings` (since `<app-top-header>` is hidden on `/settings`), opens the panel cleanly, shows the completed backup task, and allows dismissing/clearing it.
3. **Reduced-Motion & Accessibility Check:**
   - Enable `reducedMotion = 'reduce'`, open the mobile bottom-sheet at `320×568`, verify zero horizontal overflow and `>= 44×44px` close/action controls.

## Verification Gate

1. `npm run verify:quiet` — all 5 gates green.
2. `npx playwright test tests/e2e/phase-35a-background-task-center-shell.spec.ts tests/e2e/phase-35b-background-pipelines-and-converter.spec.ts tests/e2e/phase-34b-local-format-converter.spec.ts` — 100% passing.
3. Confirm `package.json` and `package-lock.json` remain at `3.6.0`.
4. Merge `feat/phase-35b-background-pipelines-and-converter` into `develop`, push `origin/develop`, and clean up merged phase branches with `git branch -d`.
