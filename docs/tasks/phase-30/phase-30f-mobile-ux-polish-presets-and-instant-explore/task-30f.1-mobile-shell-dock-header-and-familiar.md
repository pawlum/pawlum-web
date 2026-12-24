# Task 30F.1 — Mobile Shell Polish: Concentric Dock, Full-Width Header Search & Animated Mobile Familiar

- **Parent Phase:** [Phase 30F](./index.md)
- **Suggested Model Tier:** Tier 1 (`Gemini Helium` Medium/High)

## Objective

Polish three core mobile shell components so navigation, search, and the Reading Familiar feel native and cohesive across `320px–412px` viewports and all 3 theme packs (`feline`, `editorial`, `minimal`).

## Scope & Implementation Plan

1. **Concentric Mobile Dock Active/Hover Shape (`BottomNav`):**
   - Files: `src/app/core/components/bottom-nav/bottom-nav.html`, `src/app/core/components/bottom-nav/bottom-nav.css`.
   - Replace hardcoded `rounded-xl` on dock items inside `[data-testid="mobile-dock-row"]` with CSS classes (e.g., `.dock-item`) that compute concentric inner border-radii from `var(--radius-dock)`:
     - Outer left corners of `:first-child` and outer right corners of `:last-child` use `max(0.5rem, calc(var(--radius-dock) - 4px))` (so in `feline` pill mode they follow the circular outer edge seamlessly, while in `minimal`/`editorial` they hug the shell's exact corner radius).
     - Inner corners / middle items use a clean matching radius (`max(0.5rem, calc(var(--radius-dock) - 6px))` or `9999px` pill when docked).
   - Ensure the active `routerLinkActive` background + `ring-1` and `:hover` fill follow the exact concentric contour without clipping or bleeding past `.dock-shell`.
   - Preserve `>= 44x44px` touch targets, `360px–399px` flanked undo/redo spacing, `< 360px` stacked undo/redo fallback, and `reducedMotion` rules.

2. **Full-Width Mobile Search Bar in `<app-top-header>`:**
   - Files: `src/app/shared/components/top-header/top-header.html`, `src/app/shared/components/top-header/top-header.ts`.
   - Replace the separate `top-header-search-mobile` icon-only button and `top-header-search-desktop` button with a single responsive interactive search trigger (or keep test IDs compatible while expanding the mobile bar) seated in the middle flex slot (`flex-1 min-w-0 max-w-md`):
     - Displays the magnifying glass icon + `i18n.t().topHeader.searchPlaceholder` with `truncate` on mobile AND desktop (`min-h-11 md:h-10`).
     - Keeps the `Ctrl K` `<kbd>` hint `hidden lg:inline-block`.
     - Tighten horizontal padding/gaps on `< 360px` (`gap-1.5 px-2.5`) so `[Logo] [Search Bar] [Streak] [+]` fits with zero horizontal overflow down to `320px`.
   - Update existing unit specs (`top-header.spec.ts`) and verify `data-testid` compatibility.

3. **Animated Reading Familiar Card on Mobile (`ReadingFamiliar`):**
   - Files: `src/app/shared/components/reading-familiar/reading-familiar.html`, `src/app/shared/components/reading-familiar/reading-familiar.css`, `src/app/shared/components/reading-familiar/reading-familiar.ts`.
   - Keep the mobile familiar collapsed by default as a `44x44px` floating chip (`reading-familiar-mobile-chip`), enhanced with subtle mood indicators (floating `z` when `sleeping`, ear twitch when `celebrating`, gentle breathing when `reading` — all disabled under `reducedMotion`).
   - Upgrade `[data-testid="reading-familiar-mobile-popover"]` so when expanded on mobile it renders the **same full-body animated cat SVG** (`viewBox="0 0 56 56"` with `.familiar-body`, `.familiar-ear-right`, `.familiar-yarn`, `.familiar-sleep-z`), `moodLabel()`, `statusMessage()`, and `activeBookTitle()` (when `hasTodayActivity() && activeBookTitle()`) as the desktop card.
   - Extract any duplicated cat SVG markup cleanly (e.g., `@let` / shared `<ng-template #familiarFullCat>` inside `reading-familiar.html`) to keep the template modular and under 400 lines.

## Acceptance Criteria & Verification

- Mobile dock active/hover highlight hugs the rounded outer edge on Home (left) and Menu (right) across `feline`, `editorial`, and `minimal` themes.
- Mobile `<app-top-header>` displays the search placeholder text inside a `flex-1` bar with zero overflow at `320px`, `375px`, and `412px`.
- Mobile Reading Familiar expanded card displays the full-body animated cat SVG + active book title, and respects `html[data-reduced-motion='reduce']` and `prefers-reduced-motion: reduce`.
- Vitest specs updated/added for `bottom-nav`, `top-header`, and `reading-familiar` (`npm run test:file`).
- Run `npm run verify:fast:quiet` and mark Task 30F.1 `[x]` in `docs/tasks/phase-30/phase-30f-mobile-ux-polish-presets-and-instant-explore/index.md`.
