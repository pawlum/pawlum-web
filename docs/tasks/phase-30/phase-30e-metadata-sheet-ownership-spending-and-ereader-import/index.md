# Phase 30E: 3-Tab Book Metadata Sheet, Ownership Spending Analytics & Local eReader Import

- **Status:** Planned (Ready for Implementation — `/grill-me` Completed)
- **Version Lock:** `3.5.0` (keep `package.json` / `package-lock.json` locked at `3.5.0`; all Phase 30A–30E subphases ship together in the `v3.5.0` release)
- **Branch:** `feat/phase-30e-metadata-spending-and-ereader-import` (from `develop`)
- **Target Scope:** 100% Open-Source Local-First Web (`AGPL-3.0`)
- **Goal:** Reorganize book creation and editing into a clean 3-tab metadata sheet (_About / Publishing / Advanced_), add personal book ownership & purchase spending analytics inside `/stats`, and introduce 100% client-side reading progress & highlights import from local KOReader (`.lua`/`.json`) and Kobo (`KoboReader.sqlite` via lazy WASM Worker + exported highlights) files.

---

## Locked Design Decisions

1. **Version Policy:** Remains strictly at **`3.5.0`** (no version bump; completes the `v3.5.0` release cycle alongside Phases 30A–30D).
2. **Extended Optional `Book` Domain Fields (100% Backward-Compatible):**
   - Preserve existing `publisher`, `publicationYear`, `totalChapters`, `currentChapter` fields and add:
     - `language?: string`
     - `translators?: string[]`
     - `asin?: string`
     - `literaryCategory?: 'fiction' | 'non-fiction'`
     - `ownershipStatus?: 'owned' | 'borrowed' | 'wishlist' | 'unowned'`
     - `purchasePrice?: number`
     - `purchaseCurrency?: string` (ISO 4217 3-letter uppercase code, e.g., `EUR`, `USD`, `GBP`, `MXN`, `ARS`, `COP`, `CLP`, `CAD`, `BRL`, `JPY`)
     - `purchaseDate?: string` (ISO `YYYY-MM-DD` for exact annual/period spending attribution)
   - Add `defaultPurchaseCurrency` (default `'EUR'`) to `AppPreferencesService` + Zod schema + `/settings?tab=catalog` + `SETTINGS_SEARCH_ENTRIES`.
   - Guarantee 100% lossless round-trip portability across JSON, RFC 4180 CSV (with formula-injection neutralization), and `.ZIP` backups.
3. **3-Tab Book Metadata Sheet (`BookFormFieldsComponent`):**
   - Shared across `BookCreateModal` and `BookEditModal` with accessible `role="tablist"` (`About` / `Publishing` / `Advanced`), symmetric 3-column mobile tab bar (`320px–412px`), and per-tab validation error badges when submitting with invalid fields on another tab.
   - Display newly populated publishing, literary category, and ownership/purchase metadata cleanly in `BookDetailModalComponent`.
4. **Ownership & Reading Spend Analytics Widget (`/stats`):**
   - Register `'ownership-spending'` in `ANALYTICS_WIDGET_IDS` and `ANALYTICS_WIDGET_REGISTRY` (visible by default in `editorial` & `deep-data`, opt-in in `minimalist`).
   - Group spending strictly **per currency** (never summing mixed currencies), showing period spend (by `purchaseDate`, with `createdAt` fallback indicator when `purchaseDate` is omitted), all-time spend, average cost per book & per page, ownership status breakdown, and a compact period spend bar chart.
5. **Local eReader Import — KOReader + Kobo (100% Client-Side, `offlineMode`-Safe):**
   - **KOReader:** Pure TypeScript recursive-descent parser for `.sdr/metadata.*.lua` (zero `eval`/`new Function`, strict CSP compliance) + KOReader JSON highlight exports.
   - **Kobo:** Lazy-loaded `sql.js` WASM inside a dedicated Web Worker (`kobo-sqlite.worker.ts`, `public/assets/wasm/sql-wasm.wasm` cached by `ngsw-config.json`, never bundled in initial chunk) for `KoboReader.sqlite` + lightweight pure-TS parser for exported Kobo `.txt`/`.md`/`.json` highlights.
   - **Dry-Run Preview & Safety:** Fuzzy ISBN + title/author matching against `BooksService.books()`, per-book action selector (`link` / `create` / `skip`), non-regressive progress update toggle, highlight/note deduplication against `ReadingAnnotationsService`, and batched ACID commits.

---

## Target Files & Line Pointers

- **Domain Model, Schemas, Preferences & Portability (Task 30E.1):**
  - `src/app/domain/books/models/book.model.ts` (`L49-L116` `Book` & `BookCreateDto`)
  - `src/app/domain/books/schemas/book.schema.ts` (`L72-L125` `BookSchema`)
  - `src/app/core/models/app-preferences.model.ts` (`L77-L156` `defaultPurchaseCurrency`)
  - `src/app/core/schemas/app-preferences.schema.ts` (`L46-L283` currency Zod validation)
  - `src/app/features/settings/components/settings-catalog-reading-section/` & `settings-navigation-search-entries-core.ts`
  - `src/app/features/settings/utils/csv-catalog.utils.ts` (`L24-L100+` `CSV_COLUMNS` & export/import)
  - `src/app/features/settings/schemas/backup.schema.ts` (`normalizeImportedBookCandidate`)
- **3-Tab Book Metadata Sheet & Detail View (Task 30E.2):**
  - `src/app/features/books/utils/book-form.utils.ts` (`L30-L147` `BookFormControls` & `createBookFormGroup`)
  - `src/app/features/books/components/form/book-form-fields/book-form-fields.{ts,html}` (`L57-L228`)
  - `src/app/features/books/components/modals/book-create-modal/` & `book-edit-modal/`
  - `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.{ts,html}` (`L18-L140+`)
- **Ownership & Spending Analytics (Task 30E.3):**
  - `src/app/core/models/analytics-layout.model.ts` (`L1-L217` `ANALYTICS_WIDGET_IDS` & `ANALYTICS_WIDGET_REGISTRY`)
  - `src/app/core/schemas/analytics-layout.schema.ts`
  - `src/app/features/analytics/models/analytics.model.ts`
  - `src/app/features/analytics/utils/analytics-spending.utils.ts` (new)
  - `src/app/features/analytics/services/analytics.service.ts` (`L1-L120+` expose `ownershipSpending` computed signal)
  - `src/app/features/analytics/components/widgets/ownership-spending-widget/` (new)
  - `src/app/features/analytics/pages/stats-page/stats-page.html` (`L97-L220` `@switch (slot.id)`)
- **Local eReader Parsers & Import UI (Tasks 30E.4–30E.5):**
  - `src/app/features/settings/models/ereader-import.model.ts` & `schemas/ereader-import.schema.ts` (new)
  - `src/app/features/settings/utils/{koreader-parser,kobo-highlights-parser,ereader-matching}.utils.ts` (new)
  - `src/app/features/settings/workers/kobo-sqlite.worker.ts` & `services/kobo-sqlite-parser.service.ts` (new)
  - `src/app/features/settings/components/ereader-import-modal/` (new, `@defer`)
  - `src/app/features/settings/components/external-migration-panel/` & `data-portability-section/`
  - `ngsw-config.json` & `package.json` (`sql.js` lazy WASM asset copy)

---

## Atomic Tasks

- [x] **[Task 30E.1 — Extended Book Domain Model, Zod Schemas, Currency Preference & Full Portability](./task-30e.1-book-domain-model-zod-preferences-and-portability.md)**
  - Add optional `language`, `translators`, `asin`, `literaryCategory`, `ownershipStatus`, `purchasePrice`, `purchaseCurrency`, and `purchaseDate` to `Book` / `BookCreateDto` and `BookSchema` with strict Zod v4 bounds.
  - Add `defaultPurchaseCurrency` (`'EUR'` default) to `AppPreferencesService`, Zod schema, `/settings?tab=catalog`, `SETTINGS_SEARCH_ENTRIES`, and `es`/`en` i18n.
  - Extend CSV/JSON/`.ZIP` export & import with full round-trip parity and unit tests.

- [x] **[Task 30E.2 — 3-Tab Book Metadata Sheet (`About / Publishing / Advanced`) & BookDetailModal Display](./task-30e.2-three-tab-book-metadata-sheet-and-detail-display.md)**
  - Restructure `BookFormFieldsComponent` and `book-form.utils.ts` into a clean, accessible 3-tab metadata sheet shared by `BookCreateModal` and `BookEditModal`, with per-tab validation error badges and `320px–412px` mobile symmetry.
  - Surface populated publishing, literary category, and ownership/purchase metadata in `BookDetailModalComponent`.
  - Add `es`/`en` i18n and Vitest unit/component specs.

- [x] **[Task 30E.3 — Ownership & Book Purchase Spending Analytics Widget (`/stats`)](./task-30e.3-ownership-and-spending-analytics-widget.md)**
  - Register `'ownership-spending'` in `ANALYTICS_WIDGET_IDS` / `ANALYTICS_WIDGET_REGISTRY` and built-in presets.
  - Implement currency-grouped spending & ownership computation (`analytics-spending.utils.ts`), wire into `AnalyticsService`, and build `@defer (on viewport)` `<app-ownership-spending-widget>` in `StatsPageComponent`.
  - Add `es`/`en` i18n and Vitest unit/component specs.

- [ ] **[Task 30E.4 — Client-Side KOReader (`.lua`/`.json`) & Kobo (`KoboReader.sqlite` Lazy WASM + Highlights) Parsers & Matching Engine](./task-30e.4-koreader-and-kobo-client-side-parsers.md)**
  - Implement CSP-safe KOReader Lua/JSON parser, Kobo exported highlights parser, lazy `sql.js` Web Worker parser for `KoboReader.sqlite` (with offline PWA caching), and fuzzy book-matching + annotation deduplication utils.
  - Add thorough Vitest unit tests with realistic KOReader/Kobo fixtures.

- [ ] **[Task 30E.5 — Local eReader Import Modal (`@defer`) & `/settings?tab=data` Integration](./task-30e.5-ereader-import-ui-modal-and-settings-integration.md)**
  - Build `@defer`-loaded `<app-ereader-import-modal>` with file auto-detection, dry-run matching preview, non-regressive progress toggle, duplicate annotation summary, and batched ACID commit into `BooksService` + `ReadingAnnotationsService`.
  - Wire trigger into `/settings?tab=data` (`ExternalMigrationPanelComponent`) and `SETTINGS_SEARCH_ENTRIES`, with `es`/`en` i18n and component specs.

- [ ] **[Task 30E.6 — Phase 30E Playwright E2E Suite & Final `v3.5.0` Tier-2 Release Sync](./task-30e.6-e2e-verification-and-v350-tier2-release-sync.md)**
  - Add multi-viewport Playwright E2E spec (`320px`, `375px`, `412px`, `1280px`) covering the 3-tab book sheet, `/stats` Ownership & Spending widget, and local KOReader/Kobo import + deduplication.
  - Run `npm run verify:quiet` + `npm run test:e2e`, verify version remains **`3.5.0`**, and complete Tier-2 Doc Sync (`TASKS.md`, `ROADMAP.md`, `DESIGN_SYSTEM.md`, `CONTEXT.md`, `README.md`, `README.es.md`).
