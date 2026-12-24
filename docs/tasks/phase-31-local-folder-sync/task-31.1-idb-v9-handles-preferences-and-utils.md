# Task 31.1 — IndexedDB v9 `settingsHandles` Store, Preferences Schema & File System Access Utilities

## Objective

Lay the persistence, typing, schema, and pure-utility foundation for Phase 31: upgrade `bookstackDB` to **IndexedDB v9** with the `settingsHandles` store (including Factory Reset cleanup), add Zod-validated folder sync preferences to `AppPreferencesService`, and implement strict TypeScript File System Access API types and pure filename/rotation/due-check utilities.

---

## Target Files & Line Pointers

- `src/app/core/utils/indexeddb-client.utils.ts` (`L5-L85`): Add optional `settingsHandlesStoreName = 'settingsHandles'` parameter to `openBookstackDatabase()` and call `ensureStore(settingsHandlesStoreName, 'id')` inside `onupgradeneeded`.
- `src/app/core/services/storage-adapter.service.ts` (`L60-L120`, end of file):
  - Bump `dbVersion` from `8` to `9`.
  - Add `readonly settingsHandlesStoreName = 'settingsHandles';`.
  - Update `getDatabaseDiagnostics()` `objectStoresCount` from `8` to `9`.
  - Pass `this.settingsHandlesStoreName` to `openBookstackDatabase()`.
  - Add typed IndexedDB-only methods (no `localStorage` fallback since `FileSystemDirectoryHandle` is structured-cloneable only in IDB):
    - `getSettingsHandle<T = unknown>(id: string): Promise<T | null>`
    - `putSettingsHandle<T = unknown>(id: string, handle: T): Promise<void>`
    - `deleteSettingsHandle(id: string): Promise<void>`
    - `clearSettingsHandles(): Promise<void>`
- `src/app/features/settings/utils/data-portability-reset.utils.ts` (`L110-L148`): Call `await refs.storageAdapter.clearSettingsHandles()` inside `executeFactoryReset()`.
- `src/app/core/models/app-preferences.model.ts` (`L50-L160`):
  - Add exported types & constants:
    - `FolderSyncFrequency = 'off' | 'daily' | 'weekly'`
    - `FolderSyncFileStrategy = 'rolling' | 'dated' | 'both'`
    - `DEFAULT_FOLDER_SYNC_MAX_SNAPSHOTS = 5`, `MIN_FOLDER_SYNC_MAX_SNAPSHOTS = 2`, `MAX_FOLDER_SYNC_MAX_SNAPSHOTS = 30`
  - Add fields to `AppPreferences` & `DEFAULT_APP_PREFERENCES`:
    - `folderSyncFrequency: 'off'`
    - `folderSyncFileStrategy: 'rolling'`
    - `folderSyncMaxSnapshots: DEFAULT_FOLDER_SYNC_MAX_SNAPSHOTS`
    - `folderSyncIncludeEbooks: false`
    - `folderSyncEncryptBackups: false`
    - `lastFolderSyncAt: null`
- `src/app/core/schemas/app-preferences.schema.ts` (`L35-L130`, `L180-L290`):
  - Validate all 6 new fields with Zod (`import * as z from 'zod'`), clamping `folderSyncMaxSnapshots` to `[2, 30]` and validating `lastFolderSyncAt` as bounded ISO string or `null`.
- `src/app/core/services/app-preferences.service.ts`: Expose computed signals & setters for all 6 preferences (plus `markFolderSyncNow(isoTimestamp?: string)`).
- **New:** `src/app/features/settings/models/local-folder-sync.model.ts`
  - Strict, `any`-free TypeScript interfaces for File System Access API (`FsPermissionMode`, `FsPermissionState`, `FsWritableFileStream`, `FsFileHandle`, `FsDirectoryHandle`, `DirectoryPickerWindow`), `PersistedDirectoryHandleRecord`, `FolderSyncPermissionStatus`, `FolderSyncExecutionResult`, and `FolderBackupCandidate`.
- **New:** `src/app/features/settings/utils/local-folder-sync.utils.ts`
  - `isFileSystemAccessSupported(win?: Window | null): boolean` — checks `typeof win?.showDirectoryPicker === 'function'` and `isSecureContext` (allowing `localhost` / secure contexts).
  - `isFolderSyncDue(frequency: FolderSyncFrequency, lastSyncAt: string | null, nowMs?: number): boolean`.
  - `buildRollingBackupFilename(encrypted: boolean): string` → `'pawlum-backup.zip'` or `'pawlum-backup.enc.json'`.
  - `buildDatedBackupFilename(encrypted: boolean, date?: Date): string` → `'pawlum-backup-YYYY-MM-DD.zip'` or `'pawlum-backup-YYYY-MM-DD.enc.json'`.
  - `parseDatedBackupFilename(name: string): { dateStamp: string; encrypted: boolean } | null` — strict regex matching ONLY `^pawlum-backup-(\d{4}-\d{2}-\d{2})\.(zip|enc\.json)$`.
  - `isPawlumBackupFilename(name: string): boolean` — matches rolling or dated Pawlum backups only.
  - `selectSnapshotsToPrune(filenames: readonly string[], maxSnapshots: number): string[]` — sorts dated Pawlum filenames descending by `dateStamp` (and tie-breaks deterministically), returning only the oldest excess dated filenames while **never** returning rolling files or unrelated user files.
  - `pickLatestRestoreCandidate(candidates: readonly FolderBackupCandidate[]): FolderBackupCandidate | null` — selects the newest valid Pawlum backup by `lastModified` (falling back to dated stamp / rolling priority).

---

## Requirements & Guardrails

- Strict TypeScript: **zero `any`**, **zero `// TODO`**.
- Architecture boundaries: `@core/*` must never import `@features/*` (keep `StorageAdapterService` generic `getSettingsHandle<T>()`).
- Zod v4: `import * as z from 'zod'`, enforce bounds on strings/numbers.
- `settingsHandles` is local device state only — never exported in JSON/`.ZIP` backups.

---

## Verification & Tests

- Update `src/app/core/services/storage-adapter.service.spec.ts`: test v8 → v9 upgrade creating `settingsHandles`, plus `putSettingsHandle`/`getSettingsHandle`/`deleteSettingsHandle`/`clearSettingsHandles`, and `getDatabaseDiagnostics().version === 9`.
- Update `src/app/core/schemas/app-preferences.schema.spec.ts` (and `app-preferences.service.spec.ts`): test defaults, clamping `folderSyncMaxSnapshots`, and invalid-value fallbacks.
- Add `src/app/features/settings/utils/local-folder-sync.utils.spec.ts`: test feature detection, `isFolderSyncDue`, filename builders/parsers, rotation pruning (confirming rolling & unrelated files are never pruned), and latest-restore selection.
- Run `npm run test:file -- <spec>` during iteration and `npm run verify:fast:quiet` before committing.
- Mark `[x]` for Task 31.1 in `docs/tasks/phase-31-local-folder-sync/index.md` and commit with Conventional Commit (`feat(storage): add idb v9 settingsHandles store and folder sync prefs`).
