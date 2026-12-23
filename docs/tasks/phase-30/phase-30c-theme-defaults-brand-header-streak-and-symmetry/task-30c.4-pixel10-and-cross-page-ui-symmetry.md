# Task 30C.4: Pixel 10 (`412px`) & Cross-Page UI Symmetry Polish (Dashboard, `/stats`, `/about`, `/explore`)

## Objective

Eliminate orphan-wrapped buttons and label/button collisions across mobile (`320px–412px`, including Pixel 10), narrow tablet (`~750px`), and desktop viewports in `CurrentlyReadingHero`, `QuoteRecallWidget`, `/stats` `AnalyticsHeader`, `/about` Hero card, and `/explore` Controls bar.

---

## Target Files & Line Pointers

- `src/app/features/dashboard/components/currently-reading-hero/currently-reading-hero.html` (`L332-L380`) — Fast inline page update bar (`Página actual` + numeric input + `Actualizar` button).
- `src/app/features/dashboard/components/quote-recall-widget/quote-recall-widget.html` (`L131-L163`) — Footer action button bar (`Abrir libro`, optional `Leer en lector`, `Compartir tarjeta`).
- `src/app/features/analytics/components/layout/analytics-header/analytics-header.html` (`L2-L62`) — Title/subtitle + 3-button action cluster (`Historial`, `Tarjeta de lectura`, `Personalizar`).
- `src/app/features/about/pages/about-page/about-page.html` (`L33-L62`) — First hero card tech stack pills + `Instalar Pawlum` CTA button.
- `src/app/features/explore/pages/explore-page/explore-page.html` (`L25-L77`) — Language scope segmented control (`Español`, `Inglés`, `Global`) + `Actualizar` + `Ajustes` buttons.
- Component specs:
  - `currently-reading-hero.spec.ts`
  - `quote-recall-widget.spec.ts`
  - `analytics-header.spec.ts`
  - `about-page.spec.ts`
  - `explore-page.spec.ts`

---

## Implementation Requirements

Load `.agents/skills/responsive-mobile-design/SKILL.md` for touch-target (`>= 44x44px`) and zero-overflow constraints before editing.

1. **Currently Reading Hero (`currently-reading-hero.html` `L332-L380`):**
   - Keep label (`Página actual:`), numeric input, and `Actualizar` button on a **single symmetrical horizontal row** across `>= 360px` (including Pixel 10 `412px`) using a compact `flex-nowrap` / CSS grid layout (e.g., `grid grid-cols-[auto_minmax(4.25rem,5.5rem)_1fr]` or `flex items-center gap-2` with `whitespace-nowrap`, compact horizontal padding `px-3`, and `w-20 min-w-0` input), never letting `Actualizar` drop alone onto line 2.
   - Only on ultra-narrow `< 360px` (`320px`), fall back cleanly to a symmetrical 2-row layout (label on row 1, full-width input + `Actualizar` split symmetrically on row 2) so zero overflow occurs at `320px`.
2. **Quote Recall Widget (`quote-recall-widget.html` `L131-L163`):**
   - Replace `flex flex-wrap items-center gap-2` with a symmetrical grid/flex layout:
     - When 2 buttons are visible (`Abrir libro` + `Compartir tarjeta`): `grid grid-cols-2 gap-2 sm:flex sm:flex-wrap` (equal 50/50 width on mobile).
     - When 3 buttons are visible (`Abrir libro` + `Leer en lector` + `Compartir tarjeta`): symmetrical layout on mobile (either `grid-cols-2` where primary `Compartir tarjeta` spans `col-span-2` cleanly, or `grid-cols-3` if compact labels fit without clipping at `375px–412px` — prefer `grid-cols-2` with full-width primary CTA `col-span-2` on `< sm:` and equal single row on `sm:grid-cols-3` / `sm:flex` so zero orphan half-width button ever appears!).
3. **`/stats` Analytics Header (`analytics-header.html` `L2-L62`):**
   - Raise the horizontal header switch from `sm:` (`640px`) to `min-[780px]:` (updating `sm:flex-row`, `sm:items-center`, `sm:justify-between`, `sm:shrink-0`, `sm:flex-nowrap`, `sm:flex-initial`, `sm:min-h-10`, `sm:text-sm` to `min-[780px]:...`).
   - Below `780px`, render the 3 action buttons in a symmetrical full-width row/grid (`grid grid-cols-3` or equal-width `flex-1` with clean wrap protection) so they never crowd or collide with the subtitle at `~750px`.
4. **`/about` Hero Card (`about-page.html` `L33-L62`):**
   - Structure the tech pills (`techPills`) in a balanced responsive grid/flex strip (`grid grid-cols-2 gap-2 sm:grid-cols-3 md:flex md:flex-wrap` with centered pill text and full cell fill on mobile) and make the `Instalar Pawlum` button `w-full md:w-auto` so the entire bottom strip spans full width symmetrically.
5. **`/explore` Controls Bar (`explore-page.html` `L25-L77`):**
   - Make the controls container `w-full md:w-auto` with the language segmented control (`Español`, `Inglés`, `Global`) using `grid w-full grid-cols-3 gap-1 sm:w-auto` (equal-width segments) and the action pair (`Actualizar` + `Ajustes`) filling the full row symmetrically on mobile (`flex w-full items-center gap-2 sm:w-auto`, with `Actualizar` `flex-1 sm:flex-initial` and `Ajustes` fixed `min-w-11 shrink-0`).
6. **Tests:**
   - Add/update component regression tests for all 5 components asserting the symmetrical container classes, `min-h-[44px]`/`min-h-11` touch targets, and `min-[780px]:` breakpoint in `AnalyticsHeaderComponent`.

---

## Acceptance Criteria

- Zero orphan-wrapped buttons on `320px`, `375px`, and `412px` (Pixel 10) across `CurrentlyReadingHero`, `QuoteRecallWidget`, `/about`, and `/explore`.
- `/stats` header stacks cleanly below `780px` with zero button/subtitle collision at `750px`.
- Zero horizontal overflow (`scrollWidth <= innerWidth`) across all 5 views.
- `npm run test:file` on all 5 specs and `npm run verify:fast:quiet` pass.
