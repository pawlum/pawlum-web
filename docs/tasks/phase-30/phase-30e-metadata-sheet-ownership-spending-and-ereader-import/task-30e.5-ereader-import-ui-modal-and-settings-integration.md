# Task 30E.5: Local eReader Import Modal (`@defer`) & `/settings?tab=data` Integration

## Objective

Create the `@defer`-loaded `<app-ereader-import-modal>` workflow and integrate it into `/settings?tab=data` so users can import reading progress, highlights, and notes from local KOReader and Kobo files with a clear dry-run preview, per-book matching controls, and batched ACID persistence.

---

## Target Files & Line Pointers

- `src/app/features/settings/components/ereader-import-modal/` (new: `ereader-import-modal.ts`, `ereader-import-modal.html`, `ereader-import-modal.spec.ts`) — Multi-step `@defer` modal (`upload` → `preview` → `done`).
- `src/app/features/settings/services/ereader-import.service.ts` (new) — Coordinates file detection, parser dispatch (`koreader-parser`, `kobo-highlights-parser`, `kobo-sqlite-parser`), matching against `BooksService` + `ReadingAnnotationsService`, and batched ACID commit (`BooksService.addMany()`, `BooksService.updateMany()`, `ReadingAnnotationsService.addMany()`).
- `src/app/features/settings/components/external-migration-panel/external-migration-panel.{ts,html}` (`L59-L91`) — Add dedicated local eReader import card/button (`KOReader / Kobo`) emitting `requestEreaderImport`.
- `src/app/features/settings/components/data-portability-section/data-portability-section.{ts,html}` (`L94-L143`) — Manage `isEreaderImportOpen = signal(false)` and render `@defer (when isEreaderImportOpen()) { <app-ereader-import-modal ... /> }`.
- `src/app/features/settings/models/settings-navigation-search-entries-data.ts` — Register bilingual search keywords (`KOReader`, `Kobo`, `eReader`, `subrayados`, `highlights`, `KoboReader.sqlite`).
- `src/app/core/i18n/domains/settings/` (`es` & `en`) — Add bilingual copy for the eReader import trigger, privacy notice, dry-run preview table, action selectors, progress guard toggle, and completion summary.

---

## Implementation Requirements

1. **3-Step Local Import UX (`EreaderImportModalComponent`):**
   - **Step 1 — File Selection:**
     - Explicit Local-First privacy callout (*"100% local in your browser — your files never leave your device"*, works in `offlineMode`).
     - Accessible drag-and-drop zone + multi-file `<input type="file" id="ereader-import-file-input" name="ereaderImportFiles" accept=".lua,.json,.sqlite,.txt,.md" multiple>` with clear supported format pills (`KOReader .lua / .json`, `KoboReader.sqlite`, `Kobo .txt / .md`).
     - Non-blocking parsing state indicator while `KoboReader.sqlite` runs in the Web Worker.
   - **Step 2 — Dry-Run Preview & Book Matching:**
     - Summary pills: detected books, new annotations, skipped duplicate annotations.
     - Per-book rows showing title, author, detected progress (`%`), annotation count (`new` + `duplicates`), and an accessible `<app-ui-select>` action control:
       - `Link to "<Existing Book>"` (default when matched, also allows picking any library book)
       - `Create new book` (default when unmatched)
       - `Skip`
     - Global toggle: **"Only update progress when higher than current"** (checked by default so stale eReader files never overwrite newer progress).
   - **Step 3 — Batched Commit & Result:**
     - Executes batched mutations (`addMany` / `updateMany` / annotation batch insert) so signals emit once.
     - Displays clear final counts (books created, books updated, annotations imported, duplicates skipped) with a primary **Done** button.
2. **A11y, Mobile Symmetry & Motion:**
   - Full modal contract: `role="dialog"`, `aria-modal="true"`, `Escape` close, backdrop click close, ref-counted `UiStateService.acquireScrollLock()`/`releaseScrollLock()`, initial focus management.
   - Zero horizontal overflow down to `320px–412px`, symmetric full-width footer buttons (`min-h-[44px]`), strict `reducedMotion` compliance.
3. **Tests:**
   - `ereader-import.service.spec.ts`: auto-detection dispatch, non-regressive progress guard, batched book & annotation commit, duplicate skipping.
   - `ereader-import-modal.spec.ts`: file selection → dry-run preview rendering, changing book match action (`link` / `create` / `skip`), committing import, and error banner on unsupported/corrupt file.

---

## Acceptance Criteria

- Users can launch the `@defer` eReader import modal from `/settings?tab=data` and find it via Settings Search.
- Dry-run preview accurately displays matched books, progress, and deduplicated annotations before writing anything to IndexedDB.
- Works 100% offline with zero network requests and zero mobile overflow (`320px–1280px`).
- `npm run test:file` on affected specs and `npm run verify:fast:quiet` pass.
