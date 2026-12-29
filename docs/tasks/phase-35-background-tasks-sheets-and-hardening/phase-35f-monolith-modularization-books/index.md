# Phase 35F: Monolith Modularization — Books Feature (`<= 400` Lines + Templates `<= 600`)

- **Status:** Planned (Ready for Execution after Phase 35E)
- **Target Version:** `v3.6.0` (shared pre-release hardening sweep — do **NOT** bump `package.json` / `package-lock.json`)
- **Branch:** `refactor/phase-35f-modularize-books` (from `develop`)
- **Recommended Model:** **Gemini 4 Neon (Medium)** for `35F.1` & `35F.2` (large modal & 3-tab form template decomposition); **Gemini Helium (High)** for `35F.3` & `35F.4` (filters/toolbar/services/utils extraction).
- **Recommended Codex Model:** **GPT-6.2 Sol (High)** for `35F.1`–`35F.4`. Verify modal and form behavior as well as filter and parser contracts.
- **Goal:** Decompose all 16 non-static `.ts` files `> 400` lines and all 3 `.html` templates `> 600` lines in `src/app/features/books/` (`book-detail-modal`, `book-form-fields`, `catalog-advanced-filters-modal`, `book-edit-modal`, `book-create-modal`, `ebook-attach-modal`, `catalog-toolbar`, and 9 services/utils/schemas) into clean, modular files `<= 400` lines while preserving 100% of UX, responsive symmetry, `data-testid`s, and test coverage.

---

## Atomic Task Checklist

- [ ] **[Task 35F.1](task-35f.1-book-detail-modal-decomposition.md)** — Decompose `BookDetailModal` (`816` TS / `1,148` HTML) into focused subcomponents (`<= 400` TS, `<= 450` HTML) + pure helper utils.
- [ ] **[Task 35F.2](task-35f.2-book-form-fields-and-create-edit-modals-split.md)** — Decompose `BookFormFields` (`425` TS / `861` HTML) into 3 tab subcomponents + split `BookCreateModal` (`453`), `BookEditModal` (`556`), and `book-form.utils.ts` (`742`).
- [ ] **[Task 35F.3](task-35f.3-catalog-filters-toolbar-and-ebook-attach-split.md)** — Decompose `CatalogAdvancedFiltersModal` (`522` TS / `681` HTML) + split `EbookAttachModal` (`409`), `CatalogToolbar` (`408`), and `catalog-filter.utils.ts` (`509`).
- [ ] **[Task 35F.4](task-35f.4-books-metadata-scanner-and-parsers-split.md)** — Split Books Metadata, Scanner & Parser Modules (`book-metadata.service.ts`, `camera-stream.service.ts`, `isbn-scanner.ts`, `quote-card-export.utils.ts`, `audio-mp4-parser.utils.ts`, `open-library.schema.ts`, `ebook-metadata-merge.utils.ts` — `7` `.ts` files → `<= 400` lines each).

---

## Non-Negotiable Invariants

- Preserve every existing `data-testid`, ARIA attribute, form `id`/`name`, `shouldAutofocusTextInput()` guard, `--book-tint` + `data-book-tint-active` pairing, and Phase 35C side-drawer/bottom-sheet presentation.
- Preserve `BookCreateModal` & `BookEditModal` shared form contract and wrapper selectors (`<app-book-create-modal>`, `<app-book-edit-modal>`, `<app-book-detail-modal>`).
- Keep every refactored `.ts` file `<= 400` lines and every split `.html` file `<= 550` lines.
