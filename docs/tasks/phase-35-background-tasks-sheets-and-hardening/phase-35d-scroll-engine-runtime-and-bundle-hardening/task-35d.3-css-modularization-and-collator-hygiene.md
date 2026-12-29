# Task 35D.3 — CSS Modularization (`src/styles.css`), Tailwind Audit & Runtime `Intl.Collator` Hygiene

## Objective

Decompose `src/styles.css` (`687` lines) into cohesive modular stylesheets (`< 200` lines each), purge dead CSS, audit Tailwind v4 output (`218 kB` raw) for avoidable bloat, tighten `angular.json` bundle budgets cleanly, and eliminate all 10 remaining runtime `.localeCompare()` calls in favor of memoized `Intl.Collator` / direct ISO string comparison.

---

## Target Files & Line Pointers

- **CSS Modularization & Cleanup:**
  - `src/styles.css` (`L1-L687`) → split into:
    - `src/styles/base.css` (global `html`/`body`, scrollbar hiding, utility helpers `.no-scrollbar`, `.font-editorial`, `.tabular-nums`, `.setting-search-highlight`, `.page-enter`)
    - `src/styles/forms.css` (`.field-label`, `.field-input`, `.field-textarea`, `.field-select`, `.select-wrap`, `.cover-dropzone*`, `.cover-file-*`, `.series-fields*`)
    - `src/styles/modals.css` (`.modal-backdrop*`, `.modal-panel`, `.modal-scroll-area`, `.dock-popover-*`, `.global-toast-card`, view-transition & modal/popover keyframes)
    - `src/styles/cards.css` (`.card-lift`, `.book-cover-frame`, `.catalog-card-contain`, `.catalog-row-contain`, `.saga-card-contain`, `.book-tint-card*`, `.book-tint-row*`, `.book-tint-hero*`, `html.pawlum-scrolling` rules)
    - `src/styles/motion.css` (all `@media (prefers-reduced-motion: reduce)` and `[data-reduced-motion='reduce']` overrides in one canonical SSOT file!)
  - `src/app/features/books/pages/books-page/books-page.css` (`L1-L59` — purge unused `.theme-icon-enter` and orphaned `.book-card-item` rules that belong inside card components or are dead; check if `books-page.css` can be removed or reduced to `:host { display: block; }`)
  - `angular.json` (`L65-L78` — verify `initial` budget warning `850kB` / error `950kB` passes with 0 warnings)
- **Runtime `.localeCompare()` Elimination (10 call sites):**
  - `src/app/features/books/components/modals/book-read-history-section/book-read-history-section.ts` (`L40` — ISO `YYYY-MM-DD` date string: use direct `<`/`>` comparison!)
  - `src/app/features/books/components/modals/custom-shelves-modal/custom-shelves-modal.ts` (`L145` — use `getLocaleCollator(this.i18n.intlLocale()).compare(...)`)
  - `src/app/features/analytics/utils/analytics-records.utils.ts` (`L84` — `a.id < b.id ? -1 : a.id > b.id ? 1 : 0`)
  - `src/app/features/analytics/utils/analytics-distributions.utils.ts` (`L419`, `L422` — deterministic ID tie-breaker without `.localeCompare`)
  - `src/app/features/analytics/utils/analytics-spending.utils.ts` (`L188` — ASCII ISO currency code `a.currency < b.currency ? -1 : ...`)
  - `src/app/features/series/utils/series-metadata-providers.utils.ts` (`L152` — use `getLocaleCollator()`)
  - `src/app/features/reader/utils/reader-progress.utils.ts` (`L61`, `L94` — ISO timestamps: use direct `<`/`>` comparison!)
  - `src/app/features/explore/utils/explore-saga-providers.utils.ts` (`L315` — use `getLocaleCollator()`)

---

## Implementation Plan

### 1. Modularize `src/styles.css` (`687` → `< 60` Lines)

- Keep `src/styles.css` strictly as the Tailwind v4 entry + `@import` manifest + `@custom-variant dark` + `@theme` block (~55 lines).
- Move each responsibility into `src/styles/{base,forms,modals,cards,motion}.css` preserving exact CSS cascade order (`@layer base`, `@layer components`, unlayered utilities, and `motion.css` imported LAST so reduced-motion rules always win).
- Keep `@source not '../tests';` and add `@source not '../docs';` and `@source not '../scripts';` if Tailwind v4 is scanning them (verify CSS byte reduction in `dist/pawlum/browser/styles-*.css`!).

### 2. Purge Dead CSS & Audit Tailwind Output

- Inspect `books-page.css`: `.theme-icon-enter` is not referenced anywhere in `books-page.html` (and `.book-card-item` lives inside `book-detailed-card`, isolated by Angular ViewEncapsulation!). Delete dead rules cleanly.
- Inspect `dist/pawlum/browser/styles-*.css` after adding `@source not '../docs';` and `@source not '../scripts';` and verify zero visual regressions.
- Check if any duplicate `:root` / reduced-motion blocks can be deduplicated cleanly without changing specificity.

### 3. Replace All 10 `.localeCompare()` Calls with Memoized Helpers

- For ISO timestamps (`YYYY-MM-DD` / ISO-8601) and ASCII IDs/currency codes, use a tiny pure helper `compareLexicographic(a: string, b: string): number` (exported from `src/app/core/utils/date-formatter.ts`) — $O(1)$ zero-ICU overhead!
- For user-facing titles/shelves, route through `getLocaleCollator(locale)` from `src/app/core/utils/date-formatter.ts`.
- Verify `grep -rn "\.localeCompare(" src/app/ --include="*.ts" | grep -v "spec.ts"` returns **0 matches**!

### 4. Tighten `angular.json` Bundle Budget

- Use the production build command in the phase gate and verify the visible output reports a raw `Initial total` below `850 kB` and zero warnings.
- Tighten `maximumError` from `1050kB` → `950kB` so regressions are caught early.

---

## Verification

- Run `npm run verify:quiet` and record the bundle check from the separate production build.
- Run `grep -rn "\.localeCompare(" src/app/ --include="*.ts" | grep -v "spec.ts"` → 0 matches.
- Verify `wc -l src/styles.css src/styles/*.css` → every file `< 300` lines.
