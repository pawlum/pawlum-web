# Task 35F.1 — Decompose `BookDetailModal` (`816` TS / `1,148` HTML)

## Objective

Split `BookDetailModalComponent` (`816` lines TS, `1,148` lines HTML — the largest `.ts` component and second largest `.html` template in Pawlum) into cohesive standalone `OnPush` section subcomponents and pure helper utilities (`<= 400` lines TS, `<= 450` lines HTML), preserving every feature: desktop side-drawer (`max-w-6xl`), cover rail, hybrid audiobook↔reading sync banners, eBook/audiobook/converter actions, lending controls, reread history, synopsis/notes, annotations `@defer`, and reading session logs.

---

## Target Files & Exact Decomposition Plan

- **Refactored Host Shell:**
  - `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.ts` (`816` → `<= 360` lines)
  - `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.html` (`1,148` → `<= 320` lines)
- **New Pure Utils:**
  - `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.utils.ts` (`<= 240` lines — reading progress/ETA calculation, hybrid sync delta computation, metadata pill builders, session sorting & formatting)
- **New Focused Subcomponents (all standalone `OnPush`, under `src/app/features/books/components/modals/book-detail-modal/sections/`):**
  1. `book-detail-cover-rail/` (`book-detail-cover-rail.{ts,html}` — left desktop rail / mobile horizontal hero: cover image + fallback, status/rating pills, primary CTAs [Read eBook, Listen Audiobook, Log Reading, Edit, Share, Lend/Return, Delete], direct Saga shortcut link, and discard/reconsider action)
  2. `book-detail-media-cards/` (`book-detail-media-cards.{ts,html}` — attached eBook card [Read, Convert format, Replace, Detach], attached Audiobook card [Listen, Replace, Detach], and bidirectional hybrid sync choice/rollback banner)
  3. `book-detail-metadata-block/` (`book-detail-metadata-block.{ts,html}` — collapsible synopsis, personal notes, publishing/ownership/purchase-price grid using memoized `formatLocalizedCurrency`, genres, custom shelves, and loan details)
  4. `book-detail-sessions-section/` (`book-detail-sessions-section.{ts,html}` — progress bar, reading pace/ETA, recent sessions list with edit/delete + hybrid audio duration/tramo display, and expand-all toggle)

---

## Implementation Notes

- Keep `@defer (on viewport)` on `<app-book-annotations-section>` and `@defer` on secondary child modals (`ebook-attach`, `audiobook-attach`, `ebook-converter`, `entity-share`, `reading-log-editor`).
- Preserve all `data-testid` selectors, mobile `grid-cols-2` `min-h-[44px]` button symmetry, and clickable author/saga navigation.
- Zero `CommonModule`, zero `any`.

---

## Verification

- Verify `book-detail-modal.ts` and all new `.ts` files `<= 400` lines; all `.html` files `<= 450` lines.
- Run `npm run test:file -- src/app/features/books/components/modals/book-detail-modal/book-detail-modal.spec.ts` + `npm run verify:quiet`.
- Run Playwright specs `phase-34c-ux-polish-hybrid-sync-and-converter.spec.ts` and `phase-35c-unified-modal-sheets-and-side-drawers.spec.ts`.
