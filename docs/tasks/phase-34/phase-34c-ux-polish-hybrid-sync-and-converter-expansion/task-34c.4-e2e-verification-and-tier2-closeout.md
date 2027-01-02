# Task 34C.4: Multi-Viewport Playwright E2E, Verification & Tier-2 Docs Closeout (`v3.6.0`)

> **Phase:** 34C (`v3.6.0` — no version bump)
> **Recommended Model:** Gemini Helium (Medium) for E2E + Gemini Neon (Medium) for Tier-2 Docs

---

## Goal

Verify every Phase 34C feature end-to-end across desktop and mobile viewports (`1280×800`, `375×812`, `320×568`), ensure zero regressions across the full test suite, and perform the Tier-2 documentation closeout while keeping `package.json` and `package-lock.json` locked at `3.6.0`.

---

## Target Files & Line Pointers

- `tests/e2e/phase-34c-ux-polish-hybrid-sync-and-converter.spec.ts` (new Playwright E2E spec)
- `docs/tasks/phase-34/phase-34c-ux-polish-hybrid-sync-and-converter-expansion/index.md`
- `docs/TASKS.md`
- `docs/ROADMAP.md`
- `CONTEXT.md`
- `docs/DESIGN_SYSTEM.md`
- `README.md`
- `README.es.md`

---

## Requirements

### 1. Multi-Viewport Playwright E2E (`phase-34c-ux-polish-hybrid-sync-and-converter.spec.ts`)

- **Converter Modal & Expanded Formats (`1280×800`, `375×812`, `320×568`):**
  - Open `BookDetailModal` with an attached `.epub` / `.txt` book and launch `<app-ebook-converter-modal>`.
  - Verify `.fb2`, `.mobi`, `.rtf` target format buttons render symmetrically with zero horizontal overflow at `320px` and `375px`.
  - Convert `.txt` → `.fb2` and `.txt` → `.mobi` and verify completion state + download button; convert `.txt` → `.rtf` and verify download-only UI.
- **Audiobook Mini/Full Player Polish & Hybrid Sync (`1280×800`, `375×812`):**
  - Verify mini-player transport buttons have non-zero gap and `>= 44×44px` touch targets.
  - Under Feline theme, verify `/listen/:id` renders the SVG yarn-ball indicator (`[data-testid="listen-yarn-ball"] svg`).
  - Seed a book with diverged audiobook & physical progress; verify `/listen/:id` shows the hybrid sync choice banner, applying sync reveals the rollback button (`listen-revert-sync-btn`), and clicking rollback restores the previous timestamp.
  - Open `BookDetailModal` with diverged audiobook progress, apply bidirectional sync to book pages, and verify `Book.currentPage` updates while `ReadingLog` physical `pagesRead` total is **not** inflated.
  - Verify Activity (`RecentActivityFeed` / `DayActivityModal`) renders audiobook listening duration + decimal `%` tramo and page-reading decimal `%` tramo.
- **Desktop Modal Widths (`1280×800`):**
  - Verify `BookDetailModal` (`max-w-6xl`) and `BookCreateModal` (`max-w-5xl`) render cleanly with wider left columns and zero overflow.

### 2. Full Verification Gate

- Run `npm run verify:quiet` (must pass `check`, `lint`, `format`, all Vitest specs, and production build with initial bundle `<= 985 kB`).
- Run `npx playwright test tests/e2e/phase-34c-ux-polish-hybrid-sync-and-converter.spec.ts tests/e2e/phase-34b-local-format-converter.spec.ts tests/e2e/phase-33b-audiobook-player-and-listen.spec.ts`.

### 3. Tier-2 Documentation Closeout (Gemini Neon Medium)

- Keep `package.json` and `package-lock.json` at **`3.6.0`** (NO version bump).
- Mark Phase 34C `index.md` as `Completed` with all `[x]` checked.
- Move Phase 34C to `Completed Phases` in `docs/TASKS.md`.
- Sync `CONTEXT.md`, `docs/DESIGN_SYSTEM.md`, `README.md`, and `README.es.md` with new converter target formats (`.fb2`, `.rtf`, `.mobi`), hybrid sync, and Activity decimal `%` logging.
- Merge `feat/phase-34c-ux-polish-hybrid-sync-and-converter` into `develop`, push `origin/develop`, and clean up the local branch with `git branch -d`.
