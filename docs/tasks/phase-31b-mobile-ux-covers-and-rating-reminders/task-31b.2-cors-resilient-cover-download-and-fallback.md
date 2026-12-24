# Task 31B.2 — CORS-Resilient Cover Download & Fallback Across Explore, Background Hydration & Cover Enrichment

## Objective

Eliminate lost covers and silent cover-linking failures when external metadata providers (notably Apple Books `mzstatic.com` and Google Books `books.google.com/books/content`, which commonly omit `totalPages` and block CORS `fetch()`) prevent direct canvas/Blob download:

1. Keep safe `https://` covers immediately visible on Explore quick-add (when not in `offlineMode`).
2. Try local optimization first (and CORS-friendly alternatives such as Open Library if available during enrichment), falling back to the validated remote `https://` URL (already allowed by `isSafeCoverUrl()` and runtime-cached by `ngsw-config.json` `explore-remote-covers`) when CORS blocks `fetch()`.
3. Ensure Cover Enrichment and the Visual Cover Assistant apply the same CORS fallback and surface clear user feedback instead of failing silently.

---

## Target Files & Line Pointers

- `src/app/features/books/services/image-optimizer.service.ts` (`L69-L170`):
  - Keep `optimizeRemoteUrl()` returning `''` on failure (preserving existing contract), and optionally expose a lightweight diagnostic/helper or ensure `fetchRemoteCoverFile()` cleanly distinguishes invalid/unsafe URLs (`!isSafeCoverUrl()`) from CORS/network failures.
- `src/app/features/explore/components/explore-book-preview-modal/explore-book-preview-modal.ts` (`L220-L246`):
  - In `onQuickAdd()`, preserve safe `https://` `current.coverUrl` as `immediateCoverUrl` when `!this.isOfflineEffective()` and `isSafeCoverUrl(rawCoverUrl)` (instead of discarding `https://` URLs up front).
  - `ExploreBackgroundEnrichmentService.enqueueBookHydration()` still runs in the background and upgrades the remote `https://` URL to a locally optimized cover whenever CORS permits.
- `src/app/features/explore/services/explore-background-enrichment.service.ts` (`L45-L130`):
  - In `runHydration()` / `buildMissingFieldsPatch()`:
    - If `remoteCover` fails local optimization (CORS) and `enriched?.coverUrl` is a different safe `https://` URL (e.g. Open Library), attempt optimizing `enrichedCover`.
    - If neither can be locally fetched due to CORS, keep `latest.coverUrl` intact if it already holds `remoteCover`, or patch `patch.coverUrl = remoteCover ?? enrichedCover` (when safe `https://` and `!latest.coverUrl?.trim()`). Never wipe an existing working cover.
- `src/app/features/settings/utils/cover-enrichment-merge.utils.ts` (`L355-L380`, `L420-L535`):
  - In `optimizeCoverIfNeeded()`:
    - Attempt `optimizeRemoteUrl(coverUrl, { minWidth, minHeight })`.
    - If it returns empty/null **and** `isSafeCoverUrl(coverUrl)` and `coverUrl.startsWith('https://')`, return `{ optimizedCover: coverUrl }` as a safe remote fallback (unless explicitly rejected as a tiny placeholder by a known dimension failure — distinguish placeholder dimension rejection from CORS/fetch failure so `1x1` Open Library blanks are still rejected while CORS-blocked Apple/Google covers succeed!).
- `src/app/features/settings/utils/cover-visual-assistant.utils.ts` (`L30-L60`):
  - In `applyAssistantCandidateToBook()`:
    - Try `deps.optimizeRemoteUrl(candidate.coverUrl, { minWidth, minHeight })`.
    - If local optimization fails due to CORS on a safe `https://` URL, fall back to `candidate.coverUrl.trim()` so clicking a visible cover thumbnail in the Visual Cover Assistant actually links the cover instead of silently returning `false`.
- `src/app/features/settings/services/cover-enrichment.service.ts` (`L255-L275`) & `src/app/features/settings/components/cover-enrichment-section/` (or assistant UI):
  - If `selectAssistantCover()` returns `false`, surface a visible translated feedback message/toast rather than failing silently.

---

## Requirements & Guardrails

- Strictly respect `appPreferences.offlineMode()`: **zero** remote `fetch()` or remote cover persistence when `offlineMode()` is `true`.
- Strictly validate every fallback URL with `isSafeCoverUrl()` (`https://` only, never `http://`, `javascript:`, or `svg`).
- Keep `1x1` Open Library placeholder rejection intact (do NOT fall back to a remote URL when `fetch()` succeeded with an image smaller than `MIN_COVER_WIDTH_PX × MIN_COVER_HEIGHT_PX`).
- Add regression unit tests for:
  - `explore-book-preview-modal.spec.ts`: quick-add preserves `https://` cover immediately when online and omits it when `offlineMode` is active; 1-page / no-page books keep their cover.
  - `explore-background-enrichment.service.spec.ts`: CORS failure on `mzstatic.com` / `books.google.com` preserves remote cover instead of leaving `coverUrl` empty; successful Open Library optimization replaces remote URL with local compressed cover.
  - `cover-enrichment-merge.utils.spec.ts` & `cover-visual-assistant.utils.spec.ts`: CORS fetch failure falls back to safe `https://` cover, while undersized placeholder (`< 80x120`) is still rejected.

---

## Verification

- `npm run test:file -- src/app/features/explore/components/explore-book-preview-modal/explore-book-preview-modal.spec.ts`
- `npm run test:file -- src/app/features/explore/services/explore-background-enrichment.service.spec.ts`
- `npm run test:file -- src/app/features/settings/utils/cover-enrichment-merge.utils.spec.ts`
- `npm run test:file -- src/app/features/settings/utils/cover-visual-assistant.utils.spec.ts`
- `npm run test:file -- src/app/features/settings/services/cover-enrichment.service.spec.ts`
- `npm run verify:fast:quiet`
