# Task 29C.3: Explore Expandable Grid/Mobile Carousel, Settings Section Anchor, CoverPicker Fix & Preview Modal Symmetry

## Goal

Refine the `/explore` layout and modal ergonomics across desktop and mobile: replace desktop horizontal scrollbars with a clean 5-book preview grid + vertical **"Ver todos"** expansion (while keeping mobile `.no-scrollbar` horizontal carousels + **"Ver todos"**), point the `/explore` gear icon directly to **Catálogo y lectura → Explorar y Descubrimiento**, fix the right-margin overflow of the Remove button in `CoverPickerComponent`, and make the 4 quick-add buttons in `ExploreBookPreviewModal` cleanly symmetric.

## Target Files & Line Pointers

- `src/app/features/explore/pages/explore-page/explore-page.{ts,html}` (lines 68–76: Settings link; lines 233–316: **For You** & **New Releases** desktop 5-book grid / mobile `.no-scrollbar` carousel + expand/collapse signals)
- `src/app/features/settings/pages/settings-page/settings-page.ts` (read optional `?section=` query param to scroll smoothly & temporarily highlight target card, reusing `SETTING_HIGHLIGHT_DURATION_MS`)
- `src/app/features/settings/components/settings-catalog-reading-section/settings-catalog-reading-section.html` (lines 850–910: add `id="settings-explore-discovery"` anchor on the Explore & Discovery card)
- `src/app/features/books/components/form/cover-picker/cover-picker.html` (lines 93–120: move Remove button cleanly below the cover preview thumbnail)
- `src/app/features/explore/components/explore-book-preview-modal/explore-book-preview-modal.html` (lines 257–317: symmetric `grid grid-cols-2 sm:grid-cols-4 gap-2` for the 4 quick-add status buttons)

## Requirements

1. **Explore "For You" & "New Releases" Hybrid Responsive Layout:**
   - **Mobile (`< 768px`, collapsed default):** Horizontal snap carousel with `.no-scrollbar` (zero visible scrollbar track) + **"Ver todos"** button in the section header when `items.length > 5`.
   - **Desktop (`>= 768px`, collapsed default):** Clean 5-column static grid (`md:grid-cols-5`) showing the first 5 books with zero horizontal scroll + **"Ver todos"** button in the section header.
   - **Expanded state (mobile & desktop):** Clicking **"Ver todos"** expands vertically into a full responsive grid (`grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5`) with **"Mostrar menos"** toggle to collapse back.
2. **Direct `/settings` Deep-Link to Explore & Discovery:**
   - Update the gear link in `explore-page.html` from `[queryParams]="{ tab: 'metadata' }"` to `[queryParams]="{ tab: 'catalog', section: 'explore' }"`.
   - Add `id="settings-explore-discovery"` to the Explore & Discovery section card in `settings-catalog-reading-section.html`.
   - In `SettingsPage`, handle `?section=explore` (and general `?section=<id>`) after tab render: scroll the target element into view (`behavior: reducedMotion ? 'auto' : 'smooth'`, `block: 'center'`) and apply the existing brief accent highlight ring.
3. **Fix Cover Preview Remove Button Overflow (`CoverPickerComponent`):**
   - In `cover-picker.html`, keep the `"Vista previa"` label above the thumbnail and relocate the Remove button **below** the cover thumbnail as a centered/full-width `min-h-11` tonal rose button (`w-full max-w-44 mx-auto mt-2.5`) so it never clips or overflows the right edge on any viewport or modal column width.
4. **Symmetric 4-Button Quick-Add Bar (`ExploreBookPreviewModal`):**
   - Replace the wrapping `flex-wrap` pill row in `explore-book-preview-modal.html` with a stacked caption (`text-xs font-medium text-ink-muted`) above a symmetric `grid grid-cols-2 sm:grid-cols-4 gap-2` of equal-width `min-h-11` tonal buttons (`Pendiente`, `Leyendo`, `Completado`, `Descartado`), matching the symmetric footer button pattern established in Phase 29A.

## Acceptance Criteria

- [ ] Desktop `/explore` shows 5-book grids for **For You** and **New Releases** with zero horizontal scrollbar and expands vertically via **"Ver todos"**.
- [ ] Mobile `/explore` uses `.no-scrollbar` horizontal carousels when collapsed and expands vertically via **"Ver todos"**.
- [ ] Clicking the Settings icon in `/explore` navigates to `/settings?tab=catalog&section=explore` and scrolls directly to **Explorar y Descubrimiento**.
- [ ] In `BookCreateModal` / `BookEditModal`, the cover Remove button sits cleanly below the cover preview with zero right-margin overflow down to `320px`.
- [ ] `ExploreBookPreviewModal` renders 4 equal-width symmetric quick-add status buttons (`2×2` mobile, `4×1` desktop, all `>= 44px` height).
- [ ] Component specs for `ExplorePage`, `CoverPickerComponent`, `ExploreBookPreviewModal`, and `SettingsPage` pass.
