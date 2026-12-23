# Task 29F.1: Saga Metadata Engine v2 (Wikidata EntitySearch + Inverse `P179`, Anti-Noise Open Library & Volume Sync)

- **Parent Phase:** [Phase 29F](index.md)
- **Recommended Model:** Gemini 4 Neon (Medium) — SPARQL query design, multi-source fusion & schema/test updates

---

## 1. Objective

Eliminate Wikidata SPARQL timeouts and Open Library false-positive sagas by upgrading Pawlum's Saga Metadata Engine to match the speed and accuracy of the Book Metadata Engine: fast `EntitySearch`, bidirectional volume discovery (`P527` + inverse `^P179`), anti-noise filtering, language-aware volume hydration, and optional volume-number syncing in `SagaDetailModal`.

---

## 2. Target Files & Line Pointers

- `src/app/features/series/utils/series-metadata-providers.utils.ts` (L27–L58 SPARQL builder, L126–L281 Wikidata/Open Library mappers, L283–L318 fetchers)
- `src/app/features/series/utils/series-metadata-providers.utils.spec.ts`
- `src/app/features/explore/utils/explore-saga-providers.utils.ts` (L70–L103 author sagas SPARQL, L143–L236 Open Library author sagas, L405–L501 `hydrateExploreSagaVolumes`)
- `src/app/features/explore/utils/explore-saga-providers.utils.spec.ts`
- `src/app/features/explore/services/explore-saga.service.ts` (L337–L345 `hydrateSagaVolumes`)
- `src/app/features/series/components/saga-detail-modal/saga-detail-modal.ts` (L353–L404 `searchSagaMetadata` & `applyMetadataCandidate`)
- `src/app/features/series/components/saga-detail-modal/saga-detail-modal.spec.ts`

---

## 3. Implementation Specification

1. **Fast Wikidata `EntitySearch` + Bidirectional Volumes (`series-metadata-providers.utils.ts`):**
   - Replace `FILTER(CONTAINS(LCASE(STR(?rawLabel)), ...))` in `buildWikidataSeriesSparqlQuery()` with `SERVICE wikibase:mwapi` (`EntitySearch`, `mwapi:language` set to `preferredLang`), matching `buildWikidataTitleSearchSparql()` in `src/app/features/books/utils/metadata-providers.utils.ts` (L31–L59).
   - Expand `?seriesType` to `VALUES ?seriesType { wd:Q277759 wd:Q1667921 wd:Q14897293 wd:Q14406742 wd:Q21198342 }` (book series, novel series, trilogy, comic book series, manga series).
   - Resolve volumes from **both** directions inside `OPTIONAL`:
     - `{ ?series p:P527 ?partStmt . ?partStmt ps:P527 ?hasPart . OPTIONAL { ?partStmt pq:P1545 ?ordinal . } }`
     - `UNION`
     - `{ ?hasPart p:P179 ?partStmt . ?partStmt ps:P179 ?series . OPTIONAL { ?partStmt pq:P1545 ?ordinal . } }`
     - Add `FILTER NOT EXISTS { ?hasPart wdt:P31 wd:Q11424 }` and `FILTER NOT EXISTS { ?hasPart wdt:P31 wd:Q5398426 }` to exclude films and TV series.
     - Keep `OPTIONAL { ?hasPart wdt:P577 ?partYear . }` and `SERVICE wikibase:label { bd:serviceParam wikibase:language "${langOrder}". }`.
   - Update `buildWikidataAuthorSagasSparqlQuery()` in `explore-saga-providers.utils.ts` (L70–L103) to use `SERVICE wikibase:mwapi` (`EntitySearch`) for the author when `wikidataId` is not provided, and use the same bidirectional `P527`/`^P179` volume lookup + expanded `?seriesType`.
2. **Anti-Noise Open Library Series Filter (`series-metadata-providers.utils.ts` & `explore-saga-providers.utils.ts`):**
   - Add a shared helper `isGenericSeriesNoise(rawName: string): boolean` filtering out generic genre/editorial labels (e.g., `misterio`, `mystery`, `thriller`, `ficcion`, `fiction`, `novela`, `novel`, `romance`, `fantasia`, `fantasy`, `ciencia ficcion`, `science fiction`, `terror`, `horror`, `historia`, `history`, `biografia`, `biography`, `clasicos`, `classics`, `bestseller`, `coleccion`, `collection`, `pocket`, `debolsillo`, `bolsillo`).
   - In `mapOpenLibrarySeriesDocs()`: reject generic noise queries immediately (`return []`), parse optional volume ordinals from `series` or `title` patterns (`#1`, `Book 2`, `Libro 3`, `Vol. 4`), and filter out docs whose author conflicts strongly with `queryAuthor` (when provided).
   - In `fetchOpenLibraryAuthorSagas()`: skip any `rawSeries` matching `isGenericSeriesNoise()` and extract ordinal numbers before stripping `#N`.
3. **Language-Aware Volume Hydration (`explore-saga-providers.utils.ts` & `explore-saga.service.ts`):**
   - Extend `hydrateExploreSagaVolumes(saga, { signal, preferredLang })` to pass `preferredLang` (`'es' | 'en'`) to `fetchGoogleBooksSearchCandidates()` / `fetchOpenLibrarySearchCandidates()` and prefer candidates matching `preferredLang` when selecting `best` (instead of blindly picking `candidates[0]`).
   - Pass `this.preferredLang()` from `ExploreSagaService.hydrateSagaVolumes()`.
4. **Optional Volume-Order Sync in `SagaDetailModalComponent`:**
   - In `applyMetadataCandidate(candidate)`, when `candidate.volumes.length > 0`, match candidate volumes against `this.saga().books` by normalized title (using `normalizeTextForComparison`). For any linked book that currently has no `volumeNumber` and matches a candidate volume with a valid `volumeNumber`, update its `volumeNumber` via `this.seriesService.updateBookVolumeNumber()` (or batch via `BooksService.updateMany()` in a single ACID transaction). Never overwrite an existing user-set `volumeNumber`.

---

## 4. Acceptance Criteria & Tests

- [ ] `buildWikidataSeriesSparqlQuery()` uses `SERVICE wikibase:mwapi` (`EntitySearch`) and queries both `P527` and inverse `^P179` while excluding films/TV.
- [ ] `mapOpenLibrarySeriesDocs()` returns `[]` for generic genre queries (`"Misterio"`, `"Thriller"`, `"Fantasy"`, etc.).
- [ ] `hydrateExploreSagaVolumes()` prefers candidates in `preferredLang` (`es` / `en`).
- [ ] Applying a saga metadata candidate in `SagaDetailModalComponent` fills missing `volumeNumber`s on matching linked books without overwriting existing volume numbers.
- [ ] Unit tests pass via `npm run test:file -- src/app/features/series/utils/series-metadata-providers.utils.spec.ts` and `explore-saga-providers.utils.spec.ts` and `saga-detail-modal.spec.ts`.
