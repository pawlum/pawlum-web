# Task 30F.3 — Localized Daily Activity Dates, Symmetric `/stats` Edit Toolbar & 2 New Presets

- **Parent Phase:** [Phase 30F](./index.md)
- **Suggested Model Tier:** Tier 1 (`Gemini Helium` High)

## Objective

Normalize all daily activity map dates to the active UI language (`es`/`en`) on both `/` and `/stats`, eliminate the duplicate `"Done"`/`"Listo"` button and asymmetric mobile toolbar in `/stats` edit mode, and expand `/stats` layout presets from 3 to 5 genuinely distinct configurations.

## Scope & Implementation Plan

1. **Localized Daily Activity Dates (`/` & `/stats`):**
   - Files:
     - `src/app/core/utils/date-formatter.ts` (verify/add memoized localized day-date helper if helpful, e.g., `formatLocalizedLongDate` or consistent `formatLocalizedDate` usage — strictly using cached `getDateTimeFormatter`).
     - `src/app/features/analytics/components/modals/analytics-drilldown-modal/analytics-drilldown-modal.ts` — fix `case 'date':` in `filterHeading` (currently returns raw ISO `f.date`!) to format using `formatLocalizedDate(f.date, false, this.i18n.intlLocale())` (or consistent localized day format).
     - `src/app/features/analytics/components/widgets/activity-heatmap-widget/activity-heatmap-widget.ts` — normalize `monthLabels` capitalization (e.g., via `formatShortMonth` so Spanish months render `"Ene"`, `"Feb"` instead of lowercase `"ene"`, `"feb"`) and ensure `inspectedDateLabel` and `cellAriaLabel` use the exact same locale-normalized date format as Dashboard.
     - `src/app/features/dashboard/components/monthly-activity-widget/monthly-activity-widget.ts` & `src/app/shared/components/day-activity-modal/day-activity-modal.ts` — verify 100% locale consistency (`this.i18n.intlLocale()`) for cell tooltips, aria-labels, and modal headings when switching between `es` and `en`.

2. **Symmetric `/stats` Edit Toolbar & Single "Done" Button:**
   - Files: `src/app/features/analytics/components/layout/analytics-header/analytics-header.html`, `src/app/features/analytics/components/modals/analytics-presets-modal/analytics-presets-modal.html`.
   - In `analytics-header.html`:
     - Remove the redundant `layout-done-btn` (`"Listo"` / `"Done"`) from `[data-testid="analytics-layout-toolbar"]` so `[data-testid="analytics-customize-btn"]` in the header is the single, clear toggle for entering/exiting edit mode.
     - Style `[data-testid="analytics-layout-toolbar"]` as a symmetric full-width 2-column grid on mobile (`grid grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-between`) containing `[Presets]` and `[Reset]`, both `min-h-11 w-full sm:w-auto`, following the app's symmetry guardrails (`320px–412px`).
   - Audit `analytics-presets-modal.html` for clean mobile alignment and full-width touch targets.

3. **Add 2 Distinct `/stats` Layout Presets (`habits-focus` & `collector`):**
   - Files:
     - `src/app/core/models/analytics-layout.model.ts`
     - `src/app/core/schemas/analytics-layout.schema.ts`
     - `src/app/features/analytics/components/modals/analytics-presets-modal/analytics-presets-modal.ts`
     - `src/app/features/analytics/components/layout/analytics-header/analytics-header.ts`
     - `src/app/core/i18n/domains/stats.i18n.ts` & `src/app/core/i18n/domains/stats.en.i18n.ts`
   - Extend `AnalyticsBuiltinPresetId` and `ANALYTICS_BUILTIN_PRESETS` with:
     - `'habits-focus'` (7 visible widgets: `kpi-grid`, `activity-heatmap`, `reading-velocity`, `goal-projection`, `reading-habits`, `personal-records`, `length-longevity`) — focused on daily cadence, streaks, pace, and goals.
     - `'collector'` (8 visible widgets: `kpi-grid`, `library-composition`, `ownership-spending`, `saga-analytics`, `backlog-publishers`, `genre-distribution`, `top-authors`, `top-rated-books`) — focused on library composition, spending, sagas, TBR backlog, and favorites.
   - Update Zod `AnalyticsLayoutPresetSchema`, preset icon/label/description mappings, and both Spanish (`es`) and English (`en`) translations (keeping `EN_*` strictly in `stats.en.i18n.ts`).
   - Verify persisted layouts and `AppPreferencesService` handle all 5 built-in presets + `'custom'` seamlessly.

## Acceptance Criteria & Verification

- Clicking a heatmap day in `/stats` opens `AnalyticsDrilldownModal` with a locale-formatted date heading (never raw `YYYY-MM-DD`), matching Dashboard's `DayActivityModal` in both `es` and `en`.
- Entering `/stats` edit mode shows only **one** `"Listo"` / `"Done"` button, and the edit toolbar renders symmetric full-width controls on mobile (`320px–412px`).
- `AnalyticsPresetsModal` lists all **5** built-in presets (`editorial`, `minimalist`, `habits-focus`, `collector`, `deep-data`) with distinct widget counts, icons, and localized descriptions, and selecting each updates the layout & active badge properly.
- Vitest specs updated/added for `analytics-drilldown-modal`, `activity-heatmap-widget`, `analytics-header`, `analytics-presets-modal`, and `analytics-layout.model`.
- Run `npm run verify:fast:quiet` and mark Task 30F.3 `[x]` in `docs/tasks/phase-30/phase-30f-mobile-ux-polish-presets-and-instant-explore/index.md`.
