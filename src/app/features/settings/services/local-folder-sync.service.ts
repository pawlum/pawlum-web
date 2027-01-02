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
  FolderSyncExecutionResult,
  FolderSyncPermissionStatus,
  FsDirectoryHandle,
  FsPermissionMode,
} from '../models/local-folder-sync.model';
import { isFileSystemAccessSupported, isFolderSyncDue } from '../utils/local-folder-sync.utils';
import {
  FolderSyncError,
  probeFolderPermission,
  pickBackupDirectory,
  loadSavedFolder,
  writeSnapshots,
} from '../utils/local-folder-sync-io.utils';
export { FolderSyncError } from '../utils/local-folder-sync-io.utils';
export type { FolderSyncErrorCode } from '../utils/local-folder-sync-io.utils';
import { readLatestBackupFile } from '../utils/local-folder-sync-restore.utils';
import { DataPortabilityService } from './data-portability.service';

export const BACKUP_DIRECTORY_HANDLE_ID = 'backup-directory';

interface IdleCallbackWindow {
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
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

    const stored = await loadSavedFolder(() =>
      this.storageAdapter.getSettingsHandle<unknown>(BACKUP_DIRECTORY_HANDLE_ID)
    );
    this.directoryHandle = stored.handle;
    this.linkedFolderName.set(stored.handle?.name ?? null);
    this.permissionState.set(stored.permission);
    this.initialized = true;
  }

  async linkFolder(): Promise<'linked' | 'cancelled' | 'unsupported'> {
    const win = this.document.defaultView as DirectoryPickerWindow | null;
    const supported = isFileSystemAccessSupported(win ?? undefined);
    this.isSupported.set(supported);
    if (!supported || typeof win?.showDirectoryPicker !== 'function') {
      this.permissionState.set('unsupported');
      return 'unsupported';
    }

    const handle = await pickBackupDirectory(win);
    if (!handle) return 'cancelled';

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

    const state = await probeFolderPermission(this.directoryHandle, interactive, mode);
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

        const { filesWritten, prunedFiles } = await writeSnapshots(
          handle,
          payload,
          encrypted,
          this.appPreferences.folderSyncFileStrategy(),
          this.appPreferences.folderSyncMaxSnapshots()
        );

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
    const getDirectoryHandle = () => this.directoryHandle;
    return readLatestBackupFile({
      isSupported: this.isSupported,
      isRestoring: this.isRestoring,
      initialize: () => this.initialize(),
      get directoryHandle() {
        return getDirectoryHandle();
      },
      ensurePermission: (interactive, mode) => this.ensurePermission(interactive, mode),
      i18n: this.i18n,
      backgroundTasks: this.backgroundTasks,
      readLatestBackupFile: () => this.readLatestBackupFile(),
    });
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
