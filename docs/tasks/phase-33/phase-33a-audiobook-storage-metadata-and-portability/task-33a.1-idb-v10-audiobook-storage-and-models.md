# Task 33A.1 — IndexedDB v10 Audiobook Binary Storage, Domain Models, Zod Schemas & Storage Lifecycle

- **Phase:** 33A (Audiobook Storage, Metadata Extractor, Attach UI, Portability & Settings)
- **Status:** Pending
- **Recommended Model:** Gemini 4 Neon (Medium) — IndexedDB v10 schema migration, ACID multi-store helpers, Zod v4 schemas, and cascade lifecycle.

---

## Objective

Introduce the Local-First persistence foundation for multi-format and multi-track audiobooks by upgrading `bookstackDB` to **IndexedDB v10** (`audiobookFiles` + `audiobookMetadata`), defining strict domain models and Zod v4 schemas, building `AudiobookStorageService`, and wiring cascade deletion, Undo restoration, `StorageQuotaInspector`, `DataHealthService`, `TabSyncService`, and `factoryResetAllData()`.

---

## Target Files & Line Pointers

- **New Core Models:**
  - `src/app/core/models/audiobook-storage.model.ts` — `AudiobookFormat` (`'mp3' | 'm4b' | 'm4a' | 'ogg' | 'opus' | 'wav' | 'flac'`), `SUPPORTED_AUDIOBOOK_EXTENSIONS`, `AUDIOBOOK_MIME_TYPES`, `AudiobookTrackRecord` (contains `blob: Blob`), `AudiobookTrackInfo` (`Omit<AudiobookTrackRecord, 'blob'>`), `AudiobookMetadataRecord`, `AudiobookStorageError`.
- **New Domain Models & Schemas:**
  - `src/app/domain/books/models/audiobook.model.ts` — `AudiobookChapter`, `AudiobookBookmark`, `AudiobookSummary`, `AudiobookExtractedMetadata`.
  - `src/app/domain/books/schemas/audiobook.schema.ts` — Zod v4 schemas (`import * as z from 'zod'`) with strict `.min()`/`.max()` bounds on all strings, timestamps, chapters, and bookmarks.
  - `src/app/domain/books/services/audiobook-storage.service.ts` (+ `.spec.ts`) — Signal-backed lightweight index (`audiobookIndex`, `totalBytes`, `fileCount`) never calling `getAll()` on binary blobs at startup.
- **Modified Core Storage & Schema Files:**
  - `src/app/core/utils/indexeddb-client.utils.ts` (`L5-L70`) — Add `audiobookFilesStoreName` (`keyPath: 'id'`, index `['by_bookId']`) and `audiobookMetadataStoreName` (`keyPath: 'bookId'`).
  - `src/app/core/utils/storage-adapter-binary.utils.ts` (`L1-L205`) — Add multi-track IDB CRUD helpers (`getAudiobookTracksByBookIdFromIdb`, `getAudiobookTrackBlobFromIdb`, `putAudiobookBundleToIdb`, `deleteManyAudiobooksFromIdb`, `listAudiobookMetadataFromIdb`, `clearAudiobooksFromIdb`).
  - `src/app/core/services/storage-adapter.service.ts` (`L60-L120`) — Bump `dbVersion = 10`, `objectStoresCount: 11`, expose `audiobookFilesStoreName` & `audiobookMetadataStoreName` and typed public methods.
  - `src/app/domain/books/models/book.model.ts` (`L1-L115`) & `src/app/domain/books/schemas/book.schema.ts` (`L1-L203`) — Add optional `audiobook?: AudiobookSummary`.
  - `src/app/domain/books/services/books.service.ts` — Cascade delete audiobook tracks/metadata on single & bulk book deletion, restoring on 5-second Undo where applicable.
  - `src/app/features/settings/utils/data-portability-reset.utils.ts` & `src/app/features/settings/utils/storage-breakdown.utils.ts` (`L65-L173`) — Include `audiobookFiles` & `audiobookMetadata` in `factoryResetAllData()` and `StorageBreakdownSummary`.
  - `src/app/features/settings/services/data-health.service.ts` — Detect & clean orphaned `audiobookFiles` / `audiobookMetadata` records referencing deleted `bookId`s.
  - `src/app/features/settings/components/` — Add per-book audiobook storage row + **"Delete audio files only"** action in Storage Quota / Local Media manager (keeping book progress, chapters, and bookmarks).
  - `tests/e2e/` — Update IndexedDB seed helper `bookstackDB` version constants from `9` to `10` (matching Phase 31 v8→v9 pattern).

---

## Requirements & Invariants

1. **Zero Startup Binary Loads:** `AudiobookStorageService.ensureInitialized()` MUST read only `audiobookMetadata` (lightweight), never `audiobookFiles` blobs.
2. **Multi-Track ACID Writes:** Saving or replacing a book's audiobook tracks writes all `AudiobookTrackRecord`s + the single `AudiobookMetadataRecord` in one multi-store IDB transaction (`QuotaExceededError` mapped to `AudiobookStorageError('STORAGE_QUOTA_EXCEEDED', ...)`).
3. **Strict Layer Boundaries:** `@core/*` MUST NOT import `@domain/*` or `@features/*`.
4. **Zod v4 Hygiene:** Always `import * as z from 'zod'`; enforce `.min()`/`.max()` on all fields (e.g., max 500 tracks, max 2,000 chapters, max 1,000 bookmarks).
5. **Settings & Factory Reset Parity:** Clearing all data deletes both `audiobookFiles` and `audiobookMetadata` and resets `AudiobookStorageService` signals.

---

## Verification

- Unit tests: `storage-adapter.service.spec.ts`, `audiobook-storage.service.spec.ts`, `audiobook.schema.spec.ts`, `storage-breakdown.utils.spec.ts`, `data-health.service.spec.ts`.
- Run `npm run test:file -- <spec-path>` during iteration and `npm run verify:quiet` before committing.
