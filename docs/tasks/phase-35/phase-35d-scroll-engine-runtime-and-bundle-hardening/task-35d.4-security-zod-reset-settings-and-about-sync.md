# Task 35D.4 — Security, Zod Bounds, Factory Reset, Settings Search Parity & `/about` `v3.6.0` Sync

## Objective

Close every remaining Pillar 2 (Security/Zod/`/about`), Pillar 3 (PWA head/manifest), Pillar 4 (Factory Reset parity), and Pillar 7 (Settings search governance) gap discovered during the 8-pillar audit.

---

## Target Files & Line Pointers

- **Zod v4 Schema Bounds (3 gaps):**
  - `src/app/domain/books/schemas/book.schema.ts` (`L118` — `purchaseCurrency`)
  - `src/app/features/books/schemas/metadata/open-library.schema.ts` (`L89` — `OpenLibraryBibkeyResponseSchema`)
  - `src/app/features/books/schemas/metadata/wikidata.schema.ts` (`L28` — `WikidataSparqlResponseSchema`)
- **Factory Reset Completeness:**
  - `src/app/features/settings/utils/data-portability-reset.utils.ts` (`L35-L58`, `L115-L159`)
  - `src/app/features/settings/services/data-portability.service.ts` (pass `backgroundTaskService` & optional audiobook player cleanup into `executeFactoryReset`)
- **10 Unregistered / Mismatched `data-setting-id` Entries:**
  - `src/app/features/settings/models/settings-search-entries-core.data.ts`
  - `src/app/features/settings/models/settings-search-entries-data.data.ts`
  - Cross-check against templates:
    - `settings-preferences-section.html`: `pref-language` (`L17`), `pref-accent` (`L247`), `pref-dock` (`L594`)
    - `settings-catalog-reading-section.html`: `pref-default-view` (`L21`), `pref-default-sort` (`L42`), `pref-explore-language` (`L948`), `pref-explore-clear-cache` (`L1011`)
    - `settings-privacy-scanner-section.html`: `pref-offline-mode` (`L44`)
    - `settings-shortcuts-panel.html`: `pref-custom-shortcuts` (`L3`)
    - `settings-advanced-section.html`: `pref-pwa-install` (`L349`)
- **`/about` `v3.6.0` Parity & PWA Manifest/Head:**
  - `src/app/core/i18n/domains/about.i18n.ts` (`L65-L159`)
  - `src/app/core/i18n/domains/about.en.i18n.ts`
  - `src/index.html` (`L14-L15` — align `theme-color` light/dark with default Feline `#faf5eb` / `#161210`)
  - `public/manifest.webmanifest` (`L4`, `L9` — update description to include audiobooks/offline reader and `background_color` aligned with default dark canvas `#161210`)

---

## Implementation Plan

### 1. Tighten Zod v4 Schema Bounds

- `book.schema.ts` (`L118`): add explicit `.max(3)` before `.regex(PURCHASE_CURRENCY_REGEX)` on `purchaseCurrency`.
- `open-library.schema.ts` (`L89`): cap `OpenLibraryBibkeyResponseSchema` record key count with `.refine((rec) => Object.keys(rec).length <= MAX_API_ITEMS, { message: 'Too many bibkey records' })`.
- `wikidata.schema.ts` (`L28`): cap each binding row record key count with `.refine((rec) => Object.keys(rec).length <= 32, { message: 'Too many SPARQL binding columns' })`.
- Add unit tests asserting oversized currency strings and oversized record maps are rejected cleanly.

### 2. Complete `executeFactoryReset()` Coverage

- In `data-portability-reset.utils.ts`:
  - Import `AUDIOBOOK_PLAYER_STATE_KEY` and `AUDIOBOOK_SESSION_CHANGE_EVENT` from `@core/utils/audiobook-session.utils`.
  - Remove `AUDIOBOOK_PLAYER_STATE_KEY` from `localStorage` and dispatch `new Event(AUDIOBOOK_SESSION_CHANGE_EVENT)` on `refs.document.defaultView` so `<app-audiobook-mini-player>` unmounts live without reload.
  - Accept optional `backgroundTaskService?: { clearFinished(): void; cancelAllActive?(): void }` and clear finished/stale task history during factory reset.
  - Also clear `localStorage` key `'bookstack_saga_view_mode'` / `'bookstack_saga_sort'` (already done via `storageAdapter`) and verify every key from our global `localStorage` audit is accounted for.

### 3. Align All 10 `data-setting-id` Entries in `SETTINGS_SEARCH_ENTRIES`

- Audit each of the 10 `data-setting-id` values:
  - Where an existing entry in `settings-search-entries-{core,data}.data.ts` points to a parent section (e.g., `settingId: 'preferences'`, `'catalog-reading'`, `'privacy-offline'`, `'advanced-system'`) instead of the exact row `data-setting-id`, either point it directly to the exact `pref-*` ID or add dedicated bilingual entries so **every** `data-setting-id` in `/settings` highlights its exact row when clicked from Settings Search or Command Palette (`Ctrl+K`)!
- Add a unit test verifying 100% of `data-setting-id` values used in `settings` search entries exist and that key `pref-*` controls (`pref-language`, `pref-accent`, `pref-dock`, `pref-default-view`, `pref-default-sort`, `pref-offline-mode`, `pref-custom-shortcuts`, `pref-pwa-install`, `pref-explore-language`, `pref-explore-clear-cache`) are registered.

### 4. Synchronize `/about` Copy (`es` & `en`) to `v3.6.0` & Align PWA Head

- Update `ES_ABOUT` (`about.i18n.ts`) and `EN_ABOUT` (`about.en.i18n.ts`) so every section accurately documents Pawlum `v3.6.0`:
  - **Manifesto & Local Data:** mention `books`, `readingLogs`, `readingAnnotations`, `ebookFiles`, `audiobookFiles`, `bookCovers`, `settingsHandles` (File System Access API local folder auto-sync), and opt-in Web Notifications for background tasks.
  - **Features:** mention all 10 DRM-free eBook formats (`EPUB`, `PDF`, `MOBI`, `AZW3`, `KF8`, `AZW`, `FB2`, `CBZ`, `TXT`, `MD`, `HTML`), integrated native PDF reader (`pdfjs-dist`), local Audiobook player (`/listen/:id`) with Media Session API & hybrid progress sync, 100% client-side Format Converter (Web Worker), non-blocking Background Tasks Center, Explore & Sagas Showcase, local eReader import (Kobo SQLite via `sql.js` & KOReader), and 3 Theme Packs (`Feline`, `Editorial`, `Minimal`) with Reading Familiar.
  - **Privacy & Permissions:** document optional File System Access API folder permission (local snapshots only, never uploaded) and optional local Notification permission (only when tab is hidden), plus explicit mention of `es.wikipedia.org` / `en.wikipedia.org` (matching `src/index.html` CSP `connect-src`).
  - **Attributions:** add **`pdfjs-dist`** (Mozilla PDF.js) and **`sql.js`** (SQLite WASM) alongside Angular, Tailwind CSS v4, Zod, `foliate-js`, and `barcode-detector` (`zxing-wasm`).
- Update `src/index.html` `theme-color` meta tags (`#faf5eb` light / `#161210` dark) and `public/manifest.webmanifest` description.

---

## Verification

- Unit tests:
  - Update `book.schema.spec.ts`, `book-metadata.schema.spec.ts`, `data-portability.service.spec.ts`, `settings-navigation.model.spec.ts` (or create one), and `about-page.spec.ts`.
- Verify `0` unregistered `data-setting-id` rows via our Node diagnostic script.
- Run `npm run verify:quiet`.
