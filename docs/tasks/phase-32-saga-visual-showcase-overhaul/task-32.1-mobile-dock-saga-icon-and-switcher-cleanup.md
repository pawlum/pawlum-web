# Task 32.1 — Mobile Dock Dedicated Saga Icon & Header Switcher Cleanup

## Objective

Promote **Sagas (`/series`)** to a first-class icon inside the mobile `BottomNavComponent` dock, remove the duplicate Sagas link from the mobile overflow menu, and remove the now-redundant mobile `Books | Sagas` segmented header switcher from `/books` and `/series` to reclaim vertical space on mobile viewports.

---

## Target Files

- `src/app/core/components/bottom-nav/bottom-nav.html`
- `src/app/core/components/bottom-nav/bottom-nav.css`
- `src/app/core/components/bottom-nav/bottom-nav.spec.ts`
- `src/app/features/books/pages/books-page/books-page.html`
- `src/app/features/books/pages/books-page/books-page.spec.ts`
- `src/app/features/series/pages/series-page/series-page.html`
- `src/app/features/series/pages/series-page/series-page.spec.ts`

---

## Implementation Requirements

1. **Mobile Dock (`/series` Icon):**
   - In `bottom-nav.html`, add a dedicated `<a routerLink="/series">` item inside `[data-testid="mobile-dock-row"]` right after `/books`:
     - Order: `Home (/)` → `Books (/books)` → `Series (/series)` → `Stats (/stats)` → `Explore (/explore)` → `BrandLogo (More menu)`.
     - Use `[lucideIcon]="Series"` (`LucideLayers`, consistent with desktop `SidebarComponent`), `size="20"`, `stroke-width="2"`, `min-h-[44px] min-w-[44px]`, `aria-label` / `title` bound to `i18n.t().nav.series`, and `sr-only` label.
     - Add `data-testid="mobile-dock-series-link"` for reliable testing.
   - Remove the duplicate `<a routerLink="/series">` entry from `[data-mobile-menu-root]` overflow popover in `bottom-nav.html`.
2. **Overflow & Flanked Undo/Redo Safety (`320px–412px`):**
   - Verify 6 dock items (`6 × 44px + gaps + padding ≈ 288px`) fit inside `320px` with `0px` horizontal overflow and `>= 44×44px` touch targets.
   - Update `bottom-nav.css`:
     - When `.dock-flanked` is active (`showUndoRedo()`), lift `.dock-flank-btn` above (when `bottom`) or below (when `top`) the dock at `@media (max-width: 409px)` (upgrading the previous `359px` breakpoint so 6 dock items + 2 flank buttons never collide or overflow at `360px–409px`).
     - Keep symmetric left/right flanking on `>= 410px` (e.g. Pixel 10 `412px` and tablets `< 768px`) with zero horizontal overflow.
3. **Remove Redundant Mobile Header Switcher:**
   - Remove the `md:hidden` `Books | Sagas` segmented `<nav>` block from both `books-page.html` and `series-page.html`.
   - Ensure header spacing on mobile (`320px–767px`) stays clean and balanced.
4. **Tests:**
   - Update/add unit & component tests in `bottom-nav.spec.ts` asserting `/series` is directly in `[data-testid="mobile-dock-row"]` and no longer duplicated inside the overflow menu.
   - Update/add assertions in `books-page.spec.ts` and `series-page.spec.ts` verifying the redundant mobile switcher is absent while headers remain accessible.

---

## Acceptance Criteria

- Mobile dock renders 6 items including Sagas (`LucideLayers`) with `>= 44×44px` hit targets and zero horizontal overflow down to `320px` (both with and without Undo/Redo active).
- Mobile overflow popover no longer duplicates Sagas.
- `/books` and `/series` no longer render the redundant mobile `Books | Sagas` segmented header bar.
- `npm run test:file -- src/app/core/components/bottom-nav/bottom-nav.spec.ts` and touched page specs pass; `npm run verify:fast:quiet` passes.
