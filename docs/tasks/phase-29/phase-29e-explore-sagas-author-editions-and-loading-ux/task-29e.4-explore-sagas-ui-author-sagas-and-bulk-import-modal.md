# Task 29E.4: Explore Sagas Section, Search Mode, Author Sagas & Bulk Import Preview Modal

## Goal

Deliver the complete Sagas discovery and 1-click bulk import UI across `/explore` and `AuthorDetailModal`, including a dedicated Sagas search mode, Recommended Sagas section, Author Sagas strip, and lazy `@defer` Saga Preview & Bulk Import modal.

## Target Files & Line Pointers

- `src/app/core/icons/lucide-icons.ts` (register `LucideLayers` / `LucideCheckSquare` / `LucideSquare` if not already exported)
- `src/app/features/explore/components/explore-saga-card/explore-saga-card.ts` & `.html` (NEW — compact editorial saga card with fanned/stacked cover collage, volume count pill, publication status, local ownership progress badge, and 1-click preview/import trigger)
- `src/app/features/explore/components/explore-saga-preview-modal/explore-saga-preview-modal.ts` & `.html` & `.spec.ts` (NEW — `@defer` modal with saga overview, ordered volume checklist, local-library ownership/link badges, Select All / Deselect All, initial status picker defaulting to `pending`, and 1-click atomic import button + toast with `/series` link)
- `src/app/features/explore/components/explore-search-bar/explore-search-bar.ts` & `.html` (add `'sagas'` to mode selector pills: `Todo | Libros | Autores | Sagas`, keeping mobile wrap/overflow safe down to `320px`)
- `src/app/features/explore/pages/explore-page/explore-page.ts` & `.html` (wire Sagas search results in `'all'` and `'sagas'` modes, add **"Sagas recomendadas"** / **"Recommended Sagas"** section with expandable grid, and `@defer` `<app-explore-saga-preview-modal>`)
- `src/app/features/explore/components/author-detail-modal/author-detail-modal.ts` & `.html` (add dedicated **"Sagas"** section above bibliography using `ExploreSagaService.loadAuthorSagas()`, opening `<app-explore-saga-preview-modal>` inline)
- `src/app/features/settings/services/data-portability.service.ts` / `explore-discovery.service.ts` (wire `exploreSagaService.clearSessionCache()` into cache clear / factory reset paths)

## Implementation Requirements

1. **Explore Saga Card (`<app-explore-saga-card>`):**
   - Standalone `OnPush`, WCAG AA contrast, `>= 44x44px` interactive targets.
   - Displays a mini cover stack/collage (up to 3 book covers with `loading="lazy" decoding="async"`, or a crisp editorial monogram/layers placeholder when no cover is cached).
   - Displays saga title, primary author, volume count pill (e.g. `4 libros`), optional publication status pill (`En curso` / `Completa`), optional recommendation reason badge, and local ownership badge (e.g. `2/4 en tu biblioteca` or `Completa en biblioteca`).
   - Clicking the card opens `<app-explore-saga-preview-modal>`.
2. **Explore Search Bar & `/explore` Page Integration:**
   - Add `'sagas'` to `ExploreSearchBar` mode group (`grid-cols-2 sm:inline-flex` on narrow `< 380px` mobile screens so all 4 pills stay `>= 44px` tall with zero horizontal overflow).
   - When `isSearchActive()`:
     - In `'sagas'` mode: run `exploreSagaService.searchSagas()` with `AbortController` and render a dedicated Sagas results grid + loading spinner + empty state.
     - In `'all'` mode: run book search AND saga search in parallel so matching Local Authors, Sagas, and Books all appear cleanly under their respective headings.
   - When browsing feeds (`!isSearchActive()`):
     - Add a **"Sagas recomendadas"** / **"Recommended Sagas"** section (`data-testid="explore-sagas-section"`) positioned alongside _For You_ / _New Releases_ / _Trending_, with desktop `@container` grid, mobile `.no-scrollbar` snap carousel, and **"Ver todas" / "Mostrar menos"** toggle.
3. **Author Modal Sagas Section (`AuthorDetailModal`):**
   - Fetch author sagas in parallel with `loadAuthorProfile()` (using `wikidataId` when resolved, aborting on modal close/author change).
   - Render a clean **"Sagas"** section (`data-testid="author-sagas-section"`) between local books and the bibliography whenever `authorSagas().length > 0` (with a compact inline spinner while loading sagas).
   - Clicking any saga card opens `<app-explore-saga-preview-modal>` directly on top of the author modal (with Escape closing the saga modal first before closing the author modal).
4. **Bulk Import Preview Modal (`<app-explore-saga-preview-modal>`):**
   - Accessible dialog (`role="dialog"`, `aria-modal="true"`, `host` Escape, `viewChild()` initial focus on Close button, `UiStateService` scroll-lock, `100dvh` safe).
   - Triggers `exploreSagaService.hydrateSagaVolumes()` on open (showing subtle per-row cover/metadata enrichment without blocking immediate interaction).
   - Ordered volume list (`#1`, `#2`, …):
     - Each row has an explicit `id`/`name` checkbox (`AGENTS.md` Section 6 Form A11y guardrail), mini cover thumbnail, volume number pill, title, year, and status badge:
       - Already in library & linked to saga → disabled checked state + `"Ya en saga"`.
       - Already in library & unlinked → checked by default + `"En biblioteca · se vinculará"`.
       - Not in library → checked by default + `"Nuevo"`.
   - Footer controls:
     - Select all / Deselect all button.
     - Compact initial status selector for newly added books (`Pendiente de leer` default, or `Completado`), using `<app-ui-select>` or accessible segmented toggle.
     - Primary CTA: **"Añadir saga y {count} libros"** (or **"Vincular {count} libros a la saga"** if all selected are already owned), disabled while importing or when 0 volumes are actionable.
   - On success: closes modal, shows confirmation toast (`"Saga «{title}» añadida con {added} libros"`), and offers a direct action/navigation link to `/series`.

## Verification

- `npm run test:file -- src/app/features/explore/components/explore-saga-preview-modal/explore-saga-preview-modal.spec.ts`
- `npm run test:file -- src/app/features/explore/components/author-detail-modal/author-detail-modal.spec.ts`
- `npm run test:file -- src/app/features/explore/pages/explore-page/explore-page.spec.ts`
- `npm run verify:fast:quiet`
