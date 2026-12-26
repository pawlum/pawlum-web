# Task 35C.4 — Multi-Viewport Playwright E2E Suite & Final Verification

## Objective

Add comprehensive multi-viewport Playwright E2E coverage verifying the unified bottom-sheet and edge-anchored side-drawer modal system across desktop and mobile, dock-opposite auto-flipping, `/settings?tab=general` overrides, reduced-motion compliance, and zero horizontal overflow.

---

## E2E Spec (`tests/e2e/phase-35c-unified-modal-sheets-and-side-drawers.spec.ts`)

Cover the following scenarios:

1. **Small/Medium Bottom-Sheets (Desktop `1280×800` & Mobile `375×812`):**
   - Open `reading-streak-modal` (from TopHeader) and `annual-goal-editor-modal` (from Dashboard) and `day-activity-modal`: verify `.sheet-bottom` is present, panel bottom edge is flush with viewport bottom (`Math.abs(box.y + box.height - viewportHeight) <= 2`), and zero horizontal overflow.
2. **Large Side-Drawers on Desktop (`1280×800`):**
   - Default `auto` with desktop dock on `left`: open `book-create-modal` and `book-detail-modal` → verify `data-drawer-side="right"`, panel flush with right edge (`Math.abs(box.x + box.width - 1280) <= 2`), and full viewport height (`box.height >= 798`).
   - Switch desktop dock to `right` (via `localStorage` `bookstack_desktop_dock_v1` or Settings) with `modalDrawerSide === 'auto'` → verify drawer automatically flips to `data-drawer-side="left"` and flush with left edge (`box.x <= 2`).
   - In `/settings?tab=general`, select explicit `Derecha` (`settings-drawer-side-right`) and `Izquierda` (`settings-drawer-side-left`) → verify override persists across `page.reload()` and forces drawer side regardless of dock position.
3. **Large Modals on Mobile (`375×812` & `412×915`):**
   - Open `book-create-modal` and `book-detail-modal`: verify bottom-anchored presentation (`Math.abs(box.y + box.height - viewportHeight) <= 2`), `box.width <= viewportWidth`, and zero horizontal overflow (`scrollWidth <= innerWidth`).
4. **System Overlays Preserved:**
   - Open `command-palette` (`Ctrl+K`) and a `confirm-dialog` → verify they are NOT `.sheet-bottom` / `.sheet-drawer-*` and remain centered / Spotlight.
5. **Reduced Motion:**
   - Enable `reducedMotion` (`html[data-reduced-motion='reduce']`) → verify computed `animationName === 'none'` on `.sheet-bottom` and `.sheet-drawer-right`.

---

## Regression & Build Gates

- Run:
  - `npm run verify:quiet`
  - `npx playwright test tests/e2e/phase-35c-unified-modal-sheets-and-side-drawers.spec.ts tests/e2e/phase-34b-local-format-converter.spec.ts tests/e2e/phase-32-saga-showcase-and-detail-modal.spec.ts tests/e2e/phase-30c-defaults-shell-streak-symmetry.spec.ts tests/e2e/phase-31b-mobile-ux-covers-and-rating-reminders.spec.ts`
- Confirm `package.json` and `package-lock.json` remain at `3.6.0`.
