# Task 29B.4: `/explore` Page — Free Book/Author Search, Author View & Discovery Carousels

## Goal

Build the `/explore` page (`ExplorePageComponent`) with a minimalist editorial layout featuring: a debounced free search bar (Books & Authors) with instant local author shortcuts, language/genre filter pills, an inline Author bibliography drawer/section, and 3 discovery sections (**For You**, **New Releases**, and **Trending Top 10 → Top 50**).

## Target Files & Line Pointers

- `src/app/features/explore/pages/explore-page/explore-page.ts` (new, `< 400` lines, `OnPush`)
- `src/app/features/explore/pages/explore-page/explore-page.html`
- `src/app/features/explore/components/explore-book-card/explore-book-card.ts` & `.html` (new)
- `src/app/features/explore/components/explore-search-bar/explore-search-bar.ts` & `.html` (new)
- `src/app/features/explore/components/explore-author-panel/explore-author-panel.ts` & `.html` (new)
- `src/app/features/explore/pages/explore-page/explore-page.spec.ts`

## Requirements

1. **Free Search Bar (Books & Authors):**
   - `120ms`–`250ms` debounced search input with proper `id`/`name`, mode toggle (`All` / `Books` / `Authors`), and clear button.
   - Instant **Your Authors** quick-chips below the search bar (populated from the local author cache in Task 29B.3) so users can tap a favorite author and immediately browse their works.
   - Reuses `BookMetadataService` progressive search for book queries and `ExploreDiscoveryService` for author bibliographies.
2. **Discovery Sections (Visible when Search is Empty):**
   - **Header Controls:** Language scope selector (`Mi idioma` / `Español` / `English` / `Global`), manual **Refresh** button with last-updated timestamp, and quick link to `/settings` Explore preferences.
   - **For You (Personalized Local Picks):** Rendered when `exploreRecommendationsEnabled()` is `true` and profile has signals; displays transparent reason badge per card.
   - **New Releases:** Horizontal responsive grid/strip of recent publications.
   - **Trending (Top 10 → Top 50):** Displays numbered ranks `#1`..`#10` by default with a 1-click **"Expand to Top 50"** (`Ver Top 50`) toggle button and optional genre filter pills.
3. **Live Library Status Awareness:**
   - Every `ExploreBookCardComponent` checks against `BooksService.books()` (pre-indexed `Set`/lookup map in `computed()`) and displays a subtle status badge (`In library · Reading`, `Completed`, `Discarded`, etc.) if already owned.
   - Use `loading="lazy" decoding="async"` on all cover `<img>` elements and `content-visibility: auto` on expanded Top 50 lists.

## Acceptance Criteria

- [x] Users can search any book or author purely to inspect metadata without opening the Add Book form.
- [x] Top 10 expands smoothly to Top 50 without frame drops or horizontal overflow (`320px–1280px`).
- [x] Tapping an author opens `ExploreAuthorPanelComponent` listing their works with library ownership badges.
- [x] All controls honor `min-h-[44px]` touch targets, `id`/`name` form a11y, and `reducedMotion`.
