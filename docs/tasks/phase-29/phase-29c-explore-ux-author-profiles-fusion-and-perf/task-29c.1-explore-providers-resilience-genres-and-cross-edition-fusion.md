# Task 29C.1: Resilient Per-Item Explore Parsing, Trending Fallbacks, Bilingual Genre Normalization & Cross-Edition Fusion

## Goal

Eliminate empty Trending / prolific-author results (e.g., Stephen King) caused by whole-payload Zod array limits and unquoted Solr queries, normalize and deduplicate bilingual genre pills (`Fantasía`/`fantasy`, `Ciencia Ficción`/`science fiction`), and introduce fast cross-edition metadata fusion across Open Library and Google Books so duplicate editions collapse into a single rich book entry without slowing down searches.

## Target Files & Line Pointers

- `src/app/features/explore/schemas/explore.schema.ts` (lines 72–275: `parseOpenLibraryTrendingResponse`, `parseOpenLibraryExploreSearchResponse`, `parseGoogleBooksExploreResponse`)
- `src/app/features/explore/utils/explore-providers.utils.ts` (lines 41–311: `normalizeDedupKey`, `mergeBookItems`, `deduplicateExploreBooks`, `fetchOpenLibraryTrending`, `fetchNewReleases`, `fetchAuthorWorks`)
- `src/app/features/explore/utils/explore-genre-normalization.utils.ts` (new helper for canonical genre deduplication & localized display/provider query mapping)
- `src/app/features/explore/pages/explore-page/explore-page.ts` (lines 54–60, 160–166: `DEFAULT_TRENDING_GENRES`, `genrePills`)
- `src/app/features/books/utils/metadata-fusion.utils.ts` (reuse/align edition-noise stripping & title/author similarity helpers)
- `src/app/features/explore/schemas/explore.schema.spec.ts` & `src/app/features/explore/utils/explore-providers.utils.spec.ts`

## Requirements

1. **Resilient Per-Item Zod Parsing (Fix Prolific Authors & Trending):**
   - Never fail an entire Open Library or Google Books response because one item has `> MAX_API_ARRAY` ISBNs, subjects, publishers, or authors.
   - Pre-bound raw sub-arrays (`isbn`, `subject`, `publisher`, `author_name`, `language`) to safe caps (e.g. `.slice(0, MAX_API_ARRAY)`) before per-item Zod `.safeParse()` validation, skipping only genuinely malformed items.
   - Raise author/trending fetch timeouts cleanly (respecting `AbortSignal`) and remove overly restrictive `langRestrict` retry blockers when the first language-restricted author/trending query returns `0` items (fallback automatically to unrestricted query).
2. **Trending Multi-Source Fallback & Quoted Genre Queries:**
   - For default Trending (`genre === undefined`): try Open Library `/trending/daily.json` → `/trending/weekly.json` → Google Books popular fiction fallback so default Trending is never empty when Open Library is degraded.
   - For genre-filtered Trending: properly quote multi-word subjects (`subject:"science fiction"`) and map localized Spanish genres (e.g., `Fantasía` → `fantasy`, `Ciencia Ficción` → `science fiction`, `Misterio` → `mystery`, `Historia` → `history`, `Clásicos` → `classics`, `Ficción contemporánea` → `contemporary fiction`) to provider-friendly queries while keeping Google Books as parallel/fallback source.
3. **Bilingual Genre Pill Deduplication & Localization:**
   - Create `explore-genre-normalization.utils.ts` with a canonical bilingual dictionary (`es` ↔ `en`) so user library genres (`Fantasía`, `Ciencia Ficción`) and default trending genres never duplicate as both Spanish and English chips, and always render in the active app locale (`es` or `en`).
4. **Fast Cross-Edition Metadata Fusion & Deduplication:**
   - Enhance `normalizeDedupKey()` and `mergeBookItems()` using `stripEditionNoise()` from `metadata-fusion.utils.ts` so different editions of the same work across Open Library & Google Books (e.g. `"El resplandor (Edición de bolsillo)"` and `"El resplandor"` by `"Stephen King"`) merge into a single enriched `ExploreBookItem`.
   - Prefer the richest available fields during merge: non-empty cover (preferring higher-res/valid URL), longest synopsis in the preferred language, realistic `totalPages > 1`, earliest/most accurate `publicationYear`, `isbn`, `workKey`, `publisher`, and union of cleaned `genres`.
   - Keep search latency fast: fusion runs purely in-memory ($O(N)$) on already-fetched provider batches with zero extra network round-trips.

## Acceptance Criteria

- [ ] Unit regression tests confirm Open Library payloads containing items with 300+ ISBNs/subjects parse cleanly without dropping the response.
- [ ] Prolific authors (e.g. Stephen King) and default Trending return populated, deduplicated results with multi-source fallback.
- [ ] Genre pills never show bilingual duplicates (`Fantasía` + `fantasy`) and render localized in `es` and `en`.
- [ ] Cross-edition fusion collapses duplicate editions from Open Library + Google Books into one richer entry in $O(N)$ time.
- [ ] `npm run test:file` on Explore schema/provider specs passes cleanly.
