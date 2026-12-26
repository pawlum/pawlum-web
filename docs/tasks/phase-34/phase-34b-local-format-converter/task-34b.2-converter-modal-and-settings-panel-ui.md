# Task 34B.2: `@defer` Converter Modal in `BookDetailModal` & Standalone Converter Panel in `/settings?tab=data`

## Objective

Expose Pawlum's local format converter in two ergonomic, WCAG 2.1 AA-compliant places:

1. Inside **`BookDetailModal`** (alongside the linked eBook card): convert the book's attached eBook to another format and either **Download** the converted file or **Replace the linked eBook** in-place (preserving `Book.totalPages` and offering a clear confirmation).
2. Inside **`/settings?tab=data`**: a standalone **Local Format Converter** card where users can drag-and-drop any supported DRM-free file, pick a target format, monitor live progress with cancel support, and download the result — registered in `SETTINGS_SEARCH_ENTRIES_DATA` (`es`/`en`).

---

## Target Files & Line Pointers

- `src/app/core/icons/lucide-icons.ts` — verify/register any needed icon (`LucideArrowRightLeft` or `LucideRefreshCw`, `LucideFileDown`, `LucideFileText`) without importing `@lucide/angular` classes directly in components.
- `src/app/features/settings/components/ebook-converter-modal/ebook-converter-modal.{ts,html}` _(NEW, `< 320` lines TS)_:
  - Standalone `OnPush`, loaded via `@defer` from `BookDetailModalComponent`.
  - Shows source file info (format badge, filename, size), `<app-ui-select>` or symmetric pill selector for valid target formats from `CONVERSION_MATRIX`, optional PDF page size (`A4`/`Letter`) when target is `.PDF`, live progress bar (`aria-valuenow`, `reducedMotion`-safe), Cancel button during conversion, and two symmetric post-conversion or action buttons (`min-h-[44px]`):
    - **Download converted file**
    - **Replace linked eBook** (re-extracts metadata/estimated pages, stores new blob in `EbookStorageService`, preserves `Book.totalPages` and `Book.currentPage`, clears incompatible `lastCfi`, and shows success feedback).
  - If the linked eBook is `.PDF`, displays a calm, clear info notice explaining that fixed-layout `PDF → EPUB` conversion is intentionally excluded in the web app because `.PDF` can be read natively in `/reader/:id`.
  - Uses `UiStateService` scroll-lock, `host` Escape handling, `shouldAutofocusTextInput()`, and full `id`/`name` form a11y.
- `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.{ts,html}` — add a `"Convertir formato"` / `"Convert format"` button in the linked eBook actions bar (symmetric `>= 44×44px` grid down to `320px`, hidden when no eBook is linked) that opens `@defer` `<app-ebook-converter-modal>`.
- `src/app/features/settings/components/ebook-converter-panel/ebook-converter-panel.{ts,html}` _(NEW, `< 300` lines TS)_:
  - Standalone `OnPush`, rendered inside `/settings?tab=data` (`settings-page.html`) via `@defer (on viewport)`.
  - Drag-and-drop / file picker zone accepting supported convertible formats, auto-detects source format, shows target format pills, optional PDF page size, live progress bar + Cancel button, Download result button, and a clear collapsible/inline note explaining DRM-free only & why `PDF → EPUB` is excluded.
  - Zero horizontal overflow at `320px–412px`, `>= 44×44px` touch targets, `id`/`name` on all inputs.
- `src/app/features/settings/pages/settings-page/settings-page.{ts,html}` — mount `@defer (on viewport) { <app-ebook-converter-panel /> }` in the Data tab (`#settings-ebook-converter`).
- `src/app/features/settings/models/settings-navigation-data.model.ts` (or `settings-search-entries-data`) — register bilingual search entry (`convertir`, `conversor`, `epub`, `pdf`, `formato`, `convert`, `converter`, `format`) pointing to `/settings?tab=data&section=converter`.
- `src/app/core/i18n/domains/ebook.i18n.ts` & `ebook.en.i18n.ts` (or dedicated lazy `converter` keys) — complete `es` + lazy `en` parity.

---

## Acceptance Criteria

1. In `BookDetailModal`, clicking **Convert format** on a linked `.epub`/`.txt`/`.md`/`.html`/`.fb2`/`.cbz` opens `<app-ebook-converter-modal>` lazily; both **Download** and **Replace linked eBook** work cleanly without overwriting `Book.totalPages`.
2. Opening the converter on a linked `.pdf` shows the clear non-error notice explaining that `PDF → EPUB` is excluded and `.PDF` is supported natively in the reader.
3. In `/settings?tab=data`, searching `"conversor"` or `"converter"` highlights/scrolls to `#settings-ebook-converter`; dropping a `.md`/`.txt`/`.epub`/`.cbz` file converts locally and triggers download with progress + cancel support.
4. All buttons, cards, and modals maintain full symmetry, `>= 44×44px` touch targets, zero overflow at `320px–412px`, and strict `reducedMotion` compliance.
5. Component unit tests cover `<app-ebook-converter-modal>` and `<app-ebook-converter-panel>`.
6. `npm run verify:quiet` passes with initial bundle `<= 985 kB`.
