# Phase 33A: Audiobook Storage (IndexedDB v10), Metadata Extractor, Attach UI, Portability & Settings

- **Status:** Ready for Implementation (Approved Plan)
- **Version Target:** `3.6.0` (bundled into the major `v3.6.0` release alongside Phase 32 & Phase 33B; do NOT bump `package.json` version)
- **Branch:** `feat/phase-33a-audiobook-storage-metadata-and-portability` (from `develop`)
- **Target Scope:** 100% Open-Source Local-First Web (`AGPL-3.0`)
- **Primary Goal:** Build the complete Local-First persistence, extraction, attachment, portability, and settings foundation for multi-format and multi-track audiobooks (`MP3`, `M4B`, `M4A`, `OGG`, `OPUS`, `WAV`, `FLAC`) — mirroring Phase 22A's clean separation from the interactive player (Phase 33B).

---

## Locked Design Decisions

1. **Isolated IndexedDB v10 Storage (`audiobookFiles` + `audiobookMetadata`):**
   - Upgrade `bookstackDB` from `v9` to `v10`, adding `audiobookFiles` (`keyPath: 'id'`, index `by_bookId`) for single-file or multi-track audio blobs and `audiobookMetadata` (`keyPath: 'bookId'`) for lightweight summaries, chapters, playback position, and audio bookmarks.
   - **Never call `getAll()` on `audiobookFiles` at startup**; hydrate only lightweight metadata/index records.
   - Support single-file DRM-free formats (`MP3`, `M4B`, `M4A`, `OGG`, `OPUS`, `WAV`, `FLAC`) as well as multi-file chapter bundles with user-reorderable tracks.
   - Pre-flight storage quota check (`navigator.storage.estimate()`) before saving large audio payloads, `StorageQuotaInspector` per-book audio breakdown, `"Delete audio files only"` action, `DataHealthService` orphan cleanup, ACID cascade deletion on book removal (with 5-second Undo), and full `factoryResetAllData()` cleanup.
2. **100% Client-Side Lazy Metadata & Chapter Extraction:**
   - Lazy-load audio tag parsing only when attaching audio so the initial bundle stays lean.
   - Extract duration, narrator/artist, title, embedded cover art, and embedded chapter markers (`.m4b`/`.m4a` `chpl`/`ilst` atoms, ID3v2 tags/chapters, or multi-track filenames as chapters).
   - Respect physical `Book.totalPages` (never overwrite user-entered physical pages).
3. **Opt-In `.ZIP` Portability & `/settings` Governance:**
   - JSON/`.ZIP` backups always include lightweight `audiobookMetadata` (chapters, playback position, bookmarks); binary `audiobookFiles` are **excluded by default** (`includeAudiobooks: false`) with an explicit opt-in toggle in `/settings?tab=data` + SHA-256 `integrity.json` & Web Worker parity.
   - Full `/settings?tab=catalog` audiobook preferences persisted in `AppPreferencesService` + Zod v4 bounds, registered in `SETTINGS_SEARCH_ENTRIES`, and translated in `es` + lazy `en`.
   - Zero dead UI buttons: the `"Listen"` CTA linking to `/listen/:id` is wired in **Phase 33B** once the player route exists.

---

## Atomic Tasks

- [x] **[Task 33A.1 — IndexedDB v10 Audiobook Binary Storage, Domain Models, Zod Schemas & Storage Lifecycle](./task-33a.1-idb-v10-audiobook-storage-and-models.md)**
- [x] **[Task 33A.2 — Lazy Audio Metadata & Chapter Extractor, Attach Modal & Catalog/Detail Integration](./task-33a.2-audio-metadata-extractor-and-attach-ui.md)**
- [ ] **[Task 33A.3 — `.ZIP`/JSON Portability, `/settings` Governance, Phase 33A E2E & Tier-2 Sync](./task-33a.3-portability-settings-and-33a-e2e.md)**
