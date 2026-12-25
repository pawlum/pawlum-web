# Task 33B.2 — Persistent Floating Mini-Player, Immersive `/listen/:id` View & Listen CTAs

- **Phase:** 33B (Smart Background Player, Media Session API, Mini-Player, `/listen/:id` & Session Sync)
- **Status:** Pending
- **Recommended Model:** Gemini 4 Neon (Medium) — Responsive shell stacking (`320px–1280px`), dock/familiar clearance, `/listen/:id` editorial UX, and Feline motif parity.

---

## Objective

Build the persistent floating `<app-audiobook-mini-player>` so playback stays accessible across all primary routes without colliding with the mobile dock, desktop sidebar, or Reading Familiar; create the lazy-loaded immersive `/listen/:id` editorial player view with chapter scrubbing, thumb-friendly controls, `@defer` drawers (Chapters, Bookmarks, Speed, Sleep Timer), and theme-pack parity; and wire **"Listen"** CTAs in `BookDetailModal` and `CurrentlyReadingHero`.

---

## Target Files & Line Pointers

- **Persistent Mini-Player:**
  - `src/app/features/audiobook/components/audiobook-mini-player/audiobook-mini-player.{ts,html}` (+ `.spec.ts`) — Compact floating bar displaying cover thumbnail (`ResolveCoverPipe`), book title + current chapter/time remaining, hairline progress bar, Skip Back, Play/Pause, Expand (`/listen/:id`), and Close (`>= 44×44px` buttons, `data-testid="audiobook-mini-player"`).
- **Immersive `/listen/:id` Page & `@defer` Drawers:**
  - `src/app/features/audiobook/pages/listen-page/listen-page.{ts,html}` (+ `.spec.ts`) — `100dvh` full-screen view:
    - Top bar: Back button, book/saga subtitle, Book Detail shortcut, Sleep Timer badge, Bookmarks toggle.
    - Center hero: Large cover art (`ResolveCoverPipe`) with ambient `--book-tint` wash (gated by `adaptiveCoverTint`), title, author & narrator, active chapter pill.
    - Scrubber & transport: Global/chapter scrubber (`<input type="range">` with `id`/`name`, accessible `aria-valuetext`), elapsed / remaining time (`tabular-nums`, adjusted for speed), Feline yarn-thread accent when `themePack() === 'feline'` (honoring `reducedMotion`), Prev Chapter · Skip Back · large Play/Pause · Skip Forward · Next Chapter controls.
    - Utility action strip: Speed (`1.0×`), Sleep Timer, Chapters (`N`), Add/View Bookmarks.
  - `@defer` drawers/sheets inside `src/app/features/audiobook/components/`:
    - `audiobook-chapters-drawer/audiobook-chapters-drawer.{ts,html}` — Chapter list with active indicator, durations, and 1-tap seek.
    - `audiobook-bookmarks-drawer/audiobook-bookmarks-drawer.{ts,html}` — Quick-add timestamped bookmark/note + list with jump & delete.
    - `audiobook-sleep-timer-sheet/audiobook-sleep-timer-sheet.{ts,html}` — Presets (`15m`, `30m`, `45m`, `60m`, End of Chapter, Custom) + live countdown & Cancel.
    - `audiobook-speed-sheet/audiobook-speed-sheet.{ts,html}` — Presets (`0.75×`, `1.0×`, `1.25×`, `1.5×`, `2.0×`) + fine slider (`0.5×`–`3.0×`).
- **Listen CTAs & Shell Wiring:**
  - `src/app/features/books/components/modals/book-detail-modal/book-detail-modal.{ts,html}` — Wire primary **"Listen"** CTA navigating to `/listen/:id` inside the Audiobook attachment card.
  - `src/app/features/dashboard/components/currently-reading-hero/` — Show a secondary **"Listen"** shortcut when the active book has an attached audiobook.
  - `src/app/app.routes.ts` (`L45-L58`) — Add lazy route `{ path: 'listen/:id', title: 'listen', loadComponent: () => import('./features/audiobook/pages/listen-page/listen-page').then((m) => m.ListenPageComponent) }`.
  - `src/app/core/routing/bookstack-title.strategy.ts` — Add localized `'listen'` route title.
  - `src/app/app.ts` (`L80-L120`) & `src/app/app.html` (`L1-L120`) — Generalize `isReaderRoute()` → `isImmersiveRoute()` (hiding `<app-sidebar>`, `<app-bottom-nav>`, `<app-top-header>`, and `<app-reading-familiar>` on both `/reader/:id` and `/listen/:id`), mount `@defer (when audiobookPlayer.hasActiveSession() && !isImmersiveRoute()) { <app-audiobook-mini-player /> }`, and include `audiobookPlayer.hasActiveSession()` in `hasFamiliarOverlayAbove()` so `<app-reading-familiar>` shifts cleanly out of the way.

---

## Requirements & Invariants

1. **Zero Overlap & `320px` Safety:** On mobile (`320px–412px`), `<app-audiobook-mini-player>` MUST sit cleanly above `<app-bottom-nav>` (or below when mobile dock is set to `top`) with safe-area insets and `0px` horizontal overflow. On desktop, respect `SidebarComponent` position (`left`/`right`/`top`/`bottom`).
2. **Reduced Motion & Adaptive Tint:** Every animation, hover transform, pulse, or tint wash MUST respect `html[data-reduced-motion='reduce']`, `@media (prefers-reduced-motion: reduce)`, and `appPreferences.adaptiveCoverTint()`.
3. **Keyboard & A11y:** Spacebar toggles play/pause on `/listen/:id` (when not typing in an input), Left/Right arrows skip, Escape closes active drawer, `focus-visible` rings everywhere, and `id`/`name` on all form controls.
4. **No `transition-all`:** Use explicit transition properties only.

---

## Verification

- Component tests: `audiobook-mini-player.spec.ts`, `listen-page.spec.ts`, and drawer specs.
- Run `npm run verify:quiet` before committing.
