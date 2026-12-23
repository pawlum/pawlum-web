# Task 29F.3: Strict Language Filter, Localized Trending, Smarter "For You" & "Discover Something New" Section

- **Parent Phase:** [Phase 29F](index.md)
- **Recommended Model:** Gemini 4 Neon (Medium) — Multi-provider localized feed orchestration, taste-profile inverse genres & Explore UI

---

## 1. Objective

Ensure `/explore` strictly respects the user's selected language across **Trending**, **"For You"**, and **"Discover Something New"** by introducing strict language filtering, a native localized Trending pipeline (Apple Books + Open Library activity + Google Books), multi-author interleaved recommendations, and a dedicated section for exploring unread genres and new authors.

---

## 2. Target Files & Line Pointers

- `src/app/features/explore/utils/explore-providers.utils.ts` (L50–L198 `filterByLanguagePreference` & `fetchOpenLibraryTrending`, L252–L370 `fetchAuthorWorks`)
- `src/app/features/explore/utils/explore-providers.utils.spec.ts`
- `src/app/features/explore/services/local-recommendations.provider.ts` (L50–L288 `loadRecommendations` & `buildSeedTasks`)
- `src/app/features/explore/services/local-recommendations.provider.spec.ts`
- `src/app/features/explore/utils/reader-taste-profile.utils.ts` (add `computeUnderrepresentedGenres()`)
- `src/app/features/explore/utils/reader-taste-profile.utils.spec.ts`
- `src/app/features/explore/models/explore-recommendations.model.ts` (extend `ExploreRecommendationReason` with `kind: 'discovery'`)
- `src/app/features/explore/schemas/explore-recommendations.schema.ts` (update Zod union for `'discovery'`)
- `src/app/features/explore/pages/explore-page/explore-page.ts` & `explore-page.html`
- `src/app/core/i18n/domains/explore.i18n.ts` & `explore.en.i18n.ts`

---

## 3. Implementation Specification

1. **Strict Language Filtering (`explore-providers.utils.ts`):**
   - Add `strictFilterByLanguage(items, language)`:
     - When `language === 'global'`, return all items.
     - When `language === 'es'` or `'en'`, keep items where `normalizeBookLanguageCode(item.language) === language`.
     - If an item has `language === undefined` (common in some Open Library docs), apply a lightweight, zero-dependency script/stopword check only when needed, or exclude items explicitly tagged with a different language (`eng`, `fre`, `ger`, `ita`, `por`, etc.) so English books never leak into Spanish feeds.
   - Apply strict filtering in `fetchOpenLibraryTrending()`, `fetchNewReleases()`, and localized recommendation queries (while keeping `AuthorDetailModal`'s bilingual partition intact via `fetchAuthorWorks()`).
2. **Native Localized Trending Feed (`explore-providers.utils.ts`):**
   - Add `fetchAppleBooksExploreSearch(query, { language, limit, signal })` hitting `https://itunes.apple.com/search?term=...&country=<es|us>&media=ebook&entity=ebook&limit=...` (CORS-open, already proven in Book Metadata Engine) and mapping results with Zod validation (`source: 'apple-books'` or `'google-books'` compatible `ExploreBookItem`, setting `language: 'es' | 'en'`).
   - In `fetchOpenLibraryTrending()` when `normalizedGenre` is empty:
     - **If `language === 'global'`:** keep existing Open Library `/trending/daily.json` → `/trending/weekly.json` → Google Books fallback.
     - **If `language === 'es'` or `'en'`:** run a **native localized Trending pipeline** in parallel (`Promise.allSettled`):
       1. Open Library Search with `language:${olLang}` + `first_publish_year:[${currentYear - 4} TO ${currentYear}]` + `sort=readinglog` (or `sort=want_to_read`).
       2. Google Books with localized bestseller/fiction query + `&langRestrict=${language}&orderBy=relevance`.
       3. Apple Books localized search (`country=es` for `es`, `country=us` for `en`, `media=ebook`).
     - Fuse and deduplicate via `deduplicateExploreBooks(strictFilterByLanguage(combined, language), limit, language)` and assign `rank: index + 1`.
     - Bump Trending cache key version (e.g. `trending:v2`) in `ExploreDiscoveryService` so cached English-only Trending entries are invalidated on upgrade.
3. **Smarter Multi-Author Interleaved "For You" (`local-recommendations.provider.ts`):**
   - Use up to **3 favorite authors** (`profile.favoriteAuthors.slice(0, 3)`) instead of 1, fetching their localized works (`language`) and strictly filtering by `language`.
   - Use **2 top genres** querying localized providers (`fetchOpenLibraryTrending({ language, genre })` with strict language filter).
   - **Interleave results round-robin** across seed buckets (Author 1, Genre 1, Author 2, Genre 2, Author 3, …) so a single author never monopolizes the first 15 cards, excluding all owned and `discarded` books.
   - Bump For-You cache key to `'for-you:v2'`.
4. **Dedicated "Discover Something New" Section (`reader-taste-profile.utils.ts`, `local-recommendations.provider.ts`, `explore-page.{ts,html}`):**
   - Add `computeUnderrepresentedGenres(profile: ReaderTasteProfile, locale: 'es' | 'en'): RankedGenreScore[]` in `reader-taste-profile.utils.ts`: selects root genres from `GENRE_TAXONOMY_ROOTS` (excluding `other`) that have `0` books (or the fewest books) in the user's library, deterministically rotated per day/week signature so it feels fresh without thrashing cache.
   - Add `discoveryItems` signal + `loadDiscoveryRecommendations(profile, scope, options)` in `LocalHeuristicRecommendationsProvider` (cached under `'explore'`, key `'discover-new:v1'`, honoring `offlineMode` and `exploreRefreshFrequency`). Fetch 2–3 underrepresented root genres strictly in `language`, excluding owned/discarded books AND excluding books already shown in `recommendations()` or by the user's existing authors.
   - Render the dedicated **"Descubre algo nuevo"** / **"Discover something new"** section in `explore-page.html` (below `"For You"` / `"Recommended Sagas"`, matching the exact 5-card preview + `"Ver todos"` / `"Mostrar menos"` pattern, mobile `.no-scrollbar` carousel, reduced-motion-safe skeletons, and a subtle `"Nuevo género"` / `"New genre"` badge on cards).

---

## 4. Acceptance Criteria & Tests

- [ ] With Spanish selected (`es`), **Trending**, **"For You"**, and **"Discover Something New"** contain zero English-tagged books.
- [ ] **"For You"** pulls from up to 3 favorite authors + 2 top genres interleaved round-robin.
- [ ] **"Discover Something New"** surfaces books in the user's language from unread/underrepresented root genres and new authors.
- [ ] Switching language scope (`app` / `es` / `en` / `global`) refreshes all localized sections cleanly without stale-race overwrites.
- [ ] Unit tests pass for `explore-providers.utils.spec.ts`, `local-recommendations.provider.spec.ts`, and `reader-taste-profile.utils.spec.ts`.
