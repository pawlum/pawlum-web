# Task 33B.3 — Automatic Session Logging, eBook↔Audiobook Sync, Phase 33B E2E & Final `v3.6.0` Doc Sync

- **Phase:** 33B (Smart Background Player, Media Session API, Mini-Player, `/listen/:id` & Session Sync)
- **Status:** Completed (`v3.6.0`)
- **Recommended Model:** Gemini 4 Neon (Medium) — `ReadingLog` integration, eBook/physical sync math, multi-viewport Playwright E2E, and final Tier-2 doc sync.

---

## Objective

Complete the Phase 33B audiobook listening experience by automatically logging active listening sessions into `ReadingLog`, enabling optional proportional progress sync between an attached eBook and Audiobook on the same `Book`, validating the full player + mini-player + sync flows across desktop and mobile viewports (`320px`, `375px`, `412px`, `1280px`), and completing the final Tier-2 documentation sync for **`v3.6.0`**.

---

## Target Files & Line Pointers

- **Automatic Session Logging:**
  - `src/app/features/audiobook/services/audiobook-session-tracker.service.ts` (+ `.spec.ts`) — Tracks active playing elapsed time (ignoring paused time), flushes `ReadingLog` entries (minimum threshold e.g. `>= 1 min` or accumulated partial minutes) on pause, book switch, player close, and `window` `pagehide`, honoring `appPreferences.trackReadingTime()` and `appPreferences.audiobookAutoLogSessions()`.
  - Auto-transition book `status` from `'pending'` → `'reading'` on first meaningful playback (and prompt completion / `RatingReminderService` when playback reaches end of audiobook).
- **Optional eBook ↔ Audiobook Progress Sync:**
  - `src/app/domain/books/utils/audiobook-sync.utils.ts` (+ `.spec.ts`) — Pure helper computing proportional progress mapping (`listeningFraction` ↔ `ebook.progressFraction` ↔ projected physical `Book.currentPage` via `ebook-sync.utils.ts` bounds) without ever mutating `Book.totalPages`.
  - Wire into `AudiobookPlayerService` (push progress when `audiobookSyncWithEbook()` is enabled) and offer a 1-click **"Sync from eBook position (XX%)"** / **"Sync from Audiobook position (XX%)"** prompt when switching formats with a >2% delta.
- **Playwright E2E (`tests/e2e/phase-33b-audiobook-player-and-listen.spec.ts`):**
  - Multi-viewport spec (`320px`, `375px`, `412px`, `1280px`) generating a tiny valid synthetic `.wav` buffer in-memory covering:
    1. Launching `/listen/:id` from `BookDetailModal` and `CurrentlyReadingHero`, verifying immersive shell hiding, cover + `--book-tint`, speed control, skip controls, chapter drawer, adding/jumping to an audio bookmark, and activating Sleep Timer.
    2. Navigating back to `/` and `/books` while playing, verifying `<app-audiobook-mini-player>` persists cleanly above `<app-bottom-nav>` with `0px` horizontal overflow and zero overlap with `<app-reading-familiar>`.
    3. Verifying automatic `ReadingLog` flush on pause/unload and optional eBook ↔ Audiobook sync.
    4. Asserting zero console errors, zero uncaught page errors, and zero CSP violations.
- **Final Tier-2 Doc Sync (`v3.6.0`):**
  - `docs/tasks/phase-33/phase-33b-background-player-media-session-and-listen-ui/index.md` — Mark all tasks `[x]` and status `Completed (v3.6.0)`.
  - `docs/TASKS.md` — Move Phase 33B to `Completed Phases (Archive & Changelog)` under `v3.6.0`.
  - `docs/ROADMAP.md` — Prune Phase 33 (33A & 33B) from upcoming phases and keep Phases 34–37 cleanly aligned.
  - `CONTEXT.md` — Add `/listen/:id` route and `features/audiobook/` semantic source map.
  - `docs/DESIGN_SYSTEM.md` — Document `<app-audiobook-mini-player>` stacking rules and `/listen/:id` immersive layout tokens.
  - `README.md` & `README.es.md` — Highlight Local-First Audiobook Engine & Media Session controls.

---

## Requirements & Invariants

1. **No Double-Counting:** Paused time or repeated `pagehide` events MUST NEVER duplicate `ReadingLog` minutes.
2. **Physical Page Integrity:** Proportional eBook ↔ Audiobook sync MUST NEVER overwrite `Book.totalPages`.
3. **Version Lock:** Keep `package.json` and `package-lock.json` at **`3.6.0`** (explicit user decision: Phase 32 Saga Overhaul + Phase 33A/33B Audiobook Engine ship together under `v3.6.0`).

---

## Verification

- Unit tests: `audiobook-session-tracker.service.spec.ts`, `audiobook-sync.utils.spec.ts`.
- Full gates: `npm run verify:quiet` AND `npm run test:e2e`.
