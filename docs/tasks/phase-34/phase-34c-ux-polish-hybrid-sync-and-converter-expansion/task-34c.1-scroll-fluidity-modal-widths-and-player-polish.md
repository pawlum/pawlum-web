# Task 34C.1: `/books` Scroll Fluidity, Wider Desktop Modals, Audiobook Player Polish & Test Fix

> **Phase:** 34C (`v3.6.0` — no version bump)
> **Recommended Model:** Gemini Helium (Medium)

---

## Goal

Fix scroll jank on `/books`, give desktop `BookDetailModal` / `BookCreateModal` / `BookEditModal` more 2-column breathing room, add hover-safe button spacing to `<app-audiobook-mini-player>`, upgrade `/listen/:id` to the real Feline SVG yarn-ball progress indicator, and fix the pre-existing `quote-card-preview-modal.spec.ts` jsdom Blob test failure.

---

## Target Files & Line Pointers

- `src/styles.css` (lines 354–418: `.catalog-card-contain`, `.book-tint-card`, `.card-lift`)
- `src/app/features/books/components/cards/book-grid-card/book-grid-card.html` (lines 1–250)
- `src/app/features/books/components/cards/book-detailed-card/book-detailed-card.html` (lines 1–241)
- `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.html` (lines 1–100)
- `src/app/features/books/components/modals/book-create-modal/book-create-modal.html` (lines 1–30)
- `src/app/features/books/components/modals/book-edit-modal/book-edit-modal.html` (lines 1–30)
- `src/app/features/books/components/form/book-form-fields/book-form-fields.html` (lines 50–80)
- `src/app/features/audiobook/components/audiobook-mini-player/audiobook-mini-player.html` (lines 70–108)
- `src/app/features/audiobook/pages/listen-page/listen-page.html` (lines 240–295)
- `src/app/features/audiobook/pages/listen-page/listen-page.ts` (lines 110–145)
- `src/app/features/books/components/modals/quote-card-preview-modal/quote-card-preview-modal.spec.ts`

---

## Requirements

### 1. `/books` Scroll Fluidity Optimization

- In `src/styles.css`, update `.catalog-card-contain`:
  - Remove `content-visibility: auto;` and `contain-intrinsic-size: auto 340px;` (since `/books` already uses progressive `IntersectionObserver` windowing of 36 items via `INITIAL_VISIBLE_BOOKS`, per-card `content-visibility: auto` in a multi-column responsive grid causes intrinsic-height mismatch scrollbar jumps and layout wake-up stalls).
  - Replace with lightweight `contain: layout style;` (keeping negative margin/padding shadow clearance only if needed, or simplifying to avoid extra paint layers).
- In `book-grid-card.html` and `book-detailed-card.html`:
  - Remove the unused outer `@container` class on `<article>` (keep `@container` only on the quick-actions container where `@[140px]`/`@[165px]`/`@[205px]` are actually queried, reducing nested container-query recalculations per card).
  - Keep card hover transitions lightweight (GPU `transform` + `border-color` only, avoiding heavy animated `box-shadow` repaints when scrolling past cards).

### 2. Wider Desktop Book Modals

- `book-detail-modal.html`:
  - Increase modal panel max width from `max-w-5xl` to `max-w-6xl`.
  - Widen the left editorial rail from `lg:grid-cols-[310px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]` to `lg:grid-cols-[350px_minmax(0,1fr)] xl:grid-cols-[390px_minmax(0,1fr)]`.
- `book-create-modal.html` & `book-edit-modal.html`:
  - Increase modal panel max width from `max-w-4xl` to `max-w-5xl`.
- `book-form-fields.html`:
  - Widen the left cover column in `form-identity-band` from `lg:grid-cols-[240px_minmax(0,1fr)]` to `lg:grid-cols-[280px_minmax(0,1fr)]`.
- Verify zero horizontal overflow at `320px`, `375px`, `768px`, and `1280px`.

### 3. Audiobook Mini-Player Transport Button Spacing

- In `audiobook-mini-player.html`, add `gap-1.5 sm:gap-2` to the 3-button transport group (`skip-back`, `play-pause`, `close`) so hover backgrounds have clear visual separation while preserving `h-11 w-11` (`44×44px`) touch targets and zero overflow at `320px`.

### 4. Full Audiobook Player (`/listen/:id`) Feline Yarn-Ball Progress Bar

- Upgrade `listen-page.html` + `listen-page.ts` so that when `isFelineTheme()` is true, the scrubber renders the detailed Feline wound yarn-ball SVG (`viewBox="0 0 24 24"`, circle + 4 woven yarn highlight paths, `data-testid="listen-yarn-ball"`, rotating via `yarnTransform()` = `rotate(${Math.round(progressPercent * 3.6)}deg)`) matching `YarnProgressBarComponent`.
- Ensure the yarn-ball indicator stays vertically centered on the `.feline-yarn-thread` track (`clamp(0.625rem, progress%, calc(100% - 0.625rem))`), never clips at 0% or 100%, and disables rotation/transitions under `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)`.

### 5. Pre-Existing Unit Test Fix

- Diagnose and fix the Vitest v5 / jsdom Blob failure in `quote-card-preview-modal.spec.ts` so `npm run verify:quiet` passes 100% cleanly without skipping any spec.

---

## Verification

- Run `npm run test:file -- src/app/features/audiobook/pages/listen-page/listen-page.spec.ts`
- Run `npm run test:file -- src/app/features/books/components/modals/quote-card-preview-modal/quote-card-preview-modal.spec.ts`
- Run `npm run verify:quiet` and confirm initial bundle remains `<= 985 kB`.
- Update Task 34C.1 checkbox in `docs/tasks/phase-34/phase-34c-ux-polish-hybrid-sync-and-converter-expansion/index.md` and commit semantically.
