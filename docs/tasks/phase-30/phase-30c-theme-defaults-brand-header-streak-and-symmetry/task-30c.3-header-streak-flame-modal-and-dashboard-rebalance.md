# Task 30C.3: Header Progressive Streak Flame, `@defer` Reading Streak Modal & Dashboard Space Rebalance

## Objective

Upgrade `<app-top-header>`'s streak pill to render the progressive flame icon matching the user's current streak tier + day count, open a full-featured `@defer` `<app-reading-streak-modal>` on click, and remove `<app-reading-streak-widget>` from Dashboard (`/`) while rebalancing the right-column Bento grid cleanly.

---

## Target Files & Line Pointers

- `src/app/shared/utils/streak-tier.utils.ts` (moved from `src/app/features/dashboard/utils/streak-tier.utils.ts`; keep a 1-line re-export at the old path if still referenced by specs/widgets).
- `src/app/shared/components/streak-flame-icon/` (new: `streak-flame-icon.ts`, `streak-flame-icon.html`, `streak-flame-icon.spec.ts`) — Reusable standalone `OnPush` SVG component rendering all 8 progressive flame variants (`ember`, `spark`, `small`, `medium`, `tall`, `bonfire`, `blaze`, `eternal`) with `size` input and `reducedMotion` compliance.
- `src/app/shared/components/reading-streak-modal/` (new: `reading-streak-modal.ts`, `reading-streak-modal.html`, `reading-streak-modal.spec.ts`) — Standalone `OnPush` modal preserving the full visual richness of `ReadingStreakWidgetComponent` (flame tier hero, tier badge, current & longest streak, motivational copy, next milestone, keep-alive nudge, Mon–Sun weekly activity pills, and link to `/stats`).
- `src/app/shared/components/top-header/top-header.ts` & `top-header.html` (`L68-L91`) — Convert streak `<a routerLink="/stats">` pill into `<button type="button">` rendering `<app-streak-flame-icon>` + streak count and emitting `openStreakModal`.
- `src/app/app.ts` & `src/app/app.html` (`L33-L40`, plus `@defer` modal slot) — Track `isStreakModalOpen = signal(false)`, wire `(openStreakModal)` from `<app-top-header>`, and render `@defer (when isStreakModalOpen()) { <app-reading-streak-modal ... /> }`.
- `src/app/features/dashboard/pages/dashboard-page/dashboard-page.ts` & `dashboard-page.html` (`L59-L158`) — Remove `<app-reading-streak-widget>` from Dashboard and rebalance the 4 remaining right-column Bento cards (`AnnualGoalCard`, `MonthlyActivityWidget`, Quick Metrics, Status Distribution).
- `src/app/core/i18n/domains/shell/` (`es` & `en`) — Add modal close/aria labels if not already present in `topHeader` / `dashboard.streak`.

---

## Implementation Requirements

1. **Clean Layer Extraction (`@shared/`):**
   - Move `streak-tier.utils.ts` into `src/app/shared/utils/streak-tier.utils.ts` so `@shared/components/top-header` and `@shared/components/reading-streak-modal` never import `@features/dashboard`.
   - Build `<app-streak-flame-icon [tier]="tier()" [size]="18" [animated]="true" />` extracting the 8 inline SVG flame variants from `reading-streak-widget.html`. Respect `html[data-reduced-motion='reduce']` and `@media (prefers-reduced-motion: reduce)` for any glow/flicker classes.
2. **TopHeader Streak Button:**
   - Replace the `<a routerLink="/stats" data-testid="top-header-streak-pill">` in `top-header.html` with `<button type="button" data-testid="top-header-streak-pill" (click)="openStreakModal.emit()">`.
   - Compute `streakTier = computed(() => resolveStreakTier(this.normalizedStreak()))`, render `<app-streak-flame-icon [tier]="streakTier()" [size]="18" />`, and apply the tier's flame/container accent classes alongside the streak count (`{days} d` or start hint).
3. **`@defer` Reading Streak Modal (`<app-reading-streak-modal>`):**
   - Inputs: `streakInfo = input.required<StreakInfo>()`; Output: `closed = output<void>()`.
   - Full WCAG 2.1 AA modal contract: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `acquireScrollLock()`/`releaseScrollLock()` via `DestroyRef`, Escape key close, backdrop pointer-down/click guard, programmatic initial focus on close button, `max-h-[90dvh] overflow-y-auto`.
   - Include a secondary link/button to view full analytics (`/stats`) that closes the modal on navigation.
   - Update `App.hasFamiliarOverlayAbove` (or modal open state) if needed so the Familiar doesn't collide with the open modal.
4. **Dashboard Right-Column Bento Rebalance:**
   - Remove `<app-reading-streak-widget>` import and template tag (`dashboard-page.html` `L64`).
   - Rebalance the remaining 4 cards (`AnnualGoalCard`, `MonthlyActivityWidget`, Quick Metrics, Status Distribution) in the right column grid so there are zero awkward single-card orphan gaps at `@[560px]` (2x2), `@[960px]` (stacked 1-col), and `@[1440px]` (2x2 clean grid — e.g. `AnnualGoalCard` + `MonthlyActivityWidget` top row, Quick Metrics + Status Distribution bottom row).
5. **Tests:**
   - `streak-flame-icon.spec.ts`: renders all 8 tier variants cleanly.
   - `reading-streak-modal.spec.ts`: renders active streak + dormant streak + weekly pills, closes on Escape/backdrop/close button, locks scroll.
   - `top-header.spec.ts`: renders `<app-streak-flame-icon>` matching `currentStreak` and emits `openStreakModal` on click.
   - `dashboard-page.spec.ts`: confirms `<app-reading-streak-widget>` is no longer rendered on Dashboard while the 4 Bento cards remain intact.

---

## Acceptance Criteria

- TopHeader displays the exact progressive flame SVG for the user's streak tier and opens `<app-reading-streak-modal>` on click.
- Dashboard (`/`) no longer duplicates the streak card and shows a balanced 4-card right column across mobile, tablet, and desktop widths.
- `@shared/` has zero imports from `@features/`.
- `npm run test:file` on affected specs and `npm run verify:fast:quiet` pass.
