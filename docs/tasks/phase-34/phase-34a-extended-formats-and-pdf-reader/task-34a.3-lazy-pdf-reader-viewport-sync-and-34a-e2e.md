# Task 34A.3: Lazy Native `.PDF` Viewer (`pdfjs-dist`) in `/reader/:id` & Phase 34A E2E

## Objective

Build a lazy-loaded, distraction-free native `.PDF` reader viewport (`<app-pdf-reader-viewport>`) powered by `pdfjs-dist` inside `/reader/:id` with zoom controls, outline/TOC drawer, in-PDF text search, selectable text layer, page-number progress & session sync, reading-theme visual filters (sepia/dark/night/AMOLED), keyboard/tap-zone parity, and comprehensive multi-viewport Playwright E2E coverage.

---

## Target Files & Line Pointers

- `src/app/features/reader/models/reader.model.ts` — add `PdfZoomMode = 'fit-width' | 'fit-page' | 'custom'` and `PdfViewportHandle` / unified viewport contract shared with `ReaderPageComponent`.
- `src/app/features/reader/utils/pdf-reader-helpers.utils.ts` _(NEW, `< 280` lines)_ — pure helpers for:
  - Configuring `pdfjs-dist` local worker (`./assets/pdfjs/pdf.worker.min.mjs`).
  - Flattening PDF outline trees into `ReaderTocItem[]` (using `pdf-page:<pageNumber>` as `href`).
  - Page-based CFI encoding/decoding (`pdf-page:<1-based-page>`) and `progressFraction` calculation (`(page - 1) / Math.max(1, totalPages - 1)` or `page / totalPages` consistent with `reader-progress.utils.ts`).
  - In-PDF case-insensitive text search across pages with `AbortSignal` cancellation and snippet generation (`ReaderSearchMatch[]`).
  - Reading-theme CSS filter mapping (`light` → none, `sepia` → warm sepia filter, `dark` / `night` / `amoled` → high-contrast invert + hue-rotate with image preservation guidance).
- `src/app/features/reader/components/pdf-reader-viewport/pdf-reader-viewport.{ts,html,css}` _(NEW, `< 380` lines TS)_:
  - Standalone `OnPush`, lazy-loaded via `@defer` inside `reader-page.html` **only when `activeFormat() === 'pdf'`**.
  - Renders current page onto a crisp DPR-scaled `<canvas>` + aligned transparent selectable text layer (`TextLayer` from `pdfjs-dist`) so users can select text for Quotes/Notes/Bookmarks via `<app-reader-selection-popover>`.
  - Supports **Single-Page** navigation (`prev()`/`next()`/`goToPage()`), **Zoom** (`fit-width`, `fit-page`, `50%–250%` step buttons with `>= 44×44px` touch targets), pinch/scroll-safe container, and **30%/40%/30% tap zones** matching `foliate-js` ergonomics.
  - Cleans up `PDFDocumentProxy.destroy()`, `RenderTask.cancel()`, `ResizeObserver`, and abort signals in `DestroyRef.onDestroy()`.
  - Honors `html[data-reduced-motion='reduce']`.
- `src/app/features/reader/pages/reader-page/reader-page.{ts,html}` (`L1-L399`) — switch viewport cleanly between `<app-ebook-reader-viewport>` (for `epub`/`mobi`/`azw3`/`kf8`/`azw`/`fb2`/`cbz`/`txt`/`md`/`html`) and `@defer` `<app-pdf-reader-viewport>` (for `pdf`), wiring:
  - TOC drawer (`goToHref('pdf-page:N')`)
  - Search drawer (`searchPdf(query)` + jump to match page)
  - Bookmarks / annotations (`pdf-page:N` CFI deep-linking via `/reader/:id?cfi=pdf-page:N`)
  - Progress persistence + `ReaderSessionTrackerService` + `ReaderCalibrationSyncService` (preserving physical `Book.totalPages` when `ebookPreservePhysicalPages` is enabled)
  - Appearance panel (theme filter applies to PDF; font-family/line-height controls hide cleanly in PDF mode, showing PDF zoom controls instead)
  - Keyboard shortcuts (`ArrowLeft`/`ArrowRight`/`PageUp`/`PageDown`/`+`/`-`/`0`/`Escape`).
- `src/app/features/reader/components/reader-appearance-panel/reader-appearance-panel.{ts,html}` — accept `isPdfMode = input<boolean>(false)` and show PDF zoom presets (`Fit Width`, `Fit Page`, `- / % / +`) while hiding reflowable typography sliders when reading a `.PDF`.
- `src/app/core/i18n/domains/reader.i18n.ts` & `src/app/core/i18n/domains/reader.en.i18n.ts` — add PDF zoom & page-jump labels.
- `tests/e2e/fixtures/` — add minimal valid deterministic fixtures (`sample-book.pdf`, `sample-book.md`, `sample-book.txt`).
- `tests/e2e/phase-34a-extended-formats-and-pdf-reader.spec.ts` _(NEW)_ — multi-viewport (`1280×800`, `375×812`) E2E covering:
  1. Attaching `.md` and `.txt` eBooks, extracting metadata/TOC, opening in `/reader/:id`, navigating chapters, and verifying XSS sanitization on `.html`.
  2. Attaching a `.pdf` eBook, opening in `/reader/:id`, verifying canvas render, page navigation, zoom toggle, in-PDF search, bookmark creation & reload restore, reading theme filter, and zero console/CSP errors.
  3. Verifying `Book.totalPages` preservation when attaching `.pdf` to a book with physical pages.

---

## Acceptance Criteria

1. Opening a `.PDF` in `/reader/:id` renders crisply via lazy `pdfjs-dist` with local worker (`./assets/pdfjs/pdf.worker.min.mjs`), zero CSP/console errors, and offline PWA compatibility.
2. Zoom (`fit-width`, `fit-page`, `%`), TOC/outline navigation, in-PDF search, bookmarks (`pdf-page:N`), theme filters (sepia/dark/AMOLED), keyboard shortcuts, tap zones, and session/progress sync all work end-to-end.
3. All controls meet WCAG 2.1 AA (`>= 44×44px` touch targets, zero overflow at `320px–375px`, `100dvh` immersion, `reducedMotion` respected).
4. `package.json` remains locked at `3.6.0`.
5. `npm run verify:quiet` and `npx playwright test tests/e2e/phase-34a-extended-formats-and-pdf-reader.spec.ts` pass 100%.
