# Phase 29E: Explore Sagas Discovery & Bulk Import, Language-Prioritized Author Editions & Instant Loading UX

- **Status:** Completed 2026-12 (`v3.4.3`)
- **Target Version:** `v3.4.3`
- **Scope:** Elevate `/explore` and `AuthorDetailModal` with three high-impact UX and discovery upgrades: (1) immediate visual feedback and request-cancellation guards when switching Trending genres or language scopes (clearing stale cards instantly and showing a reduced-motion-safe editorial spinner + skeleton grid); (2) language-prioritized author bibliographies that surface editions in the user's selected language first and group original/other-language editions in a clearly delimited collapsible bottom section with language badges; and (3) end-to-end **Sagas Discovery & 1-Click Bulk Import** — a dedicated Sagas search mode & recommended sagas section in `/explore`, a Sagas section inside `AuthorDetailModal`, and an interactive `@defer` Saga Preview & Bulk Import modal that atomically creates/links all selected volumes in IndexedDB (`BooksService.addMany()` + `SeriesService.upsertMetadata()`) defaulting to `pending` (_Pendiente de leer_).

---

## 1. Locked Decisions & Proactive Enhancements

1. **Instant Loading Feedback & Race-Condition Guard (Trending & New Releases):**
   - Immediately clear stale `trendingItems` / `newReleasesItems` whenever a genre or language-scope switch triggers a network fetch (cache hits still swap instantaneously with zero flicker).
   - Add per-feed `AbortController` + monotonic request tokens in `ExploreDiscoveryService` so rapid genre/scope clicks cancel superseded network requests and never overwrite fresh results with stale responses.
   - Render a modern editorial loading stage (animated spinner pill + contextual status text such as _"Buscando tendencias de Fantasía…"_ + CLS-free `@container` skeleton cards) honoring `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)`.
2. **Language-Prioritized Author Editions & Original-Language Divider:**
   - Key `AuthorProfileService` caches (session + IndexedDB `'author'` namespace) by resolved explore language (`es` | `en` | `global`) so switching Explore language scope refreshes author editions accordingly.
   - Fetch localized editions first while preserving untranslated/original works, and partition `AuthorDetailModal` results via `partitionAuthorBooksByLanguage()`:
     - Top section: editions matching the user's selected language (`es` or `en`), with count badge.
     - Bottom delimited section (visually separated with divider + editorial header): **"Ediciones en idioma original y otros idiomas"** / **"Original & other language editions"** with subtle language pills (`EN`, `FR`, `JA`, etc.).
     - Smart auto-collapse: expanded automatically when preferred-language editions are scarce (`< 4`), or collapsed behind an explicit expand toggle when `>= 4` localized editions are already visible.
3. **Sagas Discovery, Author Sagas & Atomic 1-Click Bulk Import:**
   - **Explore Search & Discovery:** Extend `ExploreSearchMode` with `'sagas'` (`all | books | authors | sagas`), add a **"Sagas recomendadas"** / **"Recommended Sagas"** discovery section in `/explore` derived from the user's local `ReaderTasteProfile` (with curated cold-start fallback seeds), and reuse `MetadataCacheService` (`'saga'` & `'explore'` namespaces) strictly gated on `!appPreferences.offlineMode()`.
   - **Author Sagas:** Surface a dedicated **"Sagas"** section inside `AuthorDetailModal` (queried via Wikidata SPARQL author-series + work-series grouping).
   - **1-Click Bulk Saga Import Modal (`<app-explore-saga-preview-modal>`):**
     - Displays saga metadata (collage covers, authors, description, expected volumes, publication status) and an ordered volume checklist.
     - Smart local deduplication: volumes already in the user's library show an **"En tu biblioteca"** badge and are linked to the saga without duplicating or overwriting reading progress.
     - New volumes default to checked + `'pending'` (_Pendiente de leer_), with Select All / Deselect All and an optional initial status selector (`pending` / `completed`).
     - Persists atomically via a new `BooksService.addMany()` (single-transaction `storage.putMany`, 1 signal emission, unified batch Undo toast + direct link to `/series`).

---

## 2. Atomic Tasks

- [x] **[Task 29E.1: Instant Trending / Scope Switch Loading UX & Request Cancellation Guard](task-29e.1-trending-instant-loading-ux-and-abort-guard.md)**
- [x] **[Task 29E.2: Language-Prioritized Author Bibliography & Original-Editions Divider](task-29e.2-author-language-prioritized-bibliography-and-divider.md)**
- [x] **[Task 29E.3: Explore Sagas Discovery Engine, Author Sagas & Atomic Bulk Import Service](task-29e.3-explore-sagas-engine-author-sagas-and-atomic-import.md)**
- [x] **[Task 29E.4: Explore Sagas Section, Search Mode, Author Sagas & Bulk Import Preview Modal](task-29e.4-explore-sagas-ui-author-sagas-and-bulk-import-modal.md)**
- [x] **[Task 29E.5: Bilingual i18n Parity, Unit/Component Regressions, Multi-Viewport Playwright E2E & `v3.4.3` Tier-2 Sync](task-29e.5-i18n-regressions-e2e-and-v3-5-0-sync.md)**

---

## 3. Verification Gate

- Iterate per task with `npm run test:file -- <spec-path>`.
- Pre-commit gate: `npm run verify:quiet`.
- Multi-viewport Playwright E2E (`320px`, `375px`, `1280px`, `1920px`): `npm run test:e2e`.
