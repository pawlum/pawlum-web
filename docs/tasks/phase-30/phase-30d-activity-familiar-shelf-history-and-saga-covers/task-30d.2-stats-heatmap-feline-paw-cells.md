# Task 30D.2: Feline Paw Cells in `/stats` 365-Day Activity Heatmap

## Objective

Render lightweight `<symbol>` micro-SVG cat-paw cells and paw legend indicators inside `/stats` `ActivityHeatmapWidgetComponent` whenever `themeService.themePack() === 'feline'`, while keeping crisp squares in `editorial` and `minimal` and preserving 100% of existing hover, click, keyboard, and `data-level` behavior.

---

## Target Files & Line Pointers

- `src/app/features/analytics/components/widgets/activity-heatmap-widget/activity-heatmap-widget.ts` — Inject `ThemeService`, expose `protected readonly isFelineTheme = computed(() => this.themeService.themePack() === 'feline')`, and add a pure opacity helper `pawOpacity(level: 0 | 1 | 2 | 3 | 4): number`.
- `src/app/features/analytics/components/widgets/activity-heatmap-widget/activity-heatmap-widget.html` (`L1-L15` `<svg>` symbol def, `L65-L97` 7-row cell grid, `L167-L177` legend) — Add a hidden `<svg aria-hidden="true" class="hidden"><defs><symbol id="pawlum-heatmap-paw" viewBox="0 0 24 24">...</symbol></defs></svg>` (reusing the exact paw geometry from `MonthlyActivityWidgetComponent`) and render `<use href="#pawlum-heatmap-paw" />` for cells & legend when `isFelineTheme()` is `true`.
- `src/app/features/analytics/components/widgets/activity-heatmap-widget/activity-heatmap-widget.spec.ts` — Add regression tests for `feline` paw rendering vs `editorial`/`minimal` square rendering.

---

## Implementation Requirements

1. **Zero DOM Bloat (`<symbol>` + `<use>`):**
   - With up to ~371 cells (53 weeks x 7 days), define the paw path **once** in a hidden `<defs><symbol id="pawlum-heatmap-paw" viewBox="0 0 24 24">` and reference it with `<svg class="h-3 w-3" viewBox="0 0 24 24" aria-hidden="true"><use href="#pawlum-heatmap-paw" fill="currentColor" /></svg>` inside each cell.
   - Keep cell footprint aligned (`h-3 w-3` or `h-3.5 w-3.5`) so the 53-week horizontal grid stays compact and never breaks month-label column alignment.
2. **Full Interactivity & Intensity Parity:**
   - Preserve `[attr.data-testid]="'heatmap-cell-' + cell.date"`, `[attr.data-level]="cell.intensityLevel"`, `[attr.aria-label]`, `[attr.aria-pressed]`, hover/focus/blur/click handlers, and `ring-2 ring-accent` selection highlight on active paw buttons.
   - Map all 5 intensity levels (`0..4`) clearly:
     - Level `0`: `var(--text-muted)` at subtle opacity (`0.22` in-period / `0.1` out-of-period).
     - Levels `1..4`: `var(--accent-primary)` with stepped opacities (`0.38`, `0.6`, `0.82`, `1.0`) matching `MonthlyActivityWidgetComponent`.
   - Render the footer legend (`Less ... More`, `L167-L177`) with 5 matching paw icons when `isFelineTheme()` is `true` and 5 squares when `false`.
   - Honor `reducedMotion` (no animations on individual cells).
3. **Tests:**
   - `activity-heatmap-widget.spec.ts`: when `themePack() === 'feline'`, active/inactive cells and legend render `use[href="#pawlum-heatmap-paw"]` while preserving `data-level` and `cellSelected` click emission; when `editorial` or `minimal`, renders standard square cells without paw `<use>`.

---

## Acceptance Criteria

- `/stats` 365-day heatmap displays crisp cat paws across all 5 intensity levels and legend in `feline` theme.
- `editorial` and `minimal` themes keep standard square heatmap cells unchanged.
- Clicking any active paw cell still opens the day drilldown modal and updates the detail bar.
- `npm run test:file -- src/app/features/analytics/components/widgets/activity-heatmap-widget/activity-heatmap-widget.spec.ts` and `npm run verify:fast:quiet` pass.
