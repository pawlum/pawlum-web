# Task 29B.5: Explore Book Preview Modal & 1-Click Quick Library Addition

## Goal

Create a lazy `@defer` `ExploreBookPreviewModalComponent` that displays rich read-only metadata for any discovered book (cover, title, author, synopsis, pages, publisher, publication year, ISBN, genres) and lets users add it directly to their Pawlum library in 1 click as `Pending`, `Reading`, `Completed`, or `Discarded` — or jump directly to the existing book if already in their library.

## Target Files & Line Pointers

- `src/app/features/explore/components/explore-book-preview-modal/explore-book-preview-modal.ts` (new, `OnPush`, `UiStateService` scroll lock, `host` Escape)
- `src/app/features/explore/components/explore-book-preview-modal/explore-book-preview-modal.html`
- `src/app/features/explore/components/explore-book-preview-modal/explore-book-preview-modal.spec.ts`
- `src/app/domain/books/services/books.service.ts` (use existing `addBook()` / duplicate check)

## Requirements

1. **Rich Editorial Preview:**
   - Displays cover (with editorial fallback placeholder if missing), title, clickable author link (triggers Author view in `/explore`), publication year, page count, publisher, ISBN, genre pills, and collapsible/scrollable synopsis.
   - On-demand enrichment via `BookMetadataService.enrichCandidateOnApply()` if synopsis/pages are missing from the initial discovery item (gated by `!offlineMode()`).
2. **1-Click Quick Add to Library:**
   - Primary CTA: **Add to Pending** (`Añadir a Pendientes`) + quick status selector pills (`Pending`, `Reading`, `Completed`, `Discarded`) so the user can add with their chosen status in one action.
   - Automatically compresses/optimizes cover via `ImageOptimizerService` (respecting `offlineMode()`) and persists via `BooksService.addBook()` with Undo toast support.
   - Also provides an **"Edit details before adding"** secondary option if the user wants to customize shelves, saga, or rating in `BookCreateModalComponent`.
3. **Already-In-Library State:**
   - If the book already exists in `BooksService.books()`, replace the Add CTA with a clear badge showing its current status and a **"Open in my library"** button navigating to `/books?bookId=<existingId>`.
   - If the existing book is `discarded`, offer **"Reconsider & open"** matching Phase 26B UX.

## Acceptance Criteria

- [x] Adding a book from `/explore` persists cleanly to IndexedDB, updates the card's "In library" badge live, and supports Undo.
- [x] Already-owned books never create accidental duplicates and link directly to `/books?bookId=<id>`.
- [x] Modal uses `@defer`, `UiStateService.acquireScrollLock()`, Escape key close, and `100dvh` safe scrolling on `320px–1280px`.
- [x] Unit tests cover quick-add for each status, duplicate detection, and offline behavior.
