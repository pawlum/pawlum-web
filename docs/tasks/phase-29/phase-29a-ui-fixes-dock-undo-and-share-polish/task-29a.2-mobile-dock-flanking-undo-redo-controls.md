# Task 29A.2: Mobile Dock Flanking Undo/Redo Controls (`>= 360px` + `320px` Fallback)

## Goal

Move the mobile Undo/Redo buttons from the floating right-side pill (`mobile-undo-redo-pill`) to clean, symmetrical left (Undo) and right (Redo) flanking controls beside the mobile floating dock (`BottomNavComponent`) on viewports `>= 360px`, with an automatic non-overflowing corner-above fallback on ultra-narrow viewports (`320px–359px`). Desktop `SidebarComponent` Undo/Redo placement remains untouched.

## Target Files & Line Pointers

- `src/app/app.html` (`L36-L81` — remove standalone `mobile-undo-redo-pill` from `app.html` and move mobile Undo/Redo into `BottomNavComponent`)
- `src/app/app.ts` (clean up unused mobile-only Undo/Redo bindings if no longer needed in `app.html`)
- `src/app/core/components/bottom-nav/bottom-nav.ts`
- `src/app/core/components/bottom-nav/bottom-nav.html` (`L9-L235`)
- `src/app/core/components/bottom-nav/bottom-nav.css`
- `src/app/core/components/bottom-nav/bottom-nav.spec.ts`

## Requirements

1. **Symmetrical Flanking Layout (`>= 360px`):**
   - Inject `UndoHistoryService` into `BottomNavComponent`.
   - Render a flex row wrapper around `[data-testid="mobile-dock-shell"]` when `undoHistory.canUndo() || undoHistory.canRedo()` is true:
     - **Left flank:** Undo button (`data-testid="mobile-undo-btn"`), glass surface matching the dock (`border-border-subtle bg-surface-glass shadow-lg backdrop-blur-md`), `min-h-[44px] min-w-[44px] rounded-2xl`, disabled (`opacity-35`) when `!canUndo()`.
     - **Center:** Main mobile dock pill (`mobile-dock-shell`).
     - **Right flank:** Redo button (`data-testid="mobile-redo-btn"`), matching glass surface, `min-h-[44px] min-w-[44px] rounded-2xl`, disabled (`opacity-35`) when `!canRedo()`.
   - Tighten dock horizontal padding/gaps slightly (`px-1` / `gap-0`) when flanking buttons are visible so `44 + 4 + (6*42..44 + 8) + 4 + 44 <= 360px` with zero horizontal overflow at `375px`.
2. **Ultra-Narrow Viewport Fallback (`320px–359px`):**
   - Use responsive CSS (`max-[359px]:...` or media query in `bottom-nav.css`) so below `360px` the Undo and Redo buttons automatically sit cleanly above (when `position() === 'bottom'`) or below (when `position() === 'top'`) the left/right corners of the dock, guaranteeing **0px horizontal overflow at `320px`**.
3. **Top & Bottom Dock Parity + Reduced Motion:**
   - Flanking buttons follow the dock seamlessly when dragged between `bottom` and `top` edges.
   - All transitions respect `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)`.
   - Desktop (`md:hidden` on `BottomNavComponent`) remains completely unaffected.

## Acceptance Criteria

- [ ] On `375px` mobile, Undo appears directly to the left of the dock and Redo directly to the right, aligned vertically with the dock in both `bottom` and `top` positions.
- [ ] On `320px` mobile, zero horizontal overflow occurs and both buttons remain `>= 44x44px` and tappable.
- [ ] When neither `canUndo()` nor `canRedo()` is true, neither flanking button renders and the dock remains centered.
- [ ] `bottom-nav.spec.ts` covers Undo/Redo visibility, disabled states, click delegation, and top/bottom edge alignment.
