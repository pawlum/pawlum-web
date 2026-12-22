# Phase 33: Audiobook Engine, Smart Background Player & Media Session Controls

- **Status:** Future Roadmap Concept (Pending `/grill-me`)
- **Target Scope:** 100% Open-Source Local-First Web (`AGPL-3.0`)
- **Primary Goal:** Bring first-class Local-First audiobook support with parity to the integrated eBook engine—including multi-format local audio storage, chapter-aware playback, lock-screen / OS notification controls via the Media Session API, automatic reading-session tracking, and optional eBook-to-Audiobook progress synchronization.

---

## Planned Workstreams

1. **Multi-Format Local Audiobook Storage & Metadata Extraction (IndexedDB):**
   - Add an isolated binary store (`audiobookFiles`) plus lightweight `audiobookMetadata` store in IndexedDB (never calling `getAll()` on binaries at startup), with cascade deletion, `StorageQuotaInspector` quota breakdown, _"Delete audio file only"_ action, and optional `.ZIP` backup portability.
   - Support common DRM-free audio formats (`MP3`, `M4B` with chapter markers, `M4A`, `OGG`, `OPUS`, `WAV`, `FLAC`) and multi-file chapter folders/bundles.
   - Parse embedded ID3/MP4 tags (duration, narrator, chapter titles/timestamps, cover art) 100% client-side.

2. **Smart Background Player & Persistent Mini-Player:**
   - Persistent floating mini-player bar across routes so playback continues uninterrupted while browsing `/`, `/books`, `/series`, or `/stats`, plus a dedicated full-screen editorial player view (`/listen/:id`).
   - Playback controls: variable speed (`0.5×`–`3.0×` with pitch preservation), skip back/forward (`10s`/`15s`/`30s`), chapter scrubber & chapter list drawer, audio bookmarks/timestamps, sleep timer (minutes or end-of-chapter), and auto-rewind after long pauses.

3. **OS Notification, Lock-Screen & Hardware Controls (`Media Session API`):**
   - Integrate `navigator.mediaSession` with book title, author/narrator, cover artwork, playback state, and position state (`setPositionState`) so Android, iOS, macOS, Windows, and Linux display native media notifications, lock-screen controls, and Bluetooth/headset play/pause/seek actions even when the browser tab is backgrounded.

4. **Automatic Session Logging & eBook Progress Synchronization:**
   - Automatically log active listening time into `ReadingLog` (respecting `AppPreferencesService` settings and `pagehide` flush).
   - Provide optional proportional progress synchronization between an attached **eBook** and **Audiobook** on the same `Book` record (mapping listening `%` $\leftrightarrow$ `progressFraction` / projected physical `currentPage`).

5. **Settings & Accessibility Governance (`AGENTS.md` Rule 11):**
   - Expose default playback speed, skip intervals, auto-rewind, and auto-logging toggles in `/settings?tab=catalog`, indexed in `SETTINGS_SEARCH_ENTRIES`, with full `reducedMotion` and `offlineMode` compliance.
