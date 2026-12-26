# Task 35C.1 — Shared CSS Sheet/Drawer Engine, `SheetPresentationService`, Zod Preferences & `/settings` Control

## Objective

Create the single source of truth for bottom-sheet and edge-anchored side-drawer presentation so every modal in Pawlum shares consistent GPU animations, `reducedMotion` compliance, and dock-aware drawer side resolution without duplicating CSS or logic.

---

## Implementation Plan

### 1. Shared CSS Sheet & Drawer System (`src/styles/sheets.css` + `src/styles.css`)

- Create `src/styles/sheets.css` and import it in `src/styles.css`.
- Define GPU-composited keyframes (`opacity` and `transform: translate3d(...)` only):
  - `sheetBackdropIn` (`220ms ease-out both`) / `sheetBackdropOut` (`180ms ease-in forwards`).
  - `sheetBottomIn` (`translate3d(0, 100%, 0)` → `0`, `240ms cubic-bezier(0.16, 1, 0.3, 1) both`) / `sheetBottomOut` (`180ms cubic-bezier(0.4, 0, 1, 1) forwards`).
  - `sheetDrawerRightIn` (`translate3d(100%, 0, 0)` → `0`, `250ms cubic-bezier(0.16, 1, 0.3, 1) both`) / `sheetDrawerRightOut` (`180ms cubic-bezier(0.4, 0, 1, 1) forwards`).
  - `sheetDrawerLeftIn` (`translate3d(-100%, 0, 0)` → `0`, `250ms cubic-bezier(0.16, 1, 0.3, 1) both`) / `sheetDrawerLeftOut` (`180ms cubic-bezier(0.4, 0, 1, 1) forwards`).
- Classes:
  - `.sheet-backdrop` & `.sheet-backdrop--closing` (`pointer-events: none`).
  - `.sheet-bottom` (applies `sheetBottomIn` at all viewports; `.sheet-backdrop--closing .sheet-bottom` applies `sheetBottomOut`).
  - `.sheet-drawer-right` & `.sheet-drawer-left`:
    - Mobile (`< 768px`): uses `sheetBottomIn` / `sheetBottomOut` so large drawers slide smoothly up from the bottom.
    - Desktop (`@media (min-width: 768px)`): uses `sheetDrawerRightIn`/`Out` or `sheetDrawerLeftIn`/`Out`.
- Reduced Motion:
  - Under BOTH `@media (prefers-reduced-motion: reduce)` and `[data-reduced-motion='reduce']`, force `animation: none !important; transform: none !important; will-change: auto;` for `.sheet-backdrop`, `.sheet-backdrop--closing`, `.sheet-bottom`, `.sheet-drawer-right`, and `.sheet-drawer-left`.

### 2. Preferences Model, Zod v4 Schema & `AppPreferencesService`

- In `src/app/core/models/app-preferences.model.ts`:
  - Export `type ModalDrawerSidePreference = 'auto' | 'right' | 'left';`.
  - Add `modalDrawerSide: ModalDrawerSidePreference` to `AppPreferences` with default `'auto'` in `DEFAULT_APP_PREFERENCES`.
- In `src/app/core/schemas/app-preferences.schema.ts` (using `import * as z from 'zod'`):
  - Add `ModalDrawerSidePreferenceSchema = z.enum(['auto', 'right', 'left'])` and `modalDrawerSide: ModalDrawerSidePreferenceSchema.default('auto')`.
- In `src/app/core/services/app-preferences.service.ts`:
  - Expose `readonly modalDrawerSide = computed(() => this._preferences().modalDrawerSide);`.

### 3. `SheetPresentationService` (`src/app/core/services/sheet-presentation.service.ts`)

- `@Injectable({ providedIn: 'root' })`, injecting `AppPreferencesService` and `DockPositionService`.
- Expose:
  - `readonly preference = computed(() => this.appPreferences.modalDrawerSide());`
  - `readonly resolvedDrawerSide = computed<'left' | 'right'>(() => { ... })`:
    - `'left'` → `'left'`
    - `'right'` → `'right'`
    - `'auto'` → if `this.dockPosition.desktopPosition() === 'right'` return `'left'`, else return `'right'`.
  - `readonly drawerBackdropClass = computed(() => ...)` returning the base `.sheet-backdrop` alignment classes (`items-end justify-center md:items-stretch md:justify-end` for `'right'`, `md:justify-start` for `'left'`).
  - `readonly drawerPanelBaseClass = computed(() => ...)` returning `.sheet-drawer-right` + `rounded-t-2xl rounded-b-none border-b-0 md:h-dvh md:max-h-dvh md:rounded-l-2xl md:rounded-r-none md:border-r-0 md:border-b-0` (or mirrored left classes for `'left'`).
- Provide a small pure helper `src/app/core/utils/sheet-close.utils.ts` (`SHEET_CLOSE_DURATION_MS = 180`) for optional animated closing when components manage `isClosing` state (returning `0` when reduced motion is active).

### 4. Settings UI, Search Index & Bilingual i18n

- In `src/app/features/settings/components/settings-preferences-section/settings-preferences-section.{ts,html}` (`/settings?tab=general`):
  - Add a symmetric 3-button segmented selector (`Automático` / `Derecha` / `Izquierda`) next to `contentWidth` with `data-testid="settings-drawer-side-auto|right|left"`, `aria-pressed`, `min-h-[44px]`, and concise helper text explaining that Auto opens opposite the desktop lateral dock.
- Register keywords (`drawer`, `panel lateral`, `modales`, `lado`, `sheet`) in `SETTINGS_SEARCH_ENTRIES_CORE`.
- Add `es` strings in `src/app/core/i18n/domains/settings.i18n.ts` and `en` strings in `src/app/core/i18n/domains/settings.en.i18n.ts` (never co-exported).

---

## Verification

- Unit tests:
  - `src/app/core/services/sheet-presentation.service.spec.ts` (covers `auto` with `left`/`right`/`top`/`bottom` dock, explicit `left`/`right`, and class generation).
  - Update `app-preferences.schema.spec.ts` and `settings-preferences-section.spec.ts`.
- Run `npm run verify:quiet` and confirm all gates pass.
