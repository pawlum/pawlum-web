# Task 30A.4: Lightweight Contextual Top Header Bar (Desktop & `320px+` Mobile)

## Objective

Introduce a sleek, unobtrusive **Contextual Top Header Bar** (`TopHeaderComponent`) mounted in the root shell for the 5 primary reading workspaces (`/`, `/books`, `/series`, `/explore`, `/stats`)—automatically hidden on `/reader/:id`, `/settings`, and `/about`—giving instant 1-click access to global search (`Ctrl+K`), current reading streak, and `+ Add Book` without duplicating dock controls or crowding mobile viewports (`320px+`).

---

## Target Files & Line Pointers

- `src/app/core/components/top-header/top-header.ts` (new), `top-header.html` (new), `top-header.spec.ts` (new) — Standalone `OnPush` component consuming `ThemeService`, `DockPositionService`, `KeyboardShortcutsService`, `BooksService` (or emitted events / service facade without violating `@core` → `@domain`/`@features` boundaries—see Architecture Note below!).
- **Clean Architecture Boundary Check (`AGENTS.md` Section 6):**
  - Remember: `@core/*` MUST NEVER import `@domain/*` or `@features/*`!
  - Either place `TopHeaderComponent` under `src/app/shared/components/top-header/` (or inject inputs from `App` / a lightweight `ShellHeaderStateService` in `@core` updated by `App` or `Dashboard`/`ReadingStatsService`—passing `[currentStreak]`, `(openSearch)`, `(openAddBook)` as inputs/outputs from `App` keeps `TopHeaderComponent` 100% pure and boundary-safe!).
- `src/app/app.ts` (`L1-L203`) & `src/app/app.html` (`L1-L141`) — Mount `<app-top-header>` conditionally when `showTopHeader()` is `true` (active preference `showTopHeader` AND current route is one of `/`, `/books`, `/series`, `/explore`, `/stats`). Ensure `<main>` top padding/margins coordinate cleanly with `top` dock vs `bottom`/`left`/`right` dock.
- `src/app/core/models/app-preferences.model.ts`, `src/app/core/schemas/app-preferences.schema.ts`, `src/app/core/services/app-preferences.service.ts` — Add `showTopHeader: boolean` (default `true`, Zod-validated, backup-portable).
- `src/app/features/settings/components/settings-preferences-section/` & `settings-search-entries-core.ts` & `src/app/core/i18n/domains/` — Expose the **"Show top quick-action bar"** toggle in `/settings` (Rule 11), with `es`/`en` labels and search entry.

---

## Implementation Requirements

1. **Zero Visual Clutter & Zero Unimplemented Gimmicks:**
   - **Include:**
     - Left: `<app-brand-logo [showWordmark]="true" />` on desktop **only when the desktop dock is positioned at `bottom`** (hidden when dock is `left`, `right`, or `top` so the brand logo is never shown twice); compact `<app-brand-logo [size]="28" />` on mobile (`< md`).
     - Center (Desktop `md+`): Interactive search trigger button styled like a clean search bar (`"Buscar libros, autores, sagas..."` + `<kbd>Ctrl K</kbd>` pill) that opens `CommandPaletteComponent`.
     - Right:
       - Subtle live **Reading Streak pill** (links to `/stats`, shows current streak days if `>= 1` or compact start-streak hint, `tabular-nums`).
       - Primary **`+ Añadir libro`** CTA button (`bg-accent text-white`, opens `BookCreateModal`).
   - **Strictly Exclude:** No promotional banners, no XP/level badges, no points, no store/profile links.
2. **Responsive `320px–1280px+` Ergonomics:**
   - On mobile (`< 768px`), render a single clean `56px` row: `[Logo] [spacer] [Search 44x44 icon btn] [Compact 🔥N pill] [+ 44x44 icon btn]`. Zero wrapping, zero horizontal overflow down to `320px`.
   - When the mobile `BottomNavComponent` is snapped to `top`, stack or auto-offset cleanly so the two bars never overlap.
   - Respect `reducedMotion` on all hover/focus transitions (no `transition-all`).
3. **Tests:**
   - Unit/component tests in `top-header.spec.ts` verifying route visibility rules (shown on `/`, `/books`, `/series`, `/explore`, `/stats`; hidden on `/reader/:id`, `/settings`, `/about`), dock-edge logo deduplication, search trigger, `+ Add Book` click, streak pill display, and `showTopHeader: false` suppression.

---

## Acceptance Criteria

- Clean Architecture boundary (`@core` never imports `@domain`/`@features`) holds with zero ESLint violations.
- Top header renders cleanly on primary workspaces, hides automatically on `/reader/:id`, `/settings`, and `/about`, deduplicates the logo against dock position, and has zero overflow at `320px`, `375px`, and `1280px`.
- `npm run test:file -- src/app/shared/components/top-header/top-header.spec.ts` and `npm run verify:fast:quiet` pass.
