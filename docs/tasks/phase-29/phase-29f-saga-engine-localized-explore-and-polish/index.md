# Phase 29F: Saga Metadata Engine v2, Localized Explore Feeds, Discovery Section, Export Rebrand & Shell Cleanup

- **Status:** Completed 2026-12 (`v3.4.4`)
- **Target Version:** `v3.4.4`
- **Scope:** Upgrade Pawlum's discovery, saga metadata accuracy, branding consistency, and shell ergonomics across five focused improvements: (1) a fast, two-step **Saga Metadata Engine v2** using Wikidata `EntitySearch` + bidirectional `P527`/`^P179` volume resolution, anti-noise Open Library filtering, and language-aware volume hydration; (2) authentic **Recommended Sagas** in `/explore` combining real author sagas with a lightweight bilingual curated map per root genre (eliminating fake genre-titled sagas); (3) **strict language filtering**, a **native localized Trending feed** (Apple Books + Open Library activity + Google Books), a richer multi-author interleaved **"For You"** feed, and a dedicated **"Discover Something New"** section surfacing unread root genres; (4) rebranding all user-facing export filenames from `bookstack-*` to `pawlum-*` while preserving 100% backward compatibility with legacy backups; and (5) removing the redundant GitHub button from the desktop sidebar/dock and mobile overflow menu (keeping `/about` as the canonical hub).

---

## 1. Locked Decisions & Architecture

1. **Saga Metadata Engine v2 (`SeriesMetadataLookupService` & `ExploreSagaService`):**
   - Replace slow full-graph `FILTER(CONTAINS(LCASE(STR(?rawLabel)), ...))` SPARQL scans with `SERVICE wikibase:mwapi` (`EntitySearch` in `preferredLang`) for both saga lookups and author-saga lookups — reducing latency from frequent `4500ms` timeouts to `< 600ms`.
   - Query **both** `P527` (_has part_) and inverse `^wdt:P179` (_part of the series_) with `pq:P1545` (_series ordinal_) and `wdt:P577` (_publication date_), expanding `?seriesType` to book/novel/trilogy/comic/manga series while excluding film/TV items (`wd:Q11424`, `wd:Q5398426`).
   - Add an anti-noise blocklist in Open Library series mapping (`misterio`, `mystery`, `thriller`, `ficcion`, `fiction`, `novela`, `novel`, etc.) so generic editorial imprints/subjects are never fabricated into fake sagas.
   - Pass `preferredLang` into `hydrateExploreSagaVolumes()` so volume covers, ISBNs, page counts, and synopses are fetched in the user's language first.
   - Allow `SagaDetailModalComponent.applyMetadataCandidate()` to optionally sync missing `volumeNumber`s onto already-linked saga books when titles match canonical volumes.
2. **Authentic Recommended Sagas (`/explore`):**
   - Never pass genre names to `searchSagas(genre.name)`.
   - Combine real author sagas (top 2–3 favorite authors via Wikidata `EntitySearch` + sanitized Open Library) with a lightweight bilingual curated saga map (`curated-sagas-by-genre.data.ts`) keyed by the 19 root genres from `genre-taxonomy.data.ts`, resolved live and excluding completed/dropped user sagas.
3. **Strict Language Enforcement, Localized Trending & "Discover Something New":**
   - When `ExploreResolvedLanguage` is `'es'` or `'en'`, strictly filter out books tagged in other languages (only `'global'` allows mixed languages).
   - For non-global Trending feeds, use a **native localized Trending pipeline**: Apple Books (`country=es|us&media=ebook`) + Open Library (`language:spa|eng` sorted by `readinglog` / `want_to_read`) + Google Books (`langRestrict=es|en`), fused via `deduplicateExploreBooks()`. Keep Open Library `/trending/daily.json` for `'global'` and as last-resort fallback.
   - Expand **"For You"** to up to **3 favorite authors** + **2 top genres** using localized providers, interleaved round-robin so one author does not dominate the feed.
   - Add a dedicated **"Descubre algo nuevo"** / **"Discover something new"** section in `/explore` backed by unread/underrepresented root genres from the user's `ReaderTasteProfile`.
4. **Export Filenames Rebrand (`bookstack-*` → `pawlum-*`):**
   - Update all user-facing download filenames across Settings exports (`.json`, `.zip`, `.enc.json`, `.enc.zip`, `.csv`, diagnostics) and Analytics/Quote PNG cards to `pawlum-*`, preserving dates and suffixes.
   - Preserve internal `bookstackDB` IndexedDB name, `localStorage` keys, and legacy import compatibility (`app: 'BookStack'`, `format: 'bookstack-encrypted-backup'`).
5. **Shell Header/Dock Cleanup:**
   - Remove the GitHub button from desktop `SidebarComponent` (vertical & horizontal dock modes) and mobile `BottomNavComponent` overflow menu; fix legacy `title="BookStack"` on horizontal dock brand link to `"Pawlum"`.

---

## 2. Atomic Tasks

- [x] **[Task 29F.1: Saga Metadata Engine v2 (Wikidata EntitySearch + Inverse `P179`, Anti-Noise Open Library & Volume Sync)](task-29f.1-saga-metadata-engine-v2.md)**
- [x] **[Task 29F.2: Recommended Sagas Overhaul (Curated Root-Genre Sagas + Author Sagas Fusion)](task-29f.2-recommended-sagas-overhaul.md)**
- [x] **[Task 29F.3: Strict Language Filter, Localized Trending, Smarter "For You" & "Discover Something New" Section](task-29f.3-localized-explore-trending-and-discovery.md)**
- [x] **[Task 29F.4: Export Filenames Rebrand (`pawlum-*`) & Header/Dock GitHub Button Removal](task-29f.4-export-rebrand-and-shell-github-cleanup.md)**
- [x] **[Task 29F.5: Bilingual i18n Parity, Unit/Component Regressions, Multi-Viewport Playwright E2E & `v3.4.4` Tier-2 Sync](task-29f.5-i18n-regressions-e2e-and-v3-5-0-sync.md)**

---

## 3. Verification Gate

- Iterate per task with `npm run test:file -- <spec-path>`.
- Pre-commit gate: `npm run verify:quiet`.
- Multi-viewport Playwright E2E (`320px`, `375px`, `1280px`): `npm run test:e2e`.
