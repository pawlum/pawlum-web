# Task 35C.3 — Migrate the 22 Small & Medium Modals to Shared Bottom-Sheet

## Objective

Standardize all 22 small & medium modals across Pawlum to open anchored to the bottom of the viewport (both mobile and desktop) using the shared `.sheet-backdrop` + `.sheet-bottom` GPU slide-up classes from `src/styles/sheets.css`, eliminating duplicated animation CSS and inconsistent centered modal behavior.

---

## Target Components (22)

### Explore & Share (6)

1. `src/app/features/explore/components/explore-book-preview-modal/explore-book-preview-modal.html` (`max-w-2xl`)
2. `src/app/features/explore/components/explore-saga-preview-modal/explore-saga-preview-modal.html` (`max-w-2xl`)
3. `src/app/features/explore/components/author-detail-modal/author-detail-modal.html` (`max-w-3xl`)
4. `src/app/shared/components/entity-share-modal/entity-share-modal.html` (`max-w-2xl`)
5. `src/app/features/books/components/modals/quote-card-preview-modal/quote-card-preview-modal.html` (`max-w-2xl`)
6. `src/app/features/analytics/components/modals/reading-card-preview-modal/reading-card-preview-modal.html` (`max-w-2xl`)

### Activity, Streaks, Sessions & Analytics (7)

7. `src/app/shared/components/reading-streak-modal/reading-streak-modal.html` (`max-w-md`)
8. `src/app/shared/components/day-activity-modal/day-activity-modal.html` (`max-w-md`)
9. `src/app/shared/components/reading-sessions-history-modal/reading-sessions-history-modal.html` (`max-w-3xl`)
10. `src/app/shared/components/annual-goal-editor-modal/annual-goal-editor-modal.html` (`max-w-sm`)
11. `src/app/shared/components/reading-speed-test-modal/reading-speed-test-modal.html` (`max-w-2xl`)
12. `src/app/features/analytics/components/modals/analytics-drilldown-modal/analytics-drilldown-modal.html` (`max-w-2xl`)
13. `src/app/features/analytics/components/modals/analytics-presets-modal/analytics-presets-modal.html` (`max-w-lg`)

### Quick Actions & Filters (6)

14. `src/app/features/books/components/modals/book-rating-prompt-modal/book-rating-prompt-modal.html` (`max-w-md`)
15. `src/app/features/books/components/modals/ebook-attach-modal/ebook-attach-modal.html` (`max-w-2xl`)
16. `src/app/features/books/components/modals/audiobook-attach-modal/audiobook-attach-modal.html` (`max-w-2xl`)
17. `src/app/features/books/components/modals/custom-shelves-modal/custom-shelves-modal.html` (`max-w-3xl`)
18. `src/app/features/books/components/modals/catalog-advanced-filters-modal/catalog-advanced-filters-modal.html` (`max-w-[var(--modal-width-lg)]`)
19. `src/app/features/series/components/series-advanced-filters-modal/series-advanced-filters-modal.html` (`max-w-[var(--modal-width-lg)]`)

### Tools & Migration (3)

20. `src/app/features/settings/components/ebook-converter-modal/ebook-converter-modal.{ts,html,css}` (`max-w-lg sm:max-w-xl`) — migrate from `.converter-backdrop`/`.converter-sheet` to `.sheet-backdrop`/`.sheet-bottom` and delete redundant `ebook-converter-modal.css` (removing `styleUrl` from `.ts`).
21. `src/app/features/settings/components/ereader-import-modal/ereader-import-modal.html` (`max-w-3xl`)
22. `src/app/features/settings/components/legacy-notes-migration-modal/legacy-notes-migration-modal.html` (`max-w-2xl`)

---

## Explicitly Excluded (Keep Unchanged)

- `src/app/core/components/confirm-dialog/confirm-dialog.html` (centered destructive confirmation, `z-[70]`)
- `src/app/features/settings/components/danger-zone-section/danger-zone-section.html` (centered factory reset confirmation)
- `src/app/core/components/command-palette/command-palette.html` (top-center Spotlight palette)

---

## Standard Pattern

- **Backdrop:**
  `class="sheet-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs"` (keep `z-[60]` where a modal can open over another modal such as `ebook-attach-modal`, `audiobook-attach-modal`, `ebook-converter-modal`, `quote-card-preview-modal`, `entity-share-modal`).
- **Panel:**
  `class="sheet-bottom relative flex max-h-[90dvh] w-full <max-w-*> flex-col overflow-hidden rounded-t-2xl rounded-b-none border border-b-0 border-subtle bg-surface shadow-2xl pb-[env(safe-area-inset-bottom)]"` (preserving any existing `p-*` or internal header/body/footer scroll layout).
- Preserve all `data-testid`, `role="dialog"`, `aria-modal="true"`, `Escape`, and backdrop-click close behavior.

---

## Verification

- Run `npm run verify:quiet` and confirm all unit/component specs, lint, format, typecheck, and production build pass.
