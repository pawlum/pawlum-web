# Task 29F.2: Recommended Sagas Overhaul (Curated Root-Genre Sagas + Author Sagas Fusion)

- **Parent Phase:** [Phase 29F](index.md)
- **Recommended Model:** Gemini Helium (High) — Well-specified data module + service refactor

---

## 1. Objective

Replace the broken genre-name saga search in `ExploreSagaService.loadRecommendedSagas()` with a reliable, zero-cost recommendation pipeline combining real author sagas and a bilingual curated saga map keyed by Pawlum's 19 root genres.

---

## 2. Target Files & Line Pointers

- `src/app/features/explore/utils/curated-sagas-by-genre.data.ts` (new file, `< 250` lines)
- `src/app/features/explore/services/explore-saga.service.ts` (L221–L335 `loadRecommendedSagas`)
- `src/app/features/explore/services/explore-saga.service.spec.ts`
- `src/app/domain/books/utils/genre-taxonomy.data.ts` (reference for the 19 `RootGenreId` values)
- `src/app/domain/books/utils/genre-taxonomy.utils.ts` (`resolveRootGenreId`)

---

## 3. Implementation Specification

1. **Create `curated-sagas-by-genre.data.ts`:**
   - Define `CuratedSagaSeed` (`{ query: string; authorHint: string; rootGenreId: RootGenreId }`).
   - Provide a curated bilingual (`es` and `en`) dictionary mapping each of Pawlum's root genres (`fantasy`, `science-fiction`, `mystery-thriller`, `horror`, `romance`, `historical-fiction`, `literary-fiction`, `young-adult`, `adventure`, `comics-manga`, etc.) to 4–6 iconic, real, well-documented sagas (with Spanish titles for `es` and English titles for `en`).
     - Example `mystery-thriller` (`es`): _Trilogía del Baztán_ (Dolores Redondo), _Millennium_ (Stieg Larsson), _Reina Roja_ (Juan Gómez-Jurado), _La asistenta_ (Freida McFadden), _Inspectora Elena Blanco_ (Carmen Mola), _Hércules Poirot_ (Agatha Christie).
   - Export helper `selectCuratedSagasForGenres(rootGenreIds: readonly RootGenreId[], lang: 'es' | 'en', maxCount: number): CuratedSagaSeed[]` that round-robins across the user's top root genres (falling back to broad classics on cold start).
2. **Refactor `ExploreSagaService.loadRecommendedSagas()` (`explore-saga.service.ts` L221–L335):**
   - **Remove** the broken loop calling `this.searchSagas(genre.name)`.
   - When `!tasteProfile.isColdStart`:
     - Fetch real author sagas for up to **2 favorite authors** via `this.loadAuthorSagas(author.name, { signal })` with reason `{ kind: 'author', seed: author.name }`.
     - Map `tasteProfile.topGenres` to `RootGenreId`s via `resolveRootGenreId()` and pick up to **6 curated saga seeds** via `selectCuratedSagasForGenres()`, skipping any whose `normalizeSeriesKey(seed.query)` is already in `excludedKeys` (completed or dropped sagas in `SeriesService`).
     - Resolve those curated seeds in parallel (concurrency-capped or `Promise.allSettled`) via `this.seriesLookup.lookupSeries(seed.query, seed.authorHint, options.signal)`, tagging them with `{ kind: 'genre', seed: matchedGenreLabel }`.
   - On cold start (or if personalized results `< 4`), fill up to 6–8 sagas using the curated fallback seeds.
   - Deduplicate via `mergeExploreSagaItems()`, filter out any item with `volumes.length < 2` (unless `expectedVolumes >= 2`), and cache in `MetadataCacheService` (`'explore'`, key `'sagas:recommended:v2'`, so stale v1 cache entries with `"Misterio"`/`"Thriller"` are bypassed immediately!).

---

## 4. Acceptance Criteria & Tests

- [ ] `loadRecommendedSagas()` never calls `searchSagas()` with raw genre names.
- [ ] Cache key bumped to `'sagas:recommended:v2'` so previously cached bogus genre sagas are invalidated automatically.
- [ ] Users with Mystery/Thriller taste profiles receive 6+ real sagas (author sagas + curated genre sagas) excluding completed/dropped sagas.
- [ ] Unit tests in `explore-saga.service.spec.ts` verify no genre-as-saga calls, proper exclusion of completed/dropped sagas, and cold-start fallback.
