# Phase 33B: Smart Background Player, Media Session API, Mini-Player, `/listen/:id` & Session Sync

- **Status:** Planned (Follows Phase 33A)
- **Version Target:** `3.6.0` (final sub-phase bundled into the major `v3.6.0` release alongside Phase 32 & Phase 33A; do NOT bump `package.json` version)
- **Branch:** `feat/phase-33b-background-player-media-session-and-listen-ui` (from `develop` after Phase 33A is merged)
- **Target Scope:** 100% Open-Source Local-First Web (`AGPL-3.0`)
- **Primary Goal:** Deliver the interactive Local-First audiobook listening experience on top of Phase 33A's storage & settings foundation — including the root `AudiobookPlayerService` (`HTMLAudioElement` + `Media Session API` + Sleep Timer + audio bookmarks), persistent cross-route `<app-audiobook-mini-player>`, immersive editorial `/listen/:id` view, automatic `ReadingLog` tracking, optional eBook ↔ Audiobook progress synchronization, and multi-viewport Playwright E2E coverage.

---

## Locked Design Decisions

1. **Smart Background Player & `Media Session API`:**
   - Root singleton `AudiobookPlayerService` (Angular Signals only, no `BehaviorSubject`) backed by `HTMLAudioElement` with `preservesPitch = true`, variable speed (`0.5×`–`3.0×`), configurable skip backward/forward (`10s`/`15s`/`30s`), seamless multi-track transitions, auto-rewind after long pauses (`> 2 min` → rewind `0s`–`30s`), Sleep Timer (`15`/`30`/`45`/`60` min, custom, **"End of chapter"**, optional 10s smooth volume fade-out), and timestamped audio bookmarks/notes.
   - Full `navigator.mediaSession` integration (title, author/narrator, cover artwork via `CoverBlobService`, playback state, guarded `setPositionState`, and lock-screen / notification / Bluetooth headset action handlers).
2. **Persistent Mini-Player & Immersive `/listen/:id` View:**
   - Persistent floating `@defer` `<app-audiobook-mini-player>` across non-immersive routes, docking cleanly above mobile `<app-bottom-nav>` (`320px–412px`), respecting desktop 4-edge `SidebarComponent`, and signaling `hasFamiliarOverlayAbove()` so `<app-reading-familiar>` never overlaps.
   - Dedicated lazy-loaded `/listen/:id` view hiding global shell (`isImmersiveRoute()` covering `/reader/:id` and `/listen/:id`), featuring `100dvh` layout, `--book-tint` ambient wash (`adaptiveCoverTint`), thumb-friendly controls (`>= 44×44px`), optional Feline yarn-thread scrubber motif when `themePack() === 'feline'` (strictly honoring `reducedMotion`), and `@defer` drawers for Chapters, Bookmarks, Speed, and Sleep Timer.
   - Wire **"Listen"** CTAs in `BookDetailModal` and `CurrentlyReadingHero`.
3. **Automatic Session Logging & Optional eBook ↔ Audiobook Sync:**
   - Automatic active listening time logging into `ReadingLog` with pause/unload/`pagehide` flush, auto-transitioning `'pending'` → `'reading'` and triggering `RatingReminderService` on completion.
   - Optional proportional progress sync between an attached eBook and Audiobook on the same `Book` (`listening %` ↔ `progressFraction` / projected physical `currentPage`) without ever overwriting `Book.totalPages`.

---

## Atomic Tasks

- [x] **[Task 33B.1 — Smart Background Player Engine, Media Session API, Sleep Timer & Audio Bookmarks](./task-33b.1-background-player-media-session-and-sleep-timer.md)**
- [ ] **[Task 33B.2 — Persistent Floating Mini-Player, Immersive `/listen/:id` View & Listen CTAs](./task-33b.2-mini-player-and-listen-page-ui.md)**
- [ ] **[Task 33B.3 — Automatic Session Logging, eBook↔Audiobook Sync, Phase 33B E2E & Final `v3.6.0` Doc Sync](./task-33b.3-session-logging-sync-33b-e2e-and-doc-sync.md)**
