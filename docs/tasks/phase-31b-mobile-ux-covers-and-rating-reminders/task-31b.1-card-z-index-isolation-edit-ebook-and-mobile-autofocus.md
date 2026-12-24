# Task 31B.1 — Card `z-index` Isolation, `BookEditModal` eBook Symmetry & Touch-Safe Modal Autofocus

## Objective

Fix three immediate mobile ergonomics bugs in one cohesive UI pass:

1. Isolate card stacking contexts so `ExploreSagaCard` badges (`"Porque te gusta…"` and `"N libros"`) stay strictly below `<app-reading-familiar>` (`z-30`) and `<app-top-header>` (`z-30`).
2. Align `BookEditModal`'s linked eBook card layout with `BookDetailModal` so buttons are full-width and symmetrical down to `320px`.
3. Prevent automatic text-input `.focus()` on touch/mobile devices in `BookCreateModal`, `BookEditModal`, and `ReadingLogEditor` so the virtual keyboard does not pop up unsolicited.

---

## Target Files & Line Pointers

- `src/app/features/explore/components/explore-saga-card/explore-saga-card.html` (`L8-L62`):
  - Add `isolate` to the cover showcase wrapper (`relative isolate mb-3 flex aspect-[4/3] ...`) so internal `z-10/z-20/z-30` cover layers and `z-40` badges are scoped strictly inside the card and never paint above `<app-reading-familiar>` or `<app-top-header>`.
- `src/app/features/series/components/saga-bento-card/saga-bento-card.html` (`L15-L35`), `src/app/features/books/components/cards/book-grid-card/book-grid-card.html` (`L55-L80`), and `src/app/features/explore/components/explore-book-card/explore-book-card.html`:
  - Ensure any `relative` cover container with positioned `z-*` children includes `isolate`.
- `src/app/features/books/components/modals/book-edit-modal/book-edit-modal.html` (`L85-L125`):
  - Refactor the `@if (currentBook.ebook; as ebook)` card from `flex flex-wrap items-center justify-between` to the symmetrical stacked layout used in `BookDetailModal` (`book-detail-modal.html` `L370-L408`):
    - Outer container: `flex flex-col gap-3 rounded-xl border border-subtle bg-surface p-3 sm:flex-row sm:items-center sm:justify-between`
    - Info row: `flex min-w-0 flex-1 items-center gap-2.5` with `truncate` filename + `tabular-nums` size.
    - Actions row: `grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0` with `inline-flex min-h-[44px] w-full items-center justify-center rounded-full ... sm:w-auto`.
- **New:** `src/app/core/utils/device-input.utils.ts` + `device-input.utils.spec.ts`:
  - Export `shouldAutofocusTextInput(win?: Window | null): boolean`:
    - Returns `false` when `win.matchMedia('(pointer: coarse)').matches` or `win.matchMedia('(hover: none)').matches` (touch-first / mobile devices).
    - Returns `true` on desktop/fine-pointer devices (or when `matchMedia` is unavailable in unit tests, preserving existing desktop specs unless explicitly stubbed).
- `src/app/features/books/components/modals/book-create-modal/book-create-modal.ts` (`L176-L178`):
  - Guard `this.formFields()?.focusTitle()` with `if (shouldAutofocusTextInput())`.
- `src/app/features/books/components/modals/book-edit-modal/book-edit-modal.ts` (`L151-L153`):
  - Guard `this.formFields()?.focusTitle()` with `if (shouldAutofocusTextInput())`.
- `src/app/features/books/components/modals/reading-log-editor/reading-log-editor.ts` (`L91-L93`):
  - Guard `this.pagesReadInput()?.nativeElement.focus({ preventScroll: true })` with `if (shouldAutofocusTextInput())`.

---

## Requirements & Guardrails

- Keep all interactive touch targets `>= 44x44px` (`min-h-[44px]`) with zero horizontal overflow at `320px–412px`.
- Preserve `Escape` dismissal, keyboard focusability, and existing desktop autofocus behavior.
- Respect `AGENTS.md` architecture boundaries (`device-input.utils.ts` lives in `@core/utils/` with zero domain/feature imports).
- Add/update unit specs:
  - `device-input.utils.spec.ts` (fine vs coarse pointer, hover none, missing `matchMedia`).
  - `explore-saga-card.spec.ts` (assert `isolate` class on cover showcase container).
  - `book-edit-modal.spec.ts` (assert symmetric eBook actions container & no title autofocus on coarse pointer).
  - `book-create-modal.spec.ts` & `reading-log-editor.spec.ts` (assert autofocus skipped on coarse pointer and preserved on fine pointer).

---

## Verification

- `npm run test:file -- src/app/core/utils/device-input.utils.spec.ts`
- `npm run test:file -- src/app/features/explore/components/explore-saga-card/explore-saga-card.spec.ts`
- `npm run test:file -- src/app/features/books/components/modals/book-edit-modal/book-edit-modal.spec.ts`
- `npm run test:file -- src/app/features/books/components/modals/book-create-modal/book-create-modal.spec.ts`
- `npm run test:file -- src/app/features/books/components/modals/reading-log-editor/reading-log-editor.spec.ts`
- `npm run verify:fast:quiet`
