---
name: responsive-mobile-design
description: On-demand responsive breakpoint recipes (320px-1280px), asymmetric shell rules, modal scroll-lock/focus snippets, and WCAG 2.1 AA touch ergonomics. Activate when building or modifying UI components, cards, toolbars, or modals.
---

# Responsive & Accessible UI Recipes (On-Demand Reference)

> Core mobile-first rules are already loaded in `AGENTS.md`. Use this skill for layout recipes and modal accessibility patterns.

## 1. Breakpoint & Overflow Guardrails

- **Asymmetric Shell (`768px / md`):** `<app-sidebar>` uses `hidden md:flex` (`68px` collapsed / `240px` expanded), and `<app-bottom-nav>` uses `md:hidden`. The shared `<app-top-header>` follows `showTopHeader()`, and `<main>` gets dock clearance from `mainOffsetClasses()`. See `src/app/app.html`.
- **Ultra-Small Viewports (`320px–359px`):** Use `min-w-0` + `truncate` or `line-clamp-2` on flex/grid text children so long titles never push `scrollWidth > clientWidth`. Stack media cards vertically below `360px` (`max-[359px]:flex-col`).
- **Touch Ergonomics & Viewport:** Interactive controls require $\ge 44\times44\text{px}$ hit targets (`min-h-11 min-w-11` or equivalent padding) and $\ge 8\text{px}$ (`gap-2`) separation. Use `100dvh` instead of `100vh` on overlays.

## 2. Accessible Modal & Drawer Pattern

1. **Host Escape Binding:** `host: { '(document:keydown.escape)': 'onEscape()' }`.
2. **Backdrop Click Guard:** Close only when `event.target === event.currentTarget`.
3. **Reference-Counted Scroll Lock:** Call `this.uiState.acquireScrollLock()` on modal open and `this.uiState.releaseScrollLock()` in `ngOnDestroy()`.
4. **Programmatic Focus:** Focus via `viewChild()` inside `afterNextRender()` or `queueMicrotask()`. Gate text-field autofocus with `shouldAutofocusTextInput()` as required by [the project rules](../../../AGENTS.md#6-anti-regression-guardrails).
5. **Collapsible Panels / Drawers:** Animate height smoothly using CSS Grid row transitions (`grid-rows-[0fr]` $\leftrightarrow$ `grid-rows-[1fr]` with `transition-[grid-template-rows] duration-200` and inner `overflow-hidden`) instead of `transition-all`.

## 3. UI Symmetry, Wrapping & Scroll Aesthetics

- **Full-Width Button & Control Bar Symmetry (No Orphan Wraps):**
  - Action bars in modals, widgets, and page headers (e.g., Quote Recall, `/about` hero, `/explore` controls, inline page-update bars) MUST span symmetrically across mobile viewports (`375px–412px`, including Pixel 10).
  - Never allow a single orphan button to wrap awkwardly onto a second row. Keep inline `label + input + CTA` rows on one line at `>= 360px` (stacking symmetrically only below `360px`), and use equal-width grids (`grid-cols-2` / `grid-cols-3`) or balanced flex rows for multi-button strips.
- **Pre-Collision Intermediate Breakpoints (`~750px–780px`):**
  - Do not rely blindly on `sm:` (`640px`) when multi-button header clusters sit beside subtitles (e.g., `/stats`). Use container or custom width breakpoints (`@[750px]:` / `min-[780px]:`) so controls stack cleanly **before** colliding with text.
- **Single-Row Horizontal Shelves (Modern Scrollbar-Free UX):**
  - Curated horizontal strips (e.g., 5-book shelves) MUST stay on a single row as width narrows (scaling card width smoothly rather than wrapping to a second line), hide ugly native scrollbars (`.no-scrollbar`), and signal overflow with subtle edge fade gradients and/or unobtrusive desktop chevrons while preserving native mobile touch swipe.
- **Compact Modals & Calendar Cells:**
  - Mini-calendars and single-day detail modals MUST use bounded compact sizing (`max-w-md` for day modals; fixed compact cells for 30-day grids) instead of stretching to full container width.
- **Keyboard Shortcut `<kbd>` Keycap Differentiation:**
  - Shortcut hints MUST always render keys inside distinct styled `<kbd>` badges (`border`, `bg-surface`, `font-mono`, subtle shadow) clearly separated from their action labels.
