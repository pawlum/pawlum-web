# Task 31B.5 — Multi-Viewport Playwright E2E Suite, `v3.5.2` Version Bump & Tier-2 Doc Sync

## Objective

Verify all Phase 31B fixes end-to-end across mobile (`320px`, `375px`, `412px` Pixel 10) and desktop (`1280px`) viewports, bump Pawlum's semantic version to `3.5.2`, pass the full verification gates, and complete Tier-2 documentation sync.

---

## Target Files & Line Pointers

- **New:** `tests/e2e/phase-31b-mobile-ux-covers-and-rating-reminders.spec.ts`
  - **Scenario 1 (Card `z-index` Isolation — `375px` & `412px`):** Seed/mock Explore saga cards and verify cover showcase has `isolate` and `<app-reading-familiar>` sits visually/stacking-wise above saga card badges (`"Porque te gusta…"` / `"N libros"`) with zero overlap inversion.
  - **Scenario 2 (`BookEditModal` Linked eBook Symmetry — `320px`, `375px`, `412px`):** Seed a book with an attached `.epub` summary, open Edit modal, assert zero horizontal overflow (`scrollWidth <= clientWidth`), symmetric `Replace` / `Remove` button widths/heights (`>= 44px`).
  - **Scenario 3 (Touch-Safe Modal Autofocus — mobile touch emulation):** Open `BookCreateModal`, `BookEditModal`, and `ReadingLogEditor` under `hasTouch: true` / mobile viewport and verify `document.activeElement` is NOT a text `<input>` (preventing automatic virtual keyboard pop-up).
  - **Scenario 4 (CORS-Resilient Cover Fallback):** Mock an Explore book with an `https://` cover whose `fetch()` fails with CORS error and no `totalPages`; quick-add it, verify it lands in `/books` with `totalPages: 1` and a visible cover URL instead of an empty cover; also verify Visual Cover Assistant applies the cover fallback cleanly.
  - **Scenario 5 (Local Folder Sync Mobile Copy & Web Share):** Under mobile emulation without `showDirectoryPicker`, open `/settings?tab=data`, assert mobile-specific explanation copy renders cleanly with zero horizontal overflow, and verify the Download / Share `.ZIP` fallback buttons meet `>= 44px` symmetry.
  - **Scenario 6 (Completion Rating Prompt & Reminder Governance):** Mark an unrated book as `completed`, verify `<app-book-rating-prompt-modal>` opens, test both **"Save rating"** (persists rating on the book) and **"Remind me later"** (schedules reminder, fires due toast when timestamp is due), and verify the `/settings?tab=catalog` interval selector (`off` / `1d` / `3d` / `7d`) and Settings Search discovery.
- `package.json` & `package-lock.json`:
  - Run `npm version patch --no-git-tag-version` (`3.5.1` → `3.5.2`).
- **Tier-2 Documentation Sync:**
  - `docs/tasks/phase-31b-mobile-ux-covers-and-rating-reminders/index.md` → mark `Status: Completed (v3.5.2)` and check all task boxes `[x]`.
  - `docs/TASKS.md` → move Phase 31B from `Active Phase` to `Completed Phases (Archive & Changelog)`.
  - `CONTEXT.md` → add `device-input.utils.ts`, `rating-reminder.service.ts`, `book-rating-prompt-modal`, and updated E2E spec count.
  - `docs/DESIGN_SYSTEM.md` → document card `isolate` stacking guardrail and touch-safe modal autofocus rule.
  - `README.md` & `README.es.md` → update version / highlights if needed.
  - `AGENTS.md` Section 6 → add concise 1-line anti-regression guardrail for card `isolate` stacking contexts and touch-safe modal autofocus.

---

## Verification

- `npm run verify:quiet`
- `npm run test:e2e -- tests/e2e/phase-31b-mobile-ux-covers-and-rating-reminders.spec.ts`
- `npm run test:e2e` (full regression suite)
