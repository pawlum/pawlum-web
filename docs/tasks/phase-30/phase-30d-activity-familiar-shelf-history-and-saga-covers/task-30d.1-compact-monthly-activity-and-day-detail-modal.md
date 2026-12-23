# Task 30D.1: Compact Dashboard 30-Day Activity Grid, Clickable Day-Detail Modal & Compact `/stats` Drilldown

## Objective

Shrink `MonthlyActivityWidgetComponent`'s 30-day calendar cells to crisp, compact dimensions so they never balloon on wide screens, make every in-window day clickable to inspect that day's logged sessions and pages in a compact modal, and make `/stats` `AnalyticsDrilldownModalComponent` compact when inspecting a single day (`kind === 'date'`).

---

## Target Files & Line Pointers

- `src/app/features/dashboard/components/monthly-activity-widget/monthly-activity-widget.ts` & `monthly-activity-widget.html` (`L78-L148`) — Constrain grid width (`max-w-[264px] mx-auto`), size cells compactly (`h-7 w-7`), and convert in-window cells to `<button type="button">` emitting `daySelected = output<string>()` (`dateIso`).
- `src/app/shared/components/day-activity-modal/` (new: `day-activity-modal.ts`, `day-activity-modal.html`, `day-activity-modal.spec.ts`) — Compact `@defer`-ready modal (`max-w-md`) displaying a selected day's formatted date, total pages read, total minutes (if any), and list of books/sessions read that day (with clickable book rows emitting `bookSelected(bookId)`), plus a clean empty state when 0 pages were logged.
- `src/app/features/dashboard/pages/dashboard-page/dashboard-page.ts` & `dashboard-page.html` (`L73-L78` + `@defer` modal slot) — Track `selectedActivityDate = signal<string | null>(null)`, handle `(daySelected)` from `<app-monthly-activity-widget>`, and render `@defer (when selectedActivityDate()) { <app-day-activity-modal ... /> }`.
- `src/app/features/analytics/components/modals/analytics-drilldown-modal/analytics-drilldown-modal.html` (`L11-L65`) — Apply compact width/padding (`max-w-md`, `px-4 py-3`, `p-4`) when `filter().kind === 'date'` while preserving `max-w-2xl` for wider drilldown categories (`month`, `genre`, `author`, etc.).
- `src/app/core/i18n/domains/dashboard/` (`es` & `en`) — Add bilingual copy for the day-detail modal header, empty-day message, pages/minutes summary, and close button aria.

---

## Implementation Requirements

1. **Compact 30-Day Grid (`MonthlyActivityWidgetComponent`):**
   - Wrap the Mon–Sun header + 7-column grid inside `<div class="mx-auto mt-3 w-full max-w-[252px]">` with `grid-cols-7 gap-1` and fixed compact cells (`h-7 w-7 mx-auto` or `aspect-square max-h-7 max-w-7`) so cells stay ~26–28px across every viewport instead of stretching to 50–70px squares.
   - Convert in-window cells (`@if (cell.inWindow)`) from `<div>` to accessible `<button type="button" (click)="daySelected.emit(cell.dateIso)">` with `cursor-pointer`, hover ring, `focus-visible:ring-2 focus-visible:ring-accent`, `data-activity-date`, and descriptive `aria-label` (date + pages read).
2. **Compact Dashboard Day-Detail Modal (`@shared/components/day-activity-modal/`):**
   - Placed in `@shared/` (so `@features/dashboard` never imports `@features/analytics`).
   - Inputs: `dateIso = input.required<string>()`, `logs = input.required<ReadingLog[]>()`, `books = input.required<Book[]>()`.
   - Outputs: `closed = output<void>()`, `bookSelected = output<string>()`.
   - Panel styling: `max-w-md` (`448px`), compact header (`px-4 py-3`) and body (`p-4`), `max-h-[85dvh] overflow-y-auto`.
   - Compute filtered logs for `dateIso` (using `formatDateIso` / `date-formatter.ts` — never `new Intl.*` inside templates), aggregate total pages + total minutes, group or list sessions with cover (`ResolveCoverPipe`), book title, pages badge, optional minutes/notes, and clickable row emitting `bookSelected(book.id)` (which closes the day modal and opens the book detail modal in Dashboard).
   - Full modal a11y: `role="dialog"`, `aria-modal="true"`, Escape close, backdrop guard, `acquireScrollLock()`/`releaseScrollLock()`, focus close button.
3. **Compact `/stats` Date Drilldown (`AnalyticsDrilldownModalComponent`):**
   - In `analytics-drilldown-modal.html` (`L13`, `L16`, `L60`), bind `[class]="filter().kind === 'date' ? 'max-w-md' : 'max-w-2xl'"` on `analytics-drilldown-panel` and tighten header/body padding (`px-4 py-3` / `p-4`) in `date` mode.
4. **Tests:**
   - `monthly-activity-widget.spec.ts`: verifies compact container (`max-w-[252px]`), clickable `<button>` cells emit `daySelected(dateIso)`, out-of-window cells are non-interactive.
   - `day-activity-modal.spec.ts`: verifies active-day totals/sessions + `bookSelected` emission, empty-day message, and Escape/backdrop close.
   - `analytics-drilldown-modal.spec.ts`: verifies `max-w-md` applied for `kind === 'date'` and `max-w-2xl` preserved for other filter kinds.

---

## Acceptance Criteria

- Dashboard 30-day activity cells render compactly (~26–28px) on both mobile and wide desktop monitors.
- Clicking any in-window day on Dashboard opens the compact day-detail modal with that day's books, pages, and clickable book navigation.
- Clicking a day in `/stats` heatmap opens a compact `max-w-md` drilldown modal.
- `npm run test:file` on affected specs and `npm run verify:fast:quiet` pass.
