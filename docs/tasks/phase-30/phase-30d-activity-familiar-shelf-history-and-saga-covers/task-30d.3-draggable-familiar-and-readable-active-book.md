# Task 30D.3: Draggable Viewport-Clamped Reading Familiar & Legible Active Book Display

## Objective

Make `<app-reading-familiar>` freely draggable across the viewport (strictly clamped within safe margins and persisted across reloads, cleared on factory reset) and improve the desktop card typography/width so the active book title reads cleanly without harsh single-line ellipsis cutoff.

---

## Target Files & Line Pointers

- `src/app/shared/components/reading-familiar/reading-familiar-drag.utils.ts` (new pure helper) — Viewport clamping math (`clampFamiliarPosition`), storage key (`pawlum_familiar_position`), Zod-validated `{ x: number; y: number }` read/write/clear helpers, and drag-threshold constant (`FAMILIAR_DRAG_THRESHOLD_PX = 6`).
- `src/app/shared/components/reading-familiar/reading-familiar.ts` (`L33-L116`), `reading-familiar.html`, `reading-familiar.css` — Wire Pointer Events (`pointerdown`, `pointermove`, `pointerup`, `pointercancel`), `window:resize` re-clamp via `DestroyRef`, double-click or reset-position support, and wider readable active-book layout.
- `src/app/core/services/data-portability.service.ts` (or `factoryResetAllData` location) — Remove `pawlum_familiar_position` from `localStorage` during factory reset (Guardrail Section 6).
- `src/app/shared/components/reading-familiar/reading-familiar.spec.ts` — Add unit tests for clamping math, drag-vs-click threshold, `localStorage` persistence, resize re-clamping, and non-truncated active book title display.

---

## Implementation Requirements

1. **Pure Drag & Viewport Clamping (`reading-familiar-drag.utils.ts`):**
   - Use `import * as z from 'zod'` with bounded schema (`x: z.number().finite().min(0).max(10000)`, `y: z.number().finite().min(0).max(10000)`).
   - `clampFamiliarPosition(pos, elementSize, viewportSize, margin = 12)` ensures `x` stays in `[margin, Math.max(margin, viewportWidth - elementWidth - margin)]` and `y` stays in `[margin, Math.max(margin, viewportHeight - elementHeight - margin)]` (respecting safe margins so the Familiar can never be lost off-screen).
   - Persist coordinates to `localStorage` (`pawlum_familiar_position`) only on `pointerup` after an actual drag (`moved >= 6px`).
2. **Smooth Pointer Drag Interaction (`ReadingFamiliarComponent`):**
   - Allow dragging the desktop Familiar card (expanded or collapsed pill) via `pointerdown` (ignoring clicks on interactive buttons like collapse/close).
   - Track drag distance: if total movement `< 6px`, treat as a normal click (expand/action works normally); once `>= 6px`, enter `isDragging` state (`cursor-grabbing`, `select-none`, `touch-action: none`, suppress accidental click).
   - When a custom position signal `customPosition()` is set, position via `[style.left.px]` / `[style.top.px]` (removing default `right-*` / `bottom-*` classes); when `null`, preserve the existing dock-aware default bottom-right anchor.
   - Listen to `window` `resize` (cleaned up via `DestroyRef.onDestroy()`) to re-clamp `customPosition()` whenever the viewport shrinks.
   - Support resetting to default corner on double-click of the drag handle (or subtle keyboard/reset affordance) so users can always snap it back cleanly.
   - Clear `pawlum_familiar_position` inside `factoryResetAllData()`.
3. **Legible Active Book Title Display:**
   - Widen the expanded desktop card from `max-w-[240px]`/`260px` to `w-[300px] max-w-[calc(100vw-2rem)] sm:w-[320px]`.
   - When `snapshot().activeBookTitle` is present, render it cleanly with `line-clamp-2` (dedicated readable book line with subtle book label/accent) instead of single-line `truncate`, so the book title is immediately legible without cutting off mid-word.
   - Keep `reducedMotion` compliance (disable drag-settle transitions when reduced motion is active).
4. **Tests:**
   - Pure clamping tests (negative coords, oversized coords, tiny viewport).
   - Component tests: pointer move `< 6px` triggers click; pointer move `>= 6px` updates position, persists to `localStorage`, and suppresses click; `activeBookTitle` renders with `line-clamp-2` (no single-line `truncate` cutoff).

---

## Acceptance Criteria

- Users can drag the Reading Familiar anywhere inside the viewport margins; it stays clamped on resize and remembers its position across reloads (and resets on factory reset).
- Clicking collapse/expand still works reliably without accidental drags.
- The active book title in the Familiar card is clearly legible (`line-clamp-2`) without awkward truncation.
- `npm run test:file -- src/app/shared/components/reading-familiar/reading-familiar.spec.ts` and `npm run verify:fast:quiet` pass.
