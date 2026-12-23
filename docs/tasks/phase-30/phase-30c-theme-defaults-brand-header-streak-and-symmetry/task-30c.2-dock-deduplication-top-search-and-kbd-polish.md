# Task 30C.2: Desktop Dock `+ Add Book` Deduplication, Top-Dock Search Alignment & Command Palette `<kbd>` Keycap Polish

## Objective

Eliminate the duplicate desktop `+ Add Book` button in `SidebarComponent` whenever `<app-top-header>` is actively shown, align the `<app-top-header>` desktop search bar flush left when the dock is positioned at `top`, and style `<app-command-palette>` footer shortcut hints as distinct `<kbd>` keycaps separated from their action labels.

---

## Target Files & Line Pointers

- `src/app/core/components/sidebar/sidebar.ts` (`L56-L108`) & `sidebar.html` (`L51-L67` vertical CTA, `L314-L323` horizontal CTA) — Conditionally hide the desktop `+ Add Book` button when `<app-top-header>` is active on the current route.
- `src/app/shared/components/top-header/top-header.ts` (`L8-L13` `isPrimaryHeaderRoute`, `L43-L70`) & `top-header.html` (`L7-L55`) — Move/share `isPrimaryHeaderRoute` in `@core/utils/` (so `@core/components/sidebar` never imports `@shared/`!) and align the desktop search trigger flush left when `dockPosition.desktopPosition() === 'top'`.
- `src/app/core/components/command-palette/command-palette.html` (`L109-L115`) — Replace plain text footer hints (`↑↓`, `Enter`, `Esc`) with `<kbd>` keycap badges clearly separated from their action labels.
- Unit specs:
  - `src/app/core/components/sidebar/sidebar.spec.ts`
  - `src/app/shared/components/top-header/top-header.spec.ts`
  - `src/app/core/components/command-palette/command-palette.spec.ts`

---

## Implementation Requirements

1. **Layer-Safe Route Helper & Desktop Dock Deduplication:**
   - Extract `isPrimaryHeaderRoute(url: string): boolean` into `src/app/core/utils/header-route.utils.ts` (and re-export from `top-header.ts` for backward compatibility). This preserves Clean Architecture boundaries (`@core/` never imports `@shared/`).
   - In `SidebarComponent`, inject `AppPreferencesService`, track reactive `currentUrl` via `Router.events` (`NavigationEnd` + initial `this.router.url`), and expose:
     ```ts
     protected readonly showAddBookCta = computed(
       () => !(this.appPreferences.showTopHeader() && isPrimaryHeaderRoute(this.currentUrl()))
     );
     ```
   - Guard both the vertical sidebar CTA block (`sidebar.html` `L51-L67`) and the horizontal floating dock CTA button (`sidebar.html` `L314-L323`) with `@if (showAddBookCta())`.
   - Keep `+ Add Book` visible on `/settings` and `/about`, when `showTopHeader` is `false`, and permanently in mobile `BottomNavComponent`.
2. **Top-Dock Left-Aligned Search Bar:**
   - In `TopHeaderComponent`, compute `isTopDock = computed(() => this.dockPosition.desktopPosition() === 'top')`.
   - On desktop when `isTopDock()` is `true` (and `showDesktopLogo()` is `false`), ensure the left brand container does not occupy centering space on `md:` (e.g., render the desktop logo wrapper only when `showDesktopLogo()` or collapse empty left wrapper on `md:hidden` when `!showDesktopLogo()`) and align the desktop search button flush to the left margin (`md:mr-auto`) instead of centered.
   - Preserve centered/balanced alignment when `desktopPosition` is `'left'`, `'right'`, or `'bottom'`.
3. **Command Palette `<kbd>` Keycap Polish:**
   - In `command-palette.html` (`L109-L115`), wrap each shortcut hint in `<span class="inline-flex items-center gap-1.5">` with a styled `<kbd class="inline-flex min-w-[1.5rem] items-center justify-center rounded-md border border-subtle bg-surface px-1.5 py-0.5 font-mono text-[0.65rem] font-semibold text-ink shadow-2xs">` followed by a separate `<span>` for the action label (`navigateHint`, `selectHint`, `closeHint`).
4. **Tests:**
   - `sidebar.spec.ts`: hides desktop `+ Add Book` on `/` when `showTopHeader` is `true` (both vertical & horizontal dock); shows it on `/settings`, `/about`, and when `showTopHeader` is `false`.
   - `top-header.spec.ts`: applies flush-left search alignment (`md:mr-auto` / no empty left spacer) when `desktopPosition() === 'top'`.
   - `command-palette.spec.ts`: renders 3 distinct `<kbd>` keycaps (`↑↓`, `Enter`, `Esc`) separated from their labels.

---

## Acceptance Criteria

- Desktop dock never shows a duplicate `+ Add Book` button on primary routes when `<app-top-header>` is enabled, while non-header routes and mobile `BottomNav` retain it.
- Top-dock mode aligns the `<app-top-header>` desktop search trigger cleanly to the left margin.
- Command Palette footer shortcuts display crisp `<kbd>` chips visually distinct from their action text.
- `npm run test:file` on the 3 specs and `npm run verify:fast:quiet` pass.
