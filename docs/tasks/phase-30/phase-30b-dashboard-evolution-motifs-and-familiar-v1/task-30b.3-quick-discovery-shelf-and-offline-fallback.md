# Task 30B.3: Dashboard Quick Discovery Shelf (Theme-Aware & Offline-Safe)

## Objective

Add a full-width **Quick Discovery Shelf** at the bottom of the Dashboard (`/`) showcasing 4–5 books standing on a visual shelf with clean cover presentation, title/author/page count, and a 1-click `+ Save` action—styled as an architectural minimalist shelf in `editorial`/`minimal` and a warm wood shelf with light SVG bookend accents (plant/small book, zero extra cats) in `feline`, with graceful offline/TBR fallback.

---

## Target Files & Line Pointers

- `src/app/features/dashboard/components/discovery-shelf-widget/discovery-shelf-widget.ts` (new), `discovery-shelf-widget.html` (new), `discovery-shelf-widget.spec.ts` (new) — Standalone `OnPush` widget consuming `LocalRecommendationsProvider`, `BooksService`, `AppPreferencesService`, and `ThemeService`.
- `src/app/features/dashboard/pages/dashboard-page/dashboard-page.html` (`L148-L160`) & `dashboard-page.ts` — Render `<app-discovery-shelf-widget>` inside an `@defer (on viewport)` block at the bottom of the Dashboard when `showDashboardDiscoveryShelf()` is enabled, wiring quick preview (`ExploreBookPreviewModal` or `BookDetailModal` for TBR fallback) and 1-click save to library.
- `src/app/core/models/app-preferences.model.ts`, `src/app/core/schemas/app-preferences.schema.ts`, `src/app/core/services/app-preferences.service.ts` — Add `showDashboardDiscoveryShelf: boolean` (default `true`, Zod-validated).
- `src/app/features/settings/components/settings-preferences-section/` & `settings-search-entries-core.ts` & `src/app/core/i18n/domains/` — Expose Dashboard Discovery Shelf visibility toggle in `/settings` (Rule 11) with bilingual `es`/`en` strings and search entry.

---

## Implementation Requirements

1. **Zero Extra Network Noise & Strict `offlineMode` Compliance:**
   - When `offlineMode()` is `false` and `exploreRecommendationsEnabled()` is `true`, read cached personalized/trending recommendations from `LocalRecommendationsProvider` (and only fetch lightweight recommendations lazily on viewport without blocking initial Dashboard paint).
   - When `offlineMode()` is `true`, `exploreRecommendationsEnabled()` is `false`, or cached discovery recommendations are empty, seamlessly switch the shelf to **"En tu estantería pendiente"** / **"Next up on your shelf"** displaying up to 5 `pending` books from the user's own library (with a 1-click **"Empezar"** / **"Start reading"** action instead of `+ Save`).
   - Always include a subtle `"Explorar más →"` link to `/explore`.
2. **Theme-Aware Visual Shelf:**
   - **Structure (shared across all themes):** Desktop 4–5 column shelf row; mobile (`< 768px`) horizontal `snap-x snap-mandatory overflow-x-auto` carousel with `min-w-0` containment and zero page-level overflow.
   - **`editorial` & `minimal`:** Clean horizontal hairline ledge (`border-b`) with crisp cover framing (`book-cover-frame`), subtle shadow beneath covers, zero ornamental props.
   - **`feline`:** Warm wooden plank shelf surface (`--shelf-wood-top`, `--shelf-wood-edge` tokens in `feline.theme.css`) + 2 light, `aria-hidden="true"` decorative corner SVGs (small potted plant & tilted mini-books—strictly **no** extra cat illustrations on the shelf).
3. **Tests:**
   - Unit/component tests covering online recommendation rendering + 1-click `+ Save`, `offlineMode: true` local TBR fallback (zero `fetch()`), `feline` vs `editorial`/`minimal` shelf markup, `showDashboardDiscoveryShelf: false` hiding, and keyboard accessibility.

---

## Acceptance Criteria

- Bottom of Dashboard renders a clean, responsive book shelf that adapts visually to the active theme pack, saves discovered books in 1 click, falls back cleanly to local TBR when offline, and can be toggled off in `/settings`.
- `npm run test:file -- src/app/features/dashboard/components/discovery-shelf-widget/discovery-shelf-widget.spec.ts` and `npm run verify:fast:quiet` pass.
