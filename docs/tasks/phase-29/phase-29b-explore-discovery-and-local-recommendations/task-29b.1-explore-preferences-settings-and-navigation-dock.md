# Task 29B.1: Explore Preferences, `/settings` Governance, Routing & Mobile Dock Update

## Goal

Wire up the lazy `/explore` route, update desktop and mobile navigation (replacing `/settings` with `/explore` in `BottomNavComponent` and moving `/settings` into the overflow menu), and add full `/settings` governance for `/explore` preferences in `AppPreferencesService` + Zod schema + `SETTINGS_SEARCH_ENTRIES`.

## Target Files & Line Pointers

- `src/app/app.routes.ts` (`L1-L52` — add lazy `explore` route)
- `src/app/core/routing/bookstack-title.strategy.ts` (add `explore` route title)
- `src/app/core/icons/lucide-icons.ts` (register `LucideCompass` if not already present)
- `src/app/core/components/sidebar/sidebar.html` & `sidebar.ts` (add `/explore` nav item)
- `src/app/core/components/bottom-nav/bottom-nav.html` (`L16-L113`, `L203-L233`) & `bottom-nav.ts` (replace `/settings` dock icon with `/explore`, add `/settings` to overflow popover menu)
- `src/app/core/models/app-preferences.model.ts` & `src/app/core/schemas/app-preferences.schema.ts`
- `src/app/core/services/app-preferences.service.ts`
- `src/app/features/settings/models/settings-navigation.model.ts` (or search-entries module)
- `src/app/features/settings/components/` (expose Explore configuration section in `/settings?tab=catalog` or dedicated subsection with `SETTINGS_SEARCH_ENTRIES`)

## Requirements

1. **Preferences Schema (`AppPreferences` + Zod v4):**
   - `exploreRefreshFrequency`: `'daily' | 'weekly' | 'manual' | 'off'` (default `'daily'`).
   - `exploreLanguageScope`: `'app' | 'es' | 'en' | 'global'` (default `'app'`).
   - `exploreRecommendationsEnabled`: `boolean` (default `true`).
   - Include all fields in defaults, Zod validation, `factoryResetAllData()`, and backup export/import portability.
2. **Settings UI Governance (Rule 11):**
   - Expose controls in `/settings` for refresh cadence (`<app-ui-select>`), discovery language/region scope (`<app-ui-select>`), personalized local recommendations toggle, and a **Clear Explore cache** button.
   - Register bilingual search keywords in `SETTINGS_SEARCH_ENTRIES` (`explore`, `explorar`, `descubrir`, `recommendations`, `recomendaciones`, `trending`, `novedades`).
3. **Navigation & Mobile Dock Update:**
   - Add `/explore` to `SidebarComponent` (desktop) and `BottomNavComponent` (mobile main dock bar, replacing `/settings`).
   - Add **Settings** (`/settings`) cleanly to the `BottomNavComponent` overflow popover menu (`[data-mobile-menu-root]`) with `min-h-[44px]` touch target and `closeMenu()` on click.
   - Update existing mobile dock E2E/unit specs that expect `/settings` directly on the main dock bar.

## Acceptance Criteria

- [ ] `/explore` route lazy-loads cleanly with localized document title.
- [ ] Mobile dock shows `/`, `/books`, `+`, `/stats`, `/explore`, and Brand Menu; `/settings` is accessible inside the Brand overflow menu.
- [ ] All Explore preferences persist across reload, validate via Zod, and appear in Settings search.
- [ ] Unit tests for `AppPreferencesService`, `BottomNavComponent`, and `SidebarComponent` pass.
