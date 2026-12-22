# Task 29A.4: Full-Width Symmetric Share Modal Action Bars & Playwright E2E

## Goal

Standardize action button bars across all 3 sharing modals (`EntityShareModalComponent`, `ReadingCardPreviewModalComponent`, `QuoteCardPreviewModalComponent`) so buttons span the full modal width symmetrically with consistent heights, spacing, and semantic colors, plus add multi-viewport Playwright E2E regression tests covering all of Phase 29A.

## Target Files & Line Pointers

- `src/app/shared/components/entity-share-modal/entity-share-modal.html` (`L152-L190`, `L283-L291`, `L318-L340`, `L365-L389`)
- `src/app/features/analytics/components/modals/reading-card-preview-modal/reading-card-preview-modal.html` (`L125-L170`)
- `src/app/features/books/components/modals/quote-card-preview-modal/quote-card-preview-modal.html` (`L170-L202`)
- `tests/e2e/phase-29a-fixes-dock-undo-and-share.spec.ts` (new E2E spec)

## Requirements

1. **Symmetric Full-Width Grid Rules (All 3 Share Modals):**
   - Replace uneven `flex-wrap` action clusters with full-width CSS Grid containers (`grid w-full gap-2.5`):
     - **1 button:** `grid-cols-1` (full width, primary accent).
     - **2 buttons:** `grid-cols-1 sm:grid-cols-2` (or `grid-cols-2` when labels are concise) — equal 50% / 50% columns.
     - **3 buttons:** On desktop `sm:grid-cols-3` (33.3% each); on mobile (`< 640px`), primary CTA spans full width (`col-span-2`) on row 1 and the 2 secondary buttons split `grid-cols-2` (50% / 50%) evenly on row 2.
     - **4 buttons (if applicable):** `grid-cols-2` (2 equal rows × 2 equal columns).
   - Preserve distinct visual hierarchy: primary CTA uses `bg-accent text-white hover:bg-accent-hover`, secondary actions use `border border-strong bg-surface-elevated text-ink hover:bg-surface-subtle` (or tonal accent where appropriate).
   - Every button enforces `w-full min-h-11 justify-center` with `whitespace-nowrap` or clean icon+text centering and `motion-reduce:transition-none`.
2. **Playwright E2E Regression Suite (`phase-29a-fixes-dock-undo-and-share.spec.ts`):**
   - Test `/settings?tab=data` Local eBook Files Manager row readability, link navigation to `/books?bookId=<id>`, and zero overflow at `320px`, `375px`, and `1280px`.
   - Test mobile Undo/Redo flanking buttons beside the dock at `375px` (both `bottom` and `top` dock positions) and zero horizontal overflow at `320px`.
   - Test `EntityShareModal` Snapshot tab (Download + Copy JSON, no error) and Local eBook tab (no error), plus symmetric button widths across `EntityShareModal`, `ReadingCardPreviewModal`, and `QuoteCardPreviewModal`.

## Acceptance Criteria

- [ ] All 3 share modals display balanced, full-width symmetric button bars on `320px`, `375px`, and `1280px` with zero overflow or misaligned wrapping.
- [ ] `npm run verify:quiet` passes cleanly.
- [ ] `npm run test:e2e` passes including `phase-29a-fixes-dock-undo-and-share.spec.ts`.
