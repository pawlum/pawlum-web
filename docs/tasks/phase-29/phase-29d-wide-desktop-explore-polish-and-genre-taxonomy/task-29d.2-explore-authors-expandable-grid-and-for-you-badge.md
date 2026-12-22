# Task 29D.2: Explore Expandable Desktop Authors (with Book Counts), Scrollbar Cleanup & Short "For You" Badge

## Objective

Eliminate visible desktop horizontal scrollbars on `/explore` by upgrading **"Your Authors"** (`ExploreSearchBar`) to an expandable desktop wrap/grid with per-author library book counts (matching _For You_ and _New Releases_), cleaning up the _Trending_ genre pill strip, and shortening the **"For You"** author recommendation badge on `ExploreBookCard` so the author name is not repeated twice.

---

## Target Files & Line Pointers

- `src/app/features/explore/pages/explore-page/explore-page.ts` (L62, L144–L146):
  - Increase `MAX_LOCAL_AUTHOR_CHIPS` from `10` to `30` (passing full ranked local authors list to `ExploreSearchBar` so desktop expansion can reveal more authors).
- `src/app/features/explore/components/explore-search-bar/explore-search-bar.ts` (L33–L120) & `.html` (L80–L112):
  - Add `isAuthorsExpanded = signal(false)` and `AUTHORS_PREVIEW_COUNT = 8` (expandable when `localAuthors().length > AUTHORS_PREVIEW_COUNT`).
  - Header row for **"Tus autores"**: show a `"Ver todos"` / `"Mostrar menos"` toggle button (`min-h-11`, `aria-expanded`, `data-testid="explore-authors-toggle"`) on desktop (`hidden md:inline-flex`) when expandable, consistent with _Para ti_ and _Novedades_.
  - Author list container:
    - Mobile (`< md`): `no-scrollbar flex w-full min-w-0 snap-x snap-mandatory gap-2 overflow-x-auto pb-1`.
    - Desktop (`md+`): `md:flex-wrap md:overflow-visible md:pb-0` (zero horizontal scrollbar); when collapsed, hide items with `idx >= AUTHORS_PREVIEW_COUNT` via `[class.md:hidden]="!isAuthorsExpanded() && idx >= authorsPreviewCount"`.
  - Each author chip displays: avatar/monogram slot + author name + subtle **library book count badge** (`author.bookCount`, e.g. `tabular-nums` pill like `3`, with accessible `aria-label` including count) — never a reading-status label.
  - Emit `(authorsExpandedChange)="onAuthorsExpandedChange($event)"` so `ExplorePage` can lazily prefetch portraits for newly revealed authors (wired in Task 29D.3).
- `src/app/features/explore/pages/explore-page/explore-page.html` (L435–L464):
  - Add `no-scrollbar md:flex-wrap md:overflow-visible` to the _Trending_ genre pills container so no ugly scrollbar renders on desktop or mobile.
- `src/app/core/i18n/domains/explore.i18n.ts` (L164–L170) & `src/app/core/i18n/domains/explore.en.i18n.ts`:
  - Update `explore.sections.forYou.reasonAuthor`:
    - `es`: `'Por leer'`
    - `en`: `'From your reads'`
  - Add author book-count accessible label (e.g. `explore.search.authorBooksCountAria`: `'{author} ({count} libros en tu biblioteca)'` / `'{author} ({count} books in your library)'`).
- `src/app/features/explore/components/explore-book-card/explore-book-card.ts` (L51–L59) & `.html` (L42–L48):
  - Ensure `reasonLabel()` renders the concise badge cleanly (`Por leer` for author recommendations; localized root genre for `reasonGenre`) and preserves full context via `[attr.title]` when helpful.

---

## Acceptance Criteria

1. On desktop (`>= 768px`), **"Tus autores"** has zero horizontal scrollbar, shows a clean first row when collapsed, and expands/collapses vertically via **"Ver todos" / "Mostrar menos"**.
2. On mobile (`320px–767px`), **"Tus autores"** scrolls smoothly horizontally with `.no-scrollbar` and zero page overflow.
3. Each author chip displays the author's library book count cleanly (`author.bookCount`), without any reading status badge.
4. _Trending_ genre pills have zero visible scrollbar on both desktop and mobile.
5. Book cards in **"Para ti"** display **`Por leer`** (Spanish) / **`From your reads`** (English) instead of repeating the author's name.
6. Unit/component tests verify expand/collapse behavior, author book count rendering, and shortened `ExploreBookCard` reason labels.
