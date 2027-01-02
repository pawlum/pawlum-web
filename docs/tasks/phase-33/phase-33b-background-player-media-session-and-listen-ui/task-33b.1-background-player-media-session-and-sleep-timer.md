# Task 33B.1 — Smart Background Player Engine, Media Session API, Sleep Timer & Audio Bookmarks

- **Phase:** 33B (Smart Background Player, Media Session API, Mini-Player, `/listen/:id` & Session Sync)
- **Status:** Pending
- **Recommended Model:** Gemini 4 Neon (Medium) — Audio playback state machine, `HTMLAudioElement` lifecycle, `Media Session API`, sleep timer fade-out, and persistence.

---

## Objective

Implement the root-level `AudiobookPlayerService` so audiobooks play seamlessly across routes and in background tabs, with pitch-preserved variable speed (`0.5×`–`3.0×`), smart auto-rewind after pauses, multi-track chapter progression, Sleep Timer (duration or end-of-chapter with smooth fade-out), timestamped audio bookmarks, and full OS lock-screen / notification controls via `navigator.mediaSession`.

---

## Target Files & Line Pointers

- **New Player Feature Services & Utils (`src/app/features/audiobook/`):**
  - `src/app/features/audiobook/models/audiobook-player.model.ts` — `PlayerPlaybackState`, `SleepTimerMode` (`'off' | 'minutes' | 'end-of-chapter'`), `SleepTimerState`, `ActiveAudiobookState`.
  - `src/app/features/audiobook/utils/audiobook-playback.utils.ts` (+ `.spec.ts`) — Pure helpers for global-time ↔ `(trackIndex, trackOffsetSec)` mapping, active chapter resolution, remaining chapter/book time (adjusted by `playbackRate`), and auto-rewind calculation.
  - `src/app/features/audiobook/utils/media-session-bridge.utils.ts` (+ `.spec.ts`) — Safe `navigator.mediaSession` wrapper (feature-detected, zero crashes in SSR/jsdom/unsupported browsers) setting `MediaMetadata` (title, author/narrator, saga, resolved cover `artwork`), `playbackState`, `setPositionState`, and registering `play`, `pause`, `seekbackward`, `seekforward`, `previoustrack`, `nexttrack`, `seekto`.
  - `src/app/features/audiobook/services/audiobook-player.service.ts` (+ `.spec.ts`) — `providedIn: 'root'` Signal-based engine managing:
    - Single `HTMLAudioElement` with `preservesPitch = true` (and `webkitPreservesPitch` / `mozPreservesPitch` fallbacks) and strict `ObjectURL` revocation on track switch / close / `DestroyRef`.
    - Playback controls: `loadBook(bookId, autoPlay?)`, `togglePlay()`, `play()`, `pause()`, `seekToGlobalSeconds(sec)`, `skipBackward()`, `skipForward()`, `jumpToChapter(chapterIndex)`, `setPlaybackRate(rate)` (`0.5`–`3.0`, step `0.05`/`0.1`), `setVolume(0..1)`, `closePlayer()`.
    - **Auto-Rewind:** when resuming after being paused longer than `120s`, rewind by `appPreferences.audiobookAutoRewindSeconds()` (default `5s`, configurable `0`–`30s`).
    - **Sleep Timer:** countdown timer (`15`/`30`/`45`/`60` min or custom) + `'end-of-chapter'` mode; last 10 seconds smoothly ramp volume down to `0` before pausing and restoring volume for the next play.
    - **Audio Bookmarks:** `addBookmark(label?, note?)`, `removeBookmark(bookmarkId)`, `jumpToBookmark(bookmarkId)` persisted into `audiobookMetadata` and `Book.audiobook`.
    - **Position Persistence:** throttled persistence every ~10s during playback + immediate flush on `pause`, `ended`, track change, and `pagehide`.

---

## Requirements & Invariants

1. **Zero `BehaviorSubject`:** All reactive state exposed as `Signal` / `computed()` (e.g., `activeBookId`, `isPlaying`, `currentGlobalSeconds`, `totalDurationSeconds`, `progressFraction`, `activeChapter`, `playbackRate`, `sleepTimer`, `bookmarks`).
2. **Memory & Timer Hygiene:** Every `ObjectURL`, `setInterval`/`setTimeout`, and `HTMLAudioElement` listener MUST be cleaned up on `closePlayer()` and `DestroyRef.onDestroy()`.
3. **Media Session Resilience:** Guard `setPositionState` against `NaN`/`Infinity`/`position > duration` (which throws `TypeError` in Chromium/Safari).
4. **Offline & Cover Resolution:** Resolve cover artwork via `CoverBlobService` (`idb-cover://` → `ObjectURL` / data URL) without firing remote requests when `offlineMode()` is true.

---

## Verification

- Unit tests: `audiobook-playback.utils.spec.ts`, `media-session-bridge.utils.spec.ts`, `audiobook-player.service.spec.ts` (mocking `HTMLAudioElement` & `navigator.mediaSession`).
- Run `npm run verify:quiet` before committing.
