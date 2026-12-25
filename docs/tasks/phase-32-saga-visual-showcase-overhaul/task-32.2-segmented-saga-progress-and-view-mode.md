# Task 32.2 — Segmented Saga Progress Bar (Editorial + Feline Yarn Mode) & View Mode Persistence

## Objective

Create the reusable `<app-saga-segmented-progress>` component (supporting both editorial segmented bars and Feline yarn-thread + rolling yarn-ball styling) and add persisted `SagaViewMode` (`'showcase' | 'compact'`) support across `StorageAdapterService`, `SeriesService`, `SeriesToolbarComponent`, and bilingual `es`/`en` i18n.

---

## Target Files

- `src/app/core/models/series-preferences.model.ts`
- `src/app/core/services/storage-adapter.service.ts` (and related storage helper if split)
- `src/app/core/services/storage-adapter.service.spec.ts`
- `src/app/domain/series/models/series.model.ts`
- `src/app/domain/series/services/series.service.ts`
- `src/app/domain/series/services/series.service.spec.ts`
- `src/app/core/i18n/domains/series.i18n.ts`
- `src/app/core/i18n/domains/series.en.i18n.ts`
- `src/app/features/series/components/saga-segmented-progress/saga-segmented-progress.ts` (new)
- `src/app/features/series/components/saga-segmented-progress/saga-segmented-progress.spec.ts` (new)
- `src/app/features/series/components/series-toolbar/series-toolbar.ts`
- `src/app/features/series/components/series-toolbar/series-toolbar.html`
- `src/app/features/series/components/series-toolbar/series-toolbar.spec.ts`
- `src/styles/themes/feline.theme.css` (if any segmented yarn utility styles are needed)

---

## Implementation Requirements

1. **`SagaViewMode` Persistence:**
   - In `src/app/core/models/series-preferences.model.ts`, define:
     - `export type SagaViewMode = 'showcase' | 'compact';`
     - `export const DEFAULT_SAGA_VIEW_MODE: SagaViewMode = 'showcase';`
     - `export function isSagaViewMode(value: unknown): value is SagaViewMode`
   - Re-export from `src/app/domain/series/models/series.model.ts`.
   - Persist in `StorageAdapterService` under key `bookstack_saga_view_mode` (`getSagaViewMode()` / `setSagaViewMode(mode: SagaViewMode)`), and ensure `factoryResetAllData()` clears `bookstack_saga_view_mode` (AGENTS.md §6).
   - Expose `readonly viewMode = signal<SagaViewMode>(this.storage.getSagaViewMode())` and `setViewMode(mode: SagaViewMode): void` on `SeriesService`.
2. **`SeriesToolbarComponent` View Switcher & i18n:**
   - Add `viewMode = input<SagaViewMode>('showcase')` and `viewModeChange = output<SagaViewMode>()` to `SeriesToolbarComponent`.
   - Render a clean, symmetric `Showcase | Compact` segmented toggle (`min-h-[44px]` touch targets, `aria-pressed`, Lucide icons `LayoutGrid` / `List` or `Columns3` from `lucide-icons.ts`) aligned cleanly in the toolbar without causing orphan wraps down to `320px`.
   - Add bilingual keys in `series.i18n.ts` and `series.en.i18n.ts` (and verify `i18n-parity.spec.ts`) for:
     - View mode labels (`Escaparate` / `Showcase`, `Compacta` / `Compact`, switcher aria-label).
     - Phase 32 showcase & modal labels (`Organizar` / `Organize`, `Listo` / `Done`, `Continuar saga` / `Continue saga`, `Empezar saga` / `Start saga`, `+{count} más` / `+{count} more`, segmented progress aria-label, etc.).
3. **`<app-saga-segmented-progress>` Component:**
   - Standalone `OnPush` component in `src/app/features/series/components/saga-segmented-progress/saga-segmented-progress.ts`.
   - Inputs:
     - `slots = input.required<readonly SagaVolumeSlot[]>()`
     - `progressPercent = input<number>(0)`
     - `isFeline = input<boolean>(false)`
     - `size = input<'sm' | 'md'>('sm')`
     - `ariaLabel = input<string>('')`
   - Behavior:
     - Accessible `role="progressbar"`, `aria-valuemin="0"`, `aria-valuemax="100"`, `[attr.aria-valuenow]="clampedProgress()"`.
     - Renders one segment per slot (if `slots().length > 24`, caps visual segments gracefully to a clean proportional bar with segment ticks so 50-volume manga sagas stay crisp and readable).
     - Segment visual states:
       - `completed`: solid `bg-accent` (or `feline-yarn-thread` when `isFeline()`).
       - `reading`: partial inner fill proportional to `book.currentPage / book.totalPages` (`bg-accent/80` or `feline-yarn-thread` over soft tint).
       - `pending` / `abandoned` / `discarded`: subtle neutral track (`bg-surface-subtle` / muted border).
       - `missing`: dashed amber segment (`border border-dashed border-amber-400/80 bg-amber-100/50 dark:bg-amber-950/35`).
     - **Feline Yarn-Ball Mode (`isFeline() === true`):**
       - Renders the rolling yarn-ball SVG (`data-testid="saga-yarn-ball-indicator"`, `aria-hidden="true"`) anchored at `clamp(0.5rem, progress%, calc(100% - 0.5rem))`, rotating smoothly with progress while strictly disabling transitions/animations under `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)`.
       - Never uses `transition-all`.
4. **Tests:**
   - Unit tests for `SagaSegmentedProgressComponent` (slot states, >24 cap, feline yarn-ball rendering, clamped percent, a11y attributes).
   - Unit tests for `StorageAdapterService` (`bookstack_saga_view_mode` get/set/reset), `SeriesService.setViewMode()`, `SeriesToolbarComponent` toggle emission, and `i18n-parity.spec.ts`.

---

## Acceptance Criteria

- `<app-saga-segmented-progress>` renders accurate per-volume segments in `editorial`/`minimal` and yarn-thread + yarn-ball styling in `feline`.
- `SagaViewMode` persists across reloads and resets cleanly on `factoryResetAllData()`.
- `es` and `en` i18n dictionaries remain at 100% parity.
- All unit specs and `npm run verify:fast:quiet` pass.
