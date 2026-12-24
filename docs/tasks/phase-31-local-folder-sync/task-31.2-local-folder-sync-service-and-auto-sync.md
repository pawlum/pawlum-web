# Task 31.2 — `LocalFolderSyncService` Engine: Link, Permissions, Atomic Write, Rotation, Restore & Idle Auto-Sync

## Objective

Implement the root-scoped `LocalFolderSyncService` orchestrating the complete File System Access API lifecycle (folder linking, persisted handle rehydration, read/write permission checks, atomic `.ZIP` / encrypted `.enc.json` writes, dated snapshot rotation, direct latest-backup reading for restore, and quiet idle periodic auto-sync) and wire its startup idle check in `App`.

---

## Target Files & Line Pointers

- **New:** `src/app/features/settings/services/local-folder-sync.service.ts` (`providedIn: 'root'`)
  - **Injected dependencies:** `DOCUMENT`, `DestroyRef`, `StorageAdapterService`, `AppPreferencesService`, `DataPortabilityService`, `TabSyncService`.
  - **Public reactive signals:**
    - `readonly isSupported = signal<boolean>(...)`
    - `readonly linkedFolderName = signal<string | null>(null)`
    - `readonly permissionState = signal<FolderSyncPermissionStatus>('unlinked')` (`'unlinked' | 'granted' | 'prompt' | 'denied'`)
    - `readonly isSyncing = signal<boolean>(false)`
    - `readonly isRestoring = signal<boolean>(false)`
    - `readonly needsReauthForAutoSync = signal<boolean>(false)`
    - `readonly lastSyncFiles = signal<readonly string[]>([])`
    - `readonly isLinked = computed(() => this.linkedFolderName() !== null && this.permissionState() !== 'unlinked')`
    - `readonly isSyncDue = computed(() => isFolderSyncDue(this.appPreferences.folderSyncFrequency(), this.appPreferences.lastFolderSyncAt()))`
  - **Methods:**
    - `initialize(): Promise<void>` — idempotent; reads handle record `'backup-directory'` from `StorageAdapterService.getSettingsHandle()`, validates shape, queries `queryPermission({ mode: 'readwrite' })` (never prompts), updates `linkedFolderName` and `permissionState`.
    - `linkFolder(): Promise<'linked' | 'cancelled' | 'unsupported'>` — invokes `window.showDirectoryPicker({ id: 'pawlum-backups', mode: 'readwrite' })`. Treats `DOMException('AbortError')` as `'cancelled'` without throwing. Persists `{ id: 'backup-directory', handle, linkedAt }` in `settingsHandles`, updates signals, clears `needsReauthForAutoSync`.
    - `unlinkFolder(): Promise<void>` — deletes `'backup-directory'` from `settingsHandles`, resets in-memory handle and signals (`'unlinked'`, `null`, `needsReauthForAutoSync: false`).
    - `ensurePermission(interactive: boolean, mode?: FsPermissionMode): Promise<FolderSyncPermissionStatus>` — queries current permission; if not `'granted'` and `interactive === true`, calls `requestPermission({ mode })`. Updates `permissionState`.
    - `syncNow(options?: { password?: string; interactive?: boolean }): Promise<FolderSyncExecutionResult>`:
      - Prevents concurrent runs (`isSyncing()`).
      - Works 100% offline (never blocked by `appPreferences.offlineMode()`).
      - Calls `initialize()` if needed, verifies handle exists and `ensurePermission(interactive ?? true, 'readwrite') === 'granted'`.
      - If `appPreferences.folderSyncEncryptBackups()` is true, requires a trimmed non-empty `options.password` (throws typed `FolderSyncError('PASSPHRASE_REQUIRED')` otherwise; never persists password).
      - Generates payload once:
        - Encrypted: `await dataPortability.exportEncryptedZipBackup(password, { includeEbooks })` (UTF-8 string)
        - Standard: `await dataPortability.exportZipBundle({ includeEbooks })` (`Uint8Array`)
      - Writes target file(s) according to `folderSyncFileStrategy()`:
        - `'rolling'` → `[buildRollingBackupFilename(encrypted)]`
        - `'dated'` → `[buildDatedBackupFilename(encrypted)]`
        - `'both'` → `[buildRollingBackupFilename(encrypted), buildDatedBackupFilename(encrypted)]`
      - Atomic write helper: `getFileHandle(name, { create: true })` → `createWritable()` → `write(payload)` → `close()`. On failure, `try { await writable.abort(); } catch {}` and rethrow typed `FolderSyncError('WRITE_FAILED')`.
      - When strategy is `'dated'` or `'both'`, iterates `handle.entries()` (or `values()`), collects existing filenames, computes `selectSnapshotsToPrune(names, folderSyncMaxSnapshots())`, and calls `handle.removeEntry(oldName)` for each pruned file (tolerating `NotFoundError`).
      - Marks `appPreferences.markFolderSyncNow(nowIso)` and `appPreferences.markBackupExported(nowIso)` + `tabSync.notify('preferences')`, clears `needsReauthForAutoSync`, returns `{ writtenFiles, prunedFiles, syncedAt, encrypted, includeEbooks }`.
    - `readLatestBackupFile(): Promise<File>`:
      - Prevents concurrent restore (`isRestoring()`), calls `initialize()`, checks `ensurePermission(true, 'read') === 'granted'`.
      - Iterates directory entries matching `isPawlumBackupFilename(name)`, fetches `File` metadata (`lastModified`), selects newest via `pickLatestRestoreCandidate()`, and returns that `File` (or throws `FolderSyncError('NO_BACKUP_FOUND')`).
    - `scheduleIdleAutoSyncCheck(): void`:
      - Defers via `requestIdleCallback` (`timeout: 5000`) with `setTimeout(3000)` fallback; cleans up handles/timers in `DestroyRef.onDestroy()`.
      - Runs `runAutoSyncIfDue()`: calls `initialize()`. If `!isLinked()` or `!isSyncDue()`, returns silently.
      - If `folderSyncEncryptBackups()` is true OR `permissionState() !== 'granted'`, sets `needsReauthForAutoSync.set(true)` and returns without triggering any picker/dialog.
      - Otherwise executes `syncNow({ interactive: false })` quietly (catches errors gracefully and flags `needsReauthForAutoSync` if permission lapsed).
- `src/app/app.ts` (`L55-L140`):
  - Inject `LocalFolderSyncService` and invoke `this.localFolderSync.scheduleIdleAutoSyncCheck()` once after initialization (same pattern as startup lifecycle hooks, zero blocking on first paint).
- `src/app/features/settings/utils/data-portability-reset.utils.ts` + `src/app/features/settings/services/data-portability.service.ts`:
  - Ensure `factoryResetAllData()` also resets in-memory `LocalFolderSyncService` state (e.g., optional `localFolderSyncService?.resetMemoryState()` in `FactoryResetRefs`).

---

## Requirements & Guardrails

- Zero `any`, zero `// TODO`.
- Clean up idle callbacks / timers in `DestroyRef.onDestroy()`.
- Never persist encryption passphrases anywhere.
- Never delete files that do not match `^pawlum-backup-(\d{4}-\d{2}-\d{2})\.(zip|enc\.json)$`.
- Keep `local-folder-sync.service.ts` under 400 lines (extract atomic write / directory listing helpers into `local-folder-sync.utils.ts` if needed).

---

## Verification & Tests

- Add `src/app/features/settings/services/local-folder-sync.service.spec.ts` with a clean in-memory mock `FsDirectoryHandle` verifying:
  - Feature detection when `showDirectoryPicker` is absent vs present.
  - `linkFolder()` success + `AbortError` cancellation + `unlinkFolder()` cleanup.
  - `syncNow()` for `'rolling'`, `'dated'` (with pruning excess snapshots while preserving unrelated files), and `'both'`.
  - `syncNow()` encrypted mode requiring passphrase and calling `exportEncryptedZipBackup`.
  - `syncNow()` succeeds while `appPreferences.offlineMode()` is `true`.
  - `readLatestBackupFile()` picks newest backup and throws `NO_BACKUP_FOUND` on empty folder.
  - `runAutoSyncIfDue()` runs silently when due + granted + unencrypted, and sets `needsReauthForAutoSync` when due + `'prompt'` or encrypted.
- Run `npm run test:file -- src/app/features/settings/services/local-folder-sync.service.spec.ts` and `npm run verify:fast:quiet`.
- Mark `[x]` for Task 31.2 in `docs/tasks/phase-31-local-folder-sync/index.md`, update `CONTEXT.md` (mentioning `local-folder-sync.service.ts` and `settingsHandles`), and commit (`feat(settings): implement LocalFolderSyncService engine and idle auto-sync`).
