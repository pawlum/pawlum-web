# Task 29E.3: Explore Sagas Discovery Engine, Author Sagas & Atomic Bulk Import Service

## Goal

Build the Local-First Sagas discovery, recommendation, author-saga extraction, and atomic bulk library import engine — reusing Pawlum's existing Wikidata SPARQL / Open Library metadata providers, IndexedDB `metadataCache`, and ACID `storage.putMany` persistence.

## Target Files & Line Pointers

- `src/app/domain/books/services/books.service.ts` (L126–L178 — add atomic `addMany(books: Book[])` with single-tx `putMany`, 1 signal emission, `tabSync.notify('books')`, and batch Undo entry)
- `src/app/domain/books/services/books.service.spec.ts` (unit tests for `addMany` + Undo/Redo)
- `src/app/features/explore/models/explore-saga.model.ts` (NEW — `ExploreSagaItem`, `ExploreSagaVolume`, `ExploreSagaImportOptions`, `ExploreSagaImportResult`, `ExploreSearchMode` update)
- `src/app/features/explore/schemas/explore-saga.schema.ts` (NEW — Zod v4 `import * as z from 'zod'` runtime schemas with `.min()`/`.max()` bounds & cache validators)
- `src/app/features/explore/utils/explore-saga-providers.utils.ts` (NEW — Wikidata SPARQL author-sagas & query-sagas, Open Library series search, volume cover/metadata hydration, local library ownership matcher)
- `src/app/features/explore/utils/explore-saga-providers.utils.spec.ts` (NEW — unit tests)
- `src/app/features/explore/services/explore-saga.service.ts` (NEW — `searchSagas`, `loadRecommendedSagas`, `loadAuthorSagas`, `hydrateSagaVolumes`, `importSagaToLibrary`, session + IndexedDB caching, `offlineMode` gating)
- `src/app/features/explore/services/explore-saga.service.spec.ts` (NEW — unit tests covering search, recommendations, deduplication, and atomic bulk import)
- `src/app/features/explore/utils/explore-library-lookup.utils.ts` (extend `ExploreSearchMode` to `'all' | 'books' | 'authors' | 'sagas'`)

## Implementation Requirements

1. **Atomic Batch Book Creation (`BooksService.addMany`):**
   - Accept `books: Book[]` and optional `{ undoLabel?: string }`.
   - Offload any inline data-URL covers via `offloadBookCoverIfNeeded`, persist all books in a single `storage.putMany('books', persisted)` call, update `this.books` with 1 signal emission, call `this.tabSync.notify('books')`, and record a single batch Undo/Redo entry via `UndoHistoryService` (calling `removeManyBooksCascade` on Undo and `restoreManyBooksSnapshot` on Redo).
2. **Explore Saga Models & Zod v4 Validation:**
   - `ExploreSagaVolume`: `id`, `title`, `author`, `volumeNumber?`, `publicationYear?`, `isbn?`, `coverUrl?`, `totalPages?`, `synopsis?`, `genres?`, `language?`, `workKey?`.
   - `ExploreSagaItem`: `id`, `title`, `normalizedKey`, `authors[]`, `description?`, `expectedVolumes?`, `publicationStatus?`, `genres[]`, `coverUrls[]` (up to 4), `volumes: ExploreSagaVolume[]`, `source` (`'wikidata' | 'openlibrary' | 'hybrid'`), `reason?`, `fetchedAt`.
   - Enforce strict Zod `.min()`/`.max()` bounds (e.g., max 100 volumes per saga, max 4 covers, max 500 chars description) and `import * as z from 'zod'`.
3. **Multi-Source Saga Discovery (`explore-saga-providers.utils.ts` & `ExploreSagaService`):**
   - Strictly gate all network requests on `!appPreferences.offlineMode()` and forward `AbortSignal`.
   - **`searchSagas(query, options)`:** Leverages `SeriesMetadataLookupService.lookupSeries()` (Wikidata SPARQL + Open Library) and merges/normalizes candidates into `ExploreSagaItem[]`, caching results in `MetadataCacheService` (`'saga'` namespace, 14d TTL) + in-memory session cache.
   - **`loadAuthorSagas(authorName, options)`:**
     - Queries Wikidata SPARQL for book series (`wd:Q277759`, `wd:Q1667921`) authored by `authorName` (matching `wikidataId` when provided from `AuthorProfileService` for instant high-precision lookup, or normalized author label fallback), returning localized `es`/`en` series titles, descriptions, and ordered volumes (`P527` + `P1545` ordinal).
     - Merges any series groups discovered via Open Library `author:"..."` series metadata when Wikidata is sparse.
     - Caches per `${normalizedAuthor}:${language}` in `MetadataCacheService` (`'saga'` namespace).
   - **`loadRecommendedSagas(tasteProfile, existingBooks, options)`:**
     - Derives up to 4 seed queries from the user's top authors & top root genres (excluding sagas already completed or discontinued in `SeriesService`), falling back to a curated bilingual list of iconic sagas (e.g., _El Archivo de las Tormentas_, _Dune_, _Fundación_, _El Señor de los Anillos_, _Nacidos de la Bruma_, _Harry Potter_) for cold-start libraries.
     - Caches the aggregated list in `MetadataCacheService` (`'explore'` namespace, key `sagas:recommended`, honoring `exploreRefreshFrequency`).
   - **`hydrateSagaVolumes(saga, options)`:** On-demand enrichment when opening a saga preview modal — resolves missing volume covers, ISBNs, page counts, and localized titles in parallel (concurrency 3, bounded `3500ms` timeout per volume, `AbortSignal`) using Open Library / Google Books so every book in the saga preview and import has rich metadata.
4. **Smart Local Matching & Atomic Bulk Import (`importSagaToLibrary`):**
   - Pure helper `matchSagaVolumesWithLibrary(saga, libraryBooks)` maps each `ExploreSagaVolume` to `{ volume, existingBook?: Book, alreadyLinkedToSaga: boolean }` via ISBN or normalized title+author match.
   - `importSagaToLibrary(saga, selectedVolumeIds, options)`:
     - Defaults `initialStatus` to `'pending'` (_Pendiente de leer_).
     - Upserts `SeriesMetadata` via `SeriesService.upsertMetadata({ name: saga.title, expectedVolumes: saga.expectedVolumes ?? saga.volumes.length, publicationStatus: saga.publicationStatus, description: saga.description })`.
     - For selected volumes that **already exist** in `BooksService.books()` but are not yet linked to this saga: updates `series: { id: sagaMeta.id, name: saga.title, volumeNumber }` via `BooksService.updateMany()` without touching their `status`, `currentPage`, or `rating`.
     - For selected volumes **not yet in library**: constructs valid `Book` entities (`id: crypto.randomUUID()`, `status: options.initialStatus ?? 'pending'`, `totalPages: volume.totalPages ?? 0`, `currentPage: options.initialStatus === 'completed' ? (volume.totalPages ?? 0) : 0`, `title`, `author`, `isbn`, `publicationYear`, `coverUrl`, `synopsis`, `genre`, `series: { id: sagaMeta.id, name: saga.title, volumeNumber }`, `createdAt`/`updatedAt`) and persists all in 1 atomic `BooksService.addMany()` call.
     - Returns `{ seriesName, addedCount, linkedCount, skippedCount }`.

## Verification

- `npm run test:file -- src/app/domain/books/services/books.service.spec.ts`
- `npm run test:file -- src/app/features/explore/utils/explore-saga-providers.utils.spec.ts`
- `npm run test:file -- src/app/features/explore/services/explore-saga.service.spec.ts`
- `npm run verify:fast:quiet`
