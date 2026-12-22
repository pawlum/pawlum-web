# Phase 29A: Local eBook Manager Fix, Mobile Dock Flanking Undo/Redo, MIME-Aware Sharing & Share Modal Symmetry

- **Status:** Planned (Next Up — Ready for Implementation)
- **Target Version:** `v3.4.0` (ships alongside or prior to Phase 29B)
- **Scope:** High-priority UX fixes, sharing bug remediation, and visual symmetry polish across `/settings`, the mobile floating dock, and all 3 share modals.

---

## 1. Objectives

1. **Readable Local eBook Storage Rows + Book Deep-Link:** Fix crushed titles in `/settings?tab=data` (`StorageQuotaInspectorComponent`) caused by the long delete button, and make each eBook entry link directly to its bound book via `/books?bookId=<id>`.
2. **Mobile Dock Flanking Undo/Redo:** Relocate mobile Undo/Redo controls from the floating right pill to symmetrical left/right flanking buttons beside the floating mobile dock (`>= 360px`), with an automatic non-overflowing corner fallback on ultra-narrow viewports (`320px–359px`). Desktop Undo/Redo placement remains unchanged.
3. **Fix `.json` Snapshot & Local eBook Sharing Errors:** Replace generic PNG `canShareFiles()` probing with real MIME-aware detection. Hide/omit native file share when the browser blocks `.json` or eBook MIME types, promote **Download** to the primary CTA, add **Copy JSON** for portable snapshots, and eliminate user-gesture expiration errors.
4. **Symmetric Share Modal Action Bars:** Unify button layout across `EntityShareModalComponent`, `ReadingCardPreviewModalComponent`, and `QuoteCardPreviewModalComponent` into full-width symmetric responsive grids preserving semantic button colors.

---

## 2. Atomic Tasks

- [x] **[Task 29A.1: Local eBook Storage Row Layout & Linked Book Deep-Link](task-29a.1-settings-ebook-storage-row-and-book-link.md)**
- [x] **[Task 29A.2: Mobile Dock Flanking Undo/Redo Controls (`>= 360px` + `320px` Fallback)](task-29a.2-mobile-dock-flanking-undo-redo-controls.md)**
- [x] **[Task 29A.3: MIME-Aware Web Share Fix for `.json` Snapshots & Local eBooks](task-29a.3-mime-aware-web-share-fix-for-json-and-ebooks.md)**
- [x] **[Task 29A.4: Full-Width Symmetric Share Modal Action Bars & Playwright E2E](task-29a.4-symmetric-share-modal-action-bars-and-e2e.md)**

---

## 3. Verification Gate

- Unit/component specs via `npm run test:file -- <spec>` during iteration.
- Pre-commit gate: `npm run verify:quiet`.
- Multi-viewport E2E (`320px`, `375px`, `1280px`): `npm run test:e2e`.
