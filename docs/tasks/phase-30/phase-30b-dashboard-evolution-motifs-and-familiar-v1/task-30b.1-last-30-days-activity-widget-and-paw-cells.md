# Task 30B.1: Dashboard Last 30 Days Activity Widget & Feline Paw Heatmap Cells

## Objective

Create a compact **Last 30 Days Reading Activity** widget for the Dashboard (`/`) showing rolling 30-day totals (**pages read**, **total reading time**, **books completed**) alongside a crisp mini-calendar grid that renders neutral accent-opacity squares under `editorial`/`minimal` and **cat-paw micro-SVG cells** under `feline`.

---

## Target Files & Line Pointers

- `src/app/features/dashboard/utils/monthly-activity.utils.ts` (new) & `monthly-activity.utils.spec.ts` (new) — Pure, deterministic helper computing the rolling last 28–35 day grid (aligned by weekday columns Mon–Sun), per-day pages/minutes, 5-level intensity buckets (`0..4`), and 30-day totals (`pages`, `minutes`, `booksCompleted`) using `src/app/core/utils/date-formatter.ts` (zero `new Intl.*` or `toLocaleDateString('sv')` in loops).
- `src/app/features/dashboard/components/monthly-activity-widget/monthly-activity-widget.ts` (new), `monthly-activity-widget.html` (new), `monthly-activity-widget.spec.ts` (new) — Standalone `OnPush` widget receiving `[logs]`, `[books]`, and reading `ThemeService.themePack()` for cell visual style (`square` vs `paw`).
- `src/app/features/dashboard/pages/dashboard-page/dashboard-page.html` (`L59-L152`) & `dashboard-page.ts` — Integrate `<app-monthly-activity-widget>` cleanly into the Dashboard sidebar/main grid with balanced desktop & mobile spacing and a direct link to `/stats`.
- `src/app/core/i18n/domains/` (`dashboard.i18n.ts` & `dashboard.en.i18n.ts`) — Add strictly standard, serious bilingual labels (e.g., `"Actividad del último mes"` / `"Last 30 days activity"`, tooltips, ARIA labels—zero playful text overrides).

---

## Implementation Requirements

1. **Theme-Aware Cell Rendering:**
   - `editorial` & `minimal`: Rounded square cells (`rounded-[4px]` / `rounded-[2px]`) shaded across 5 opacity stops of `var(--accent-primary)` / `var(--surface-subtle)`.
   - `feline`: Clean inline SVG cat-paw glyph inside each day cell, scaling opacity/fill from soft subtle paw (0 pages) through 4 warm accent stops (low → peak reading day), keeping SVG markup lightweight (reuse a single `<defs><symbol id="pawlum-paw-cell">` or lightweight `<path>` with zero runtime layout cost).
2. **Accessibility & Performance:**
   - Each cell exposes an informative `title` / `aria-label` (date + pages + minutes) and weekday column headers (`L M X J V S D` / `M T W T F S S`).
   - Memoize all date formatting via `date-formatter.ts`; compute rolling window in a pure `computed()` with zero side effects.
   - Zero horizontal overflow at `320px–375px` (`grid-cols-7` fits comfortably with fluid cell sizing).
3. **Tests:**
   - Unit tests for `monthly-activity.utils.ts` (empty logs, leap/month boundaries, intensity bucket scaling, books completed within 30-day window).
   - Component tests verifying standard square cells in `editorial`/`minimal` and paw SVG rendering in `feline`, plus `tabular-nums` stats display.

---

## Acceptance Criteria

- Dashboard displays rolling 30-day pages, reading time, completed books, and interactive mini-calendar grid with crisp cat-paw cells exclusively in `feline`.
- `npm run test:file -- src/app/features/dashboard/components/monthly-activity-widget/monthly-activity-widget.spec.ts` and `npm run verify:fast:quiet` pass.
