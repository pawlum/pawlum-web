# Task 29D.3: Lightweight Proactive Author Avatar Prefetcher, Negative Cache & Initials Monograms

## Objective

Automatically preload author portraits for **"Your Authors"** in `/explore` in a lightweight, rate-limited, offline-safe background pass so avatars appear immediately alongside author names without requiring the user to open `AuthorDetailModal` first — paired with crisp initials monograms to eliminate layout shift (CLS).

---

## Target Files & Line Pointers

- `src/app/features/explore/services/author-profile.service.ts` (L55–L247, L291–L321):
  - Add a lightweight `AuthorPhotoCacheRecord` (`{ photoUrl: string | null; checkedAt: number }`) validated with a small Zod v4 schema (`import * as z from 'zod'`) in `src/app/features/explore/schemas/explore-author.schema.ts`.
  - Store/read photo-only lookups in IndexedDB `metadataCache` under namespace `'author-photo'` (14-day TTL for hits, 7-day TTL for `photoUrl: null` negative cache) alongside full `'author'` cache entries.
  - Extend `hydrateCachedPhotoUrls(authorNames)` to check `sessionCache` → `'author'` IDB cache → `'author-photo'` IDB cache, and track known misses in an in-memory `Set<string>` so already-checked authors without photos are never re-fetched in the same session.
  - Add `prefetchAuthorPhotos(authorNames: readonly string[], options?: { maxCount?: number; concurrency?: number; signal?: AbortSignal }): Promise<void>`:
    - Strictly return early if `this.appPreferences.offlineMode()` is `true` or `authorNames.length === 0`.
    - Deduplicate and filter out authors already present in `authorPhotoUrls()`, in-flight, or in positive/negative cache.
    - Cap batch size (`maxCount = 12` by default) and run with a bounded concurrency pool (`concurrency = 2`).
    - For each author: call lightweight `fetchWikipediaAuthorSummary(name, locale, signal)` (single fast JSON request for `thumbnail.source`), falling back to Open Library author search/detail **only** if Wikipedia returns no photo. Never fetch the 30-book bibliography during avatar prefetch.
    - Persist result (`photoUrl` or `null`) to `'author-photo'` in `metadataCache` and update `_authorPhotoUrls` signal reactively on each hit.
  - Clear in-flight/negative-cache state inside `clearSessionCache()`.
- `src/app/features/explore/pages/explore-page/explore-page.ts` (L213–L225):
  - Keep `private photoPrefetchAbortController: AbortController | null = null;` aborted in `DestroyRef.onDestroy()`.
  - After `hydrateCachedPhotoUrls()` on `ngOnInit()`, schedule `prefetchAuthorPhotos(initialAuthorNames, { maxCount: 10, concurrency: 2, signal })` via `requestIdleCallback` (with `setTimeout(..., 150)` fallback) only when `!isOfflineEffective()`.
  - When the user expands **"Ver todos"** on authors (`onAuthorsExpandedChange(true)`), lazily trigger `prefetchAuthorPhotos` for the newly visible authors.
- `src/app/features/explore/components/explore-search-bar/explore-search-bar.html` (L97–L108) & `.ts`, plus `explore-page.html` (L147–L158):
  - Always reserve a fixed `h-6 w-6 shrink-0 rounded-full` avatar slot: render `<img loading="lazy" decoding="async">` when `getAuthorPhoto()` returns a URL, otherwise render an accessible `aria-hidden="true"` circular initials monogram (e.g., `BS` for Brandon Sanderson) in `bg-accent-soft text-accent-soft-text text-[10px] font-bold`.
  - Honor `reduced-motion` (no jarring pop-in animation when reduced motion is enabled).

---

## Acceptance Criteria

1. Opening `/explore` while online automatically populates visible author avatars in **"Tus autores"** within seconds without opening `AuthorDetailModal`.
2. Subsequent visits to `/explore` render cached avatars instantly from `metadataCache` with zero network requests.
3. Authors with no available Wikipedia/Open Library photo are negative-cached for 7 days and never re-fetched on every visit.
4. When `appPreferences.offlineMode()` is `true` (or browser is offline), `prefetchAuthorPhotos()` executes zero `fetch()` calls and still hydrates already-cached avatars from IDB.
5. Leaving `/explore` mid-prefetch aborts all in-flight requests cleanly via `AbortController`.
6. Initials monograms preserve exact `24x24px` circular geometry so chips never shift width (zero CLS) when images load.
7. Unit tests in `author-profile.service.spec.ts` cover concurrency limiting, negative caching, offline gating, abort cancellation, and cache hydration.
