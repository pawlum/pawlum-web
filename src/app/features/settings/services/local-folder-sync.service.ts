import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { TabSyncService } from '@core/services/tab-sync.service';
import { formatTaskTemplate } from '@core/utils/background-task-format.utils';
import {
  DirectoryPickerWindow,
  FolderBackupCandidate,
  FolderSyncExecutionResult,
  FolderSyncPermissionStatus,
  FsDirectoryHandle,
  FsFileHandle,
  FsPermissionMode,
} from '../models/local-folder-sync.model';
import {
  buildDatedBackupFilename,
  buildRollingBackupFilename,
  isFileSystemAccessSupported,
  isFolderSyncDue,
  isPawlumBackupFilename,
  pickLatestRestoreCandidate,
  selectSnapshotsToPrune,
} from '../utils/local-folder-sync.utils';
import { DataPortabilityService } from './data-portability.service';

export const BACKUP_DIRECTORY_HANDLE_ID = 'backup-directory';

export type FolderSyncErrorCode =
  | 'UNSUPPORTED'
  | 'NOT_LINKED'
  | 'PERMISSION_DENIED'
  | 'PASSPHRASE_REQUIRED'
  | 'SYNC_IN_PROGRESS'
  | 'RESTORE_IN_PROGRESS'
  | 'WRITE_FAILED'
  | 'NO_BACKUP_FOUND';

export class FolderSyncError extends Error {
  constructor(
    readonly code: FolderSyncErrorCode,
    message?: string,
    options?: ErrorOptions
  ) {
    super(message ?? code, options);
    this.name = 'FolderSyncError';
  }
}

interface IdleCallbackWindow {
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
}

function isFsDirectoryHandle(value: unknown): value is FsDirectoryHandle {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<FsDirectoryHandle>;
  return (
    candidate.kind === 'directory' &&
    typeof candidate.name === 'string' &&
    typeof candidate.queryPermission === 'function' &&
    typeof candidate.requestPermission === 'function' &&
    typeof candidate.getFileHandle === 'function' &&
    typeof candidate.removeEntry === 'function' &&
    typeof candidate.values === 'function'
  );
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === 'AbortError'
    : typeof error === 'object' &&
        error !== null &&
        'name' in error &&
        (error as { name?: unknown }).name === 'AbortError';
}

function isNotFoundError(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === 'NotFoundError'
    : typeof error === 'object' &&
        error !== null &&
        'name' in error &&
        (error as { name?: unknown }).name === 'NotFoundError';
}

async function writeFileAtomically(
  dirHandle: FsDirectoryHandle,
  filename: string,
  payload: string | Uint8Array
): Promise<void> {
  let writable: Awaited<ReturnType<FsFileHandle['createWritable']>> | null = null;
  try {
    const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
    writable = await fileHandle.createWritable();
    const data: string | BufferSource =
      typeof payload === 'string' ? payload : (payload as unknown as BufferSource);
    await writable.write(data);
    await writable.close();
  } catch (error) {
    if (writable?.abort) {
      try {
        await writable.abort();
      } catch {
        // Ignore abort cleanup failures
      }
    }
    throw new FolderSyncError('WRITE_FAILED', `Failed to write ${filename}`, { cause: error });
  }
}

async function listDirectoryFilenames(dirHandle: FsDirectoryHandle): Promise<string[]> {
  const filenames: string[] = [];
  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file') {
      filenames.push(entry.name);
    }
  }
  return filenames;
}

@Injectable({ providedIn: 'root' })
export class LocalFolderSyncService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly storageAdapter = inject(StorageAdapterService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly backgroundTasks = inject(BackgroundTaskService);
  private readonly i18n = inject(I18nService);
  private readonly dataPortability = inject(DataPortabilityService);
  private readonly tabSync = inject(TabSyncService);

  private directoryHandle: FsDirectoryHandle | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private idleHandle: number | null = null;
  private fallbackTimerId: ReturnType<typeof setTimeout> | null = null;

  readonly isSupported = signal<boolean>(
    isFileSystemAccessSupported(this.document.defaultView ?? undefined)
  );
  readonly linkedFolderName = signal<string | null>(null);
  readonly permissionState = signal<FolderSyncPermissionStatus>(
    this.isSupported() ? 'unlinked' : 'unsupported'
  );
  readonly isSyncing = signal<boolean>(false);
  readonly isRestoring = signal<boolean>(false);
  readonly needsReauthForAutoSync = signal<boolean>(false);
  readonly lastSyncFiles = signal<readonly string[]>([]);

  readonly isLinked = computed(
    () =>
      this.linkedFolderName() !== null &&
      this.permissionState() !== 'unlinked' &&
      this.permissionState() !== 'unsupported'
  );
  readonly isSyncDue = computed(() =>
    isFolderSyncDue(
      this.appPreferences.folderSyncFrequency(),
      this.appPreferences.lastFolderSyncAt()
    )
  );

  constructor() {
    this.tabSync.onRemoteChange(['factoryReset'], () => this.resetMemoryState(), {
      destroyRef: this.destroyRef,
    });
    this.destroyRef.onDestroy(() => this.clearScheduledIdleCheck());
  }

  initialize(): Promise<void> {
    if (this.initialized) {
      return Promise.resolve();
    }
    this.initPromise ??= this.doInitialize().finally(() => {
      this.initPromise = null;
    });
    return this.initPromise;
  }

  private async doInitialize(): Promise<void> {
    const supported = isFileSystemAccessSupported(this.document.defaultView ?? undefined);
    this.isSupported.set(supported);
    if (!supported) {
      this.directoryHandle = null;
      this.linkedFolderName.set(null);
      this.permissionState.set('unsupported');
      this.initialized = true;
      return;
    }

    try {
      const stored = await this.storageAdapter.getSettingsHandle<unknown>(
        BACKUP_DIRECTORY_HANDLE_ID
      );
      if (!isFsDirectoryHandle(stored)) {
        this.directoryHandle = null;
        this.linkedFolderName.set(null);
        this.permissionState.set('unlinked');
        this.initialized = true;
        return;
      }

      const perm = await stored.queryPermission({ mode: 'readwrite' });
      this.directoryHandle = stored;
      this.linkedFolderName.set(stored.name);
      this.permissionState.set(perm);
    } catch {
      this.directoryHandle = null;
      this.linkedFolderName.set(null);
      this.permissionState.set('unlinked');
    } finally {
      this.initialized = true;
    }
  }

  async linkFolder(): Promise<'linked' | 'cancelled' | 'unsupported'> {
    const win = this.document.defaultView as DirectoryPickerWindow | null;
    const supported = isFileSystemAccessSupported(win ?? undefined);
    this.isSupported.set(supported);
    if (!supported || typeof win?.showDirectoryPicker !== 'function') {
      this.permissionState.set('unsupported');
      return 'unsupported';
    }

    let handle: FsDirectoryHandle;
    try {
      handle = await win.showDirectoryPicker({
        id: 'pawlum-backups',
        mode: 'readwrite',
      });
    } catch (error) {
      if (isAbortError(error)) {
        return 'cancelled';
      }
      throw error;
    }

    await this.storageAdapter.putSettingsHandle(BACKUP_DIRECTORY_HANDLE_ID, handle);
    this.directoryHandle = handle;
    this.initialized = true;
    this.linkedFolderName.set(handle.name);
    this.needsReauthForAutoSync.set(false);
    try {
      const perm = await handle.queryPermission({ mode: 'readwrite' });
      this.permissionState.set(perm);
    } catch {
      this.permissionState.set('granted');
    }
    return 'linked';
  }

  async unlinkFolder(): Promise<void> {
    await this.storageAdapter.deleteSettingsHandle(BACKUP_DIRECTORY_HANDLE_ID);
    this.resetMemoryState();
  }

  resetMemoryState(): void {
    this.directoryHandle = null;
    this.initialized = false;
    this.initPromise = null;
    this.linkedFolderName.set(null);
    this.permissionState.set(this.isSupported() ? 'unlinked' : 'unsupported');
    this.needsReauthForAutoSync.set(false);
    this.lastSyncFiles.set([]);
    this.isSyncing.set(false);
    this.isRestoring.set(false);
  }

  async ensurePermission(
    interactive: boolean,
    mode: FsPermissionMode = 'readwrite'
  ): Promise<FolderSyncPermissionStatus> {
    if (!this.isSupported()) {
      this.permissionState.set('unsupported');
      return 'unsupported';
    }
    if (!this.directoryHandle) {
      this.permissionState.set('unlinked');
      return 'unlinked';
    }

    let state = await this.directoryHandle.queryPermission({ mode });
    if (state !== 'granted' && interactive) {
      state = await this.directoryHandle.requestPermission({ mode });
    }
    this.permissionState.set(state);
    return state;
  }

  async syncNow(
    options: { password?: string; interactive?: boolean } = {}
  ): Promise<FolderSyncExecutionResult> {
    if (!this.isSupported()) {
      throw new FolderSyncError('UNSUPPORTED');
    }
    if (this.isSyncing()) {
      throw new FolderSyncError('SYNC_IN_PROGRESS');
    }

    this.isSyncing.set(true);
    try {
      await this.initialize();
      const handle = this.directoryHandle;
      if (!handle) {
        throw new FolderSyncError('NOT_LINKED');
      }

      const permission = await this.ensurePermission(options.interactive ?? true, 'readwrite');
      if (permission !== 'granted') {
        throw new FolderSyncError('PERMISSION_DENIED');
      }

      const encrypted = this.appPreferences.folderSyncEncryptBackups();
      const includeEbooks = this.appPreferences.folderSyncIncludeEbooks();
      const includeAudiobooks = this.appPreferences.folderSyncIncludeAudiobooks();
      const trimmedPassword = options.password?.trim() ?? '';
      if (encrypted && !trimmedPassword) {
        throw new FolderSyncError('PASSPHRASE_REQUIRED');
      }

      const p = this.i18n.t().backgroundTasks.pipelines;
      const task = this.backgroundTasks.startTask({
        category: 'folder-sync',
        title: p.folderSyncTitle,
        subtitle: handle.name,
        progress: null,
        onRetry: async () => {
          await this.syncNow(options);
        },
      });

      try {
        const payload: string | Uint8Array = encrypted
          ? await this.dataPortability.exportEncryptedZipBackup(
              trimmedPassword,
              {
                includeEbooks,
                includeAudiobooks,
              },
              { suppressBackgroundTask: true }
            )
          : await this.dataPortability.exportZipBundle(
              { includeEbooks, includeAudiobooks },
              { suppressBackgroundTask: true }
            );

        const strategy = this.appPreferences.folderSyncFileStrategy();
        const filesToWrite =
          strategy === 'rolling'
            ? [buildRollingBackupFilename(encrypted)]
            : strategy === 'dated'
              ? [buildDatedBackupFilename(encrypted)]
              : [buildRollingBackupFilename(encrypted), buildDatedBackupFilename(encrypted)];

        const filesWritten: string[] = [];
        for (const filename of filesToWrite) {
          await writeFileAtomically(handle, filename, payload);
          filesWritten.push(filename);
        }

        const prunedFiles: string[] = [];
        if (strategy === 'dated' || strategy === 'both') {
          const existingNames = await listDirectoryFilenames(handle);
          const toPrune = selectSnapshotsToPrune(
            existingNames,
            this.appPreferences.folderSyncMaxSnapshots()
          );
          for (const oldName of toPrune) {
            try {
              await handle.removeEntry(oldName);
              prunedFiles.push(oldName);
            } catch (error) {
              if (!isNotFoundError(error)) {
                throw error;
              }
            }
          }
        }

        const syncedAt = new Date().toISOString();
        this.lastSyncFiles.set(filesWritten);
        this.needsReauthForAutoSync.set(false);
        this.appPreferences.markFolderSyncNow(syncedAt);
        this.appPreferences.markBackupExported(syncedAt);
        this.tabSync.notify('preferences');

        task.update({ title: p.folderSyncDoneTitle });
        task.complete({
          subtitle: formatTaskTemplate(p.folderSyncSummaryTemplate, {
            file: filesWritten[0] ?? handle.name,
            folder: handle.name,
          }),
        });
        return { filesWritten, prunedFiles, syncedAt, encrypted, includeEbooks, includeAudiobooks };
      } catch (error: unknown) {
        const message =
          error instanceof Error && error.message ? error.message : p.folderSyncFailedFallback;
        task.fail(message, {
          onRetry: async () => {
            await this.syncNow(options);
          },
        });
        throw error;
      }
    } finally {
      this.isSyncing.set(false);
    }
  }

  async readLatestBackupFile(): Promise<File> {
    if (!this.isSupported()) {
      throw new FolderSyncError('UNSUPPORTED');
    }
    if (this.isRestoring()) {
      throw new FolderSyncError('RESTORE_IN_PROGRESS');
    }

    this.isRestoring.set(true);
    try {
      await this.initialize();
      const handle = this.directoryHandle;
      if (!handle) {
        throw new FolderSyncError('NOT_LINKED');
      }

      const permission = await this.ensurePermission(true, 'read');
      if (permission !== 'granted') {
        throw new FolderSyncError('PERMISSION_DENIED');
      }

      const p = this.i18n.t().backgroundTasks.pipelines;
      const task = this.backgroundTasks.startTask({
        category: 'folder-sync',
        title: p.folderSyncRestoreTitle,
        subtitle: handle.name,
        progress: null,
        onRetry: async () => {
          await this.readLatestBackupFile();
        },
      });

      try {
        const candidates: FolderBackupCandidate[] = [];
        const filesByName = new Map<string, File>();
        for await (const entry of handle.values()) {
          if (entry.kind !== 'file' || !isPawlumBackupFilename(entry.name)) {
            continue;
          }
          const file = await entry.getFile();
          filesByName.set(entry.name, file);
          candidates.push({
            name: entry.name,
            lastModified: file.lastModified,
            sizeBytes: file.size,
            encrypted: entry.name.endsWith('.enc.json'),
            handle: entry,
          });
        }

        const latest = pickLatestRestoreCandidate(candidates);
        if (!latest) {
          throw new FolderSyncError('NO_BACKUP_FOUND');
        }
        const chosen = filesByName.get(latest.name) ?? (await latest.handle.getFile());
        task.update({ title: p.folderSyncRestoreDoneTitle });
        task.complete({
          subtitle: formatTaskTemplate(p.folderSyncSummaryTemplate, {
            file: chosen.name,
            folder: handle.name,
          }),
        });
        return chosen;
      } catch (error: unknown) {
        const message =
          error instanceof Error && error.message ? error.message : p.folderSyncFailedFallback;
        task.fail(message, {
          onRetry: async () => {
            await this.readLatestBackupFile();
          },
        });
        throw error;
      }
    } finally {
      this.isRestoring.set(false);
    }
  }

  scheduleIdleAutoSyncCheck(): void {
    const win = this.document.defaultView as (Window & IdleCallbackWindow) | null;
    if (!win || !this.isSupported()) {
      return;
    }

    this.clearScheduledIdleCheck();

    if (typeof win.requestIdleCallback === 'function') {
      this.idleHandle = win.requestIdleCallback(
        () => {
          this.idleHandle = null;
          void this.runAutoSyncIfDue();
        },
        { timeout: 5000 }
      );
      return;
    }

    this.fallbackTimerId = setTimeout(() => {
      this.fallbackTimerId = null;
      void this.runAutoSyncIfDue();
    }, 3000);
  }

  async runAutoSyncIfDue(): Promise<void> {
    await this.initialize();
    if (!this.isLinked() || !this.isSyncDue()) {
      return;
    }
    if (this.appPreferences.folderSyncEncryptBackups() || this.permissionState() !== 'granted') {
      this.needsReauthForAutoSync.set(true);
      return;
    }
    try {
      await this.syncNow({ interactive: false });
    } catch {
      this.needsReauthForAutoSync.set(true);
    }
  }

  private clearScheduledIdleCheck(): void {
    if (this.idleHandle !== null) {
      const win = this.document.defaultView as (Window & IdleCallbackWindow) | null;
      win?.cancelIdleCallback?.(this.idleHandle);
      this.idleHandle = null;
    }
    if (this.fallbackTimerId !== null) {
      clearTimeout(this.fallbackTimerId);
      this.fallbackTimerId = null;
    }
  }
}
