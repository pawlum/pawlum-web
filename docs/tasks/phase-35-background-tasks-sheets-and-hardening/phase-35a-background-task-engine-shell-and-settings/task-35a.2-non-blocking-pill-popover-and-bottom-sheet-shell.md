# Task 35A.2: Non-Blocking Top Header Pill, Floating Fallback & Desktop Popover / Mobile Bottom-Sheet

## Objective

Build the visual shell UI for the Background Task Center:

1. Compact `<app-background-tasks-pill>` embedded inside `<app-top-header>` when the header is visible.
2. Discreet floating fallback pill in `app.html` on headerless routes (`/settings`, `/reader/:id`, `/listen/:id`, or when `showTopHeader` is disabled).
3. Expandable `@defer` `<app-background-tasks-panel>` rendered as an anchored popover on desktop (`>= 768px`) and a GPU-composited bottom-sheet on mobile (`< 768px`).

## Target Files & Line Pointers

- **New:** `src/app/shared/components/background-tasks-pill/background-tasks-pill.ts`
- **New:** `src/app/shared/components/background-tasks-pill/background-tasks-pill.html`
- **New:** `src/app/shared/components/background-tasks-panel/background-tasks-panel.ts`
- **New:** `src/app/shared/components/background-tasks-panel/background-tasks-panel.html`
- **New:** `src/app/shared/components/background-tasks-panel/background-tasks-panel.css`
- **Edit:** `src/app/shared/components/top-header/top-header.ts` (lines 1–71) & `top-header.html` (lines 55–89: render `<app-background-tasks-pill>` next to the streak pill when `backgroundTasks.hasVisibleTasks()`)
- **Edit:** `src/app/app.ts` (lines 1–120: inject `BackgroundTaskService`, compute `showFloatingTasksPill` when `!showTopHeader() && backgroundTasks.hasVisibleTasks()`, update `hasFamiliarOverlayAbove` to include `showFloatingTasksPill() || backgroundTasks.isPanelOpen()`)
- **Edit:** `src/app/app.html` (lines 45–120: render floating `<app-background-tasks-pill variant="floating">` when `showFloatingTasksPill()`, render `@defer (when backgroundTasks.isPanelOpen())` `<app-background-tasks-panel>`, and render a single sr-only `aria-live="polite"` region bound to `backgroundTasks.liveAnnouncement()`)
- **Edit:** `src/app/core/icons/lucide-icons.ts` (register any needed icons, e.g., `LucideActivity`, `LucideBell`, `LucideRotateCcw`, `LucideBan` if not already registered)

## Detailed Specification

### 1. `<app-background-tasks-pill>` (`@shared/components/background-tasks-pill/`)

- Inputs:
  - `variant = input<'header' | 'floating'>('header')`
  - `desktopDockPosition = input<'left' | 'right' | 'top' | 'bottom'>('left')`
  - `mobileDockPosition = input<'bottom' | 'top'>('bottom')`
  - `hasMiniPlayer = input<boolean>(false)`
- Visibility & States:
  - Renders only when `backgroundTasks.hasVisibleTasks()`.
  - **Running state:** animated spinner (`animate-spin` guarded by `motion-reduce:animate-none` + `html[data-reduced-motion='reduce']`), concise count or percentage (`1 · 45%` on `sm+`, compact indicator on `320px–375px`), accent tint.
  - **Failed state (no active running, >= 1 failed):** danger/amber alert icon + failed count.
  - **Completed state (recent finished, no active/failed):** check icon + completed count.
- Ergonomics & Collision Avoidance:
  - Minimum `44×44px` touch target (`min-h-11 min-w-11`), `data-testid="background-tasks-pill-header"` or `data-testid="background-tasks-pill-floating"`.
  - When `variant() === 'floating'`:
    - Desktop: bottom-right (or bottom-left if dock is right), clearing `<app-audiobook-mini-player>` and bottom dock cleanly.
    - Mobile: docked safely above `<app-bottom-nav>` (and above `<app-audiobook-mini-player>` when `hasMiniPlayer()` is true), respecting `env(safe-area-inset-bottom)`.
    - Never obscures `<app-top-header>` or `/reader/:id` primary tap areas.
  - Clicking toggles `backgroundTasks.togglePanel()`.

### 2. `<app-background-tasks-panel>` (`@shared/components/background-tasks-panel/`)

- Loaded lazily via `@defer (when backgroundTasks.isPanelOpen())` in `app.html`.
- Layout & Responsive Behavior:
  - **Desktop (`>= 768px`):** Anchored card popover (`max-w-md w-[min(26rem,calc(100vw-2rem))]`) positioned top-right below `<app-top-header>` when header is visible, or bottom-right above the floating pill on headerless routes. Clicking outside or pressing `Escape` closes it.
  - **Mobile (`< 768px`):** Bottom-anchored sheet (`fixed inset-x-0 bottom-0 z-50 rounded-t-3xl`) with subtle backdrop blur and GPU-composited slide-up animation (`transform` + `opacity` only in `background-tasks-panel.css`), honoring `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)`. Safe-area bottom padding (`pb-[max(1rem,env(safe-area-inset-bottom))]`), max height `75dvh` with internal scroll (`overflow-y-auto`), zero horizontal overflow at `320px`.
  - Uses `UiStateService.lockScroll()` on mobile sheet open (released on destroy).
- Content:
  - Header with title ("Tareas en segundo plano" / "Background tasks"), active count badge, **"Limpiar"** / **"Clear"** button (visible when `completedTasks().length > 0`), and Close (`×`) button (`44×44px`).
  - Task list (`@for (task of backgroundTasks.tasks(); track task.id)`):
    - Category icon + title + optional subtitle + status badge.
    - Progress bar for `running` tasks: deterministic `width` (`transform: scaleX(...)` or percentage bar) or smooth indeterminate pulse (static bar under `reducedMotion`). Under `themePack() === 'feline'`, apply subtle warm Feline yarn-thread styling to the progress bar.
    - Action row (`flex flex-wrap gap-2`, `min-h-[40px]` / `min-h-[44px]` on mobile):
      - `running` & `cancellable`: **Cancel** button (`data-testid="bg-task-cancel-btn"`).
      - `failed` & `hasRetry`: **Retry** button (`data-testid="bg-task-retry-btn"`) + **Dismiss** button.
      - `completed` with `actions`: render each action button (e.g., **Download**, **Replace eBook**) + **Dismiss** button.
      - `completed`/`cancelled` without actions: **Dismiss** button.
  - Empty fallback state if all tasks are dismissed.

## Acceptance Criteria

1. When idle (no tasks), `<app-top-header>` and headerless routes look 100% identical to before (zero visual clutter).
2. Active/recent tasks show the pill in `<app-top-header>` on primary routes and the floating pill on `/settings`, `/reader/:id`, `/listen/:id`.
3. Clicking the pill opens the desktop popover or mobile bottom-sheet with zero horizontal overflow down to `320px`.
4. `Escape` and backdrop/outside click close the panel; `reducedMotion` disables all animations/spins.
5. `npm run verify:quiet` passes cleanly.
