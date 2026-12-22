# Task 29D.1: Wide Desktop Layout, Ultrawide `@container` Breakpoints & Content Width Preference

## Objective

Enable Pawlum to make full, editorial use of wide and ultrawide desktop displays (`1440px`–`2560px+`) by unifying page containers under a CSS variable (`--page-max-width`), adding a persisted **Content Width** preference (`standard` / `wide` / `fluid`) in `/settings`, and upgrading `@container` responsive grids across `/explore`, `/books`, `/dashboard`, and `/series` with zero mobile regression (`320px–375px`).

---

## Target Files & Line Pointers

- `src/app/core/models/app-preferences.model.ts` (L53–L140): Add `ContentWidthPreference = 'standard' | 'wide' | 'fluid'` and `contentWidth: ContentWidthPreference` (default `'standard'`).
- `src/app/core/schemas/app-preferences.schema.ts` (L39–L50, L161–L270): Add `ContentWidthPreferenceSchema = z.enum(['standard', 'wide', 'fluid'])` with `.catch('standard')` in `parseAppPreferences`.
- `src/app/core/services/app-preferences.service.ts` (L47–L140): Expose `readonly contentWidth = computed(...)` and sync `--page-max-width` + `data-content-width` attribute on `document.documentElement`.
- `public/theme-init.js`: Read persisted `contentWidth` from `localStorage` (`bookstack_app_preferences`) and apply `--page-max-width` synchronously before first paint (zero FOUC).
- `src/styles.css`: Define default `--page-max-width: 1720px;` token and `[data-content-width='wide']` (`2048px`) / `[data-content-width='fluid']` (`100%`) overrides.
- `src/app/features/settings/components/settings-preferences-section/settings-preferences-section.html` (L36–L75) & `.ts`: Add segmented 3-option **Content Width** selector (`Estándar` / `Amplio` / `Fluido`) in General/Appearance preferences.
- `src/app/features/settings/models/settings-search-entries-core.data.ts`: Register `pref-content-width` search entry with bilingual keywords (`ancho`, `pantalla`, `escritorio`, `wide`, `fluid`, `layout`).
- `src/app/features/explore/pages/explore-page/explore-page.html` (L1–L4, L181, L279–L304, L361–L385, L478–L491) & `.ts`:
  - Replace `max-w-6xl` with `@container ... max-w-[var(--page-max-width,1720px)]`.
  - Upgrade book grids to `@container` breakpoints: `grid-cols-2 @[520px]:grid-cols-3 @[760px]:grid-cols-4 @[1020px]:grid-cols-5 @[1280px]:grid-cols-6 @[1560px]:grid-cols-7`.
  - Adjust collapsed desktop preview visibility so wide screens fill 5/6/7 columns cleanly without trailing gaps.
- `src/app/features/books/pages/books-page/books-page.html` (L2, L109, L131):
  - Replace `max-w-[1720px]` with `max-w-[var(--page-max-width,1720px)]`.
  - Extend grid to `@[1580px]:grid-cols-7 @[1860px]:grid-cols-8` and detailed cards to `@[1760px]:grid-cols-5`.
- `src/app/features/dashboard/pages/dashboard-page/dashboard-page.html` (L1, L13–L15, L58–L60):
  - Replace `max-w-[1720px]` with `max-w-[var(--page-max-width,1720px)]`.
  - On wide containers (`@[1440px]:`), rebalance to `7 / 5` columns and render the right sidebar Bento cards in a 2-column grid (`@[1440px]:grid-cols-2`) to prevent overly tall sidebars and stretched heroes.
- `src/app/features/series/pages/series-page/series-page.html` (L2, Bento grid): Replace `max-w-[1720px]` with `max-w-[var(--page-max-width,1720px)]` and add an ultrawide column breakpoint (`@[1560px]`).
- `src/app/features/analytics/pages/stats-page/stats-page.html` (L1): Replace `max-w-[1720px]` with `max-w-[var(--page-max-width,1720px)]`.
- `src/app/core/i18n/domains/settings*.i18n.ts` (and `*.en.i18n.ts`): Add `es`/`en` labels and descriptions for Content Width.

---

## Acceptance Criteria

1. Switching `contentWidth` between `standard` (`1720px`), `wide` (`2048px`), and `fluid` (`100%`) immediately updates layout width across `/`, `/books`, `/series`, `/explore`, and `/stats` and persists across reloads without FOUC.
2. `/explore` no longer sits in a narrow `max-w-6xl` column on desktop; book grids scale cleanly up to 7 columns on wide screens.
3. `/dashboard` rebalances gracefully at `@[1440px]+` with a 2-column right Bento panel.
4. Zero horizontal overflow at `320px`, `375px`, `768px`, `1280px`, and `1920px`.
5. `contentWidth` is included in preference backups (`includePreferencesInBackup`) and reset by `factoryResetAllData()`.
6. Unit tests cover `parseAppPreferences` validation/fallback, `AppPreferencesService` DOM attribute sync, and `SettingsPreferencesSectionComponent` interaction.
