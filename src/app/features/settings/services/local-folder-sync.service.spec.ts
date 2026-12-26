import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { StorageAdapterService } from '@core/services/storage-adapter.service';
import { TabSyncService } from '@core/services/tab-sync.service';
import {
  DirectoryPickerWindow,
  FsDirectoryHandle,
  FsFileHandle,
  FsPermissionState,
  FsWritableFileStream,
} from '../models/local-folder-sync.model';
import { DataPortabilityService } from './data-portability.service';
import {
  BACKUP_DIRECTORY_HANDLE_ID,
  FolderSyncError,
  LocalFolderSyncService,
} from './local-folder-sync.service';

interface MockFileEntry {
  content: string | Uint8Array;
  lastModified: number;
  writeCalls: number;
  abortCalls: number;
}

class MockDirectoryHandle implements FsDirectoryHandle {
  readonly kind = 'directory' as const;
  readonly files = new Map<string, MockFileEntry>();
  permission: FsPermissionState = 'granted';
  requestPermissionResult: FsPermissionState = 'granted';
  failNextWrite = false;
  readonly queryPermission = vi.fn(async () => this.permission);
  readonly requestPermission = vi.fn(async () => {
    this.permission = this.requestPermissionResult;
    return this.permission;
  });
  readonly removeEntry = vi.fn(async (name: string) => {
    if (!this.files.has(name)) {
      throw new DOMException('Not found', 'NotFoundError');
    }
    this.files.delete(name);
  });

  constructor(readonly name = 'Backups') {}

  seedFile(name: string, content: string | Uint8Array, lastModified = Date.now()): void {
    this.files.set(name, { content, lastModified, writeCalls: 0, abortCalls: 0 });
  }

  async getFileHandle(name: string, options?: { create?: boolean }): Promise<FsFileHandle> {
    let entry = this.files.get(name);
    if (!entry) {
      if (!options?.create) {
        throw new DOMException('Not found', 'NotFoundError');
      }
      entry = { content: '', lastModified: Date.now(), writeCalls: 0, abortCalls: 0 };
      this.files.set(name, entry);
    }

    const fileEntry = entry;
    const handle: FsFileHandle = {
      kind: 'file',
      name,
      getFile: async (): Promise<File> => {
        const part: BlobPart =
          typeof fileEntry.content === 'string'
            ? fileEntry.content
            : (fileEntry.content as unknown as ArrayBuffer);
        return new File([part], name, { lastModified: fileEntry.lastModified });
      },
      createWritable: async (): Promise<FsWritableFileStream> => {
        const fail = this.failNextWrite;
        this.failNextWrite = false;
        return {
          write: async (data: Blob | BufferSource | string): Promise<void> => {
            if (fail) {
              throw new Error('Disk full');
            }
            fileEntry.writeCalls += 1;
            fileEntry.lastModified = Date.now();
            if (typeof data === 'string') {
              fileEntry.content = data;
            } else if (data instanceof Uint8Array) {
              fileEntry.content = new Uint8Array(data);
            } else if (data instanceof ArrayBuffer) {
              fileEntry.content = new Uint8Array(data);
            } else if (data instanceof Blob) {
              fileEntry.content = new Uint8Array(await data.arrayBuffer());
            }
          },
          close: async (): Promise<void> => undefined,
          abort: async (): Promise<void> => {
            fileEntry.abortCalls += 1;
          },
        };
      },
    };
    return handle;
  }

  async *values(): AsyncIterable<FsFileHandle> {
    for (const name of [...this.files.keys()]) {
      yield await this.getFileHandle(name);
    }
  }
}

describe('LocalFolderSyncService', () => {
  let mockWin: DirectoryPickerWindow;
  let mockDoc: { defaultView: DirectoryPickerWindow; documentElement: { lang: string } };
  let storageMock: {
    getSettingsHandle: ReturnType<typeof vi.fn>;
    putSettingsHandle: ReturnType<typeof vi.fn>;
    deleteSettingsHandle: ReturnType<typeof vi.fn>;
  };
  let dataPortabilityMock: {
    exportZipBundle: ReturnType<typeof vi.fn>;
    exportEncryptedZipBackup: ReturnType<typeof vi.fn>;
  };
  let tabSyncMock: {
    notify: ReturnType<typeof vi.fn>;
    onRemoteChange: ReturnType<typeof vi.fn>;
  };
  let prefsMock: {
    folderSyncFrequency: ReturnType<typeof vi.fn>;
    folderSyncFileStrategy: ReturnType<typeof vi.fn>;
    folderSyncMaxSnapshots: ReturnType<typeof vi.fn>;
    folderSyncIncludeEbooks: ReturnType<typeof vi.fn>;
    folderSyncIncludeAudiobooks: ReturnType<typeof vi.fn>;
    folderSyncEncryptBackups: ReturnType<typeof vi.fn>;
    lastFolderSyncAt: ReturnType<typeof vi.fn>;
    offlineMode: ReturnType<typeof vi.fn>;
    markFolderSyncNow: ReturnType<typeof vi.fn>;
    markBackupExported: ReturnType<typeof vi.fn>;
    backgroundTaskAutoDismiss: ReturnType<typeof vi.fn>;
    backgroundSystemNotifications: ReturnType<typeof vi.fn>;
  };
  let storedHandle: FsDirectoryHandle | null;
  let remoteChangeCb: (() => void) | null;

  function createService(): LocalFolderSyncService {
    TestBed.configureTestingModule({
      providers: [
        LocalFolderSyncService,
        { provide: DOCUMENT, useValue: mockDoc },
        { provide: StorageAdapterService, useValue: storageMock },
        { provide: AppPreferencesService, useValue: prefsMock },
        { provide: DataPortabilityService, useValue: dataPortabilityMock },
        { provide: TabSyncService, useValue: tabSyncMock },
      ],
    });
    return TestBed.inject(LocalFolderSyncService);
  }

  beforeEach(() => {
    storedHandle = null;
    remoteChangeCb = null;
    mockWin = {
      isSecureContext: true,
      location: { hostname: 'localhost' },
      showDirectoryPicker: vi.fn(),
    } as unknown as DirectoryPickerWindow;
    mockDoc = { defaultView: mockWin, documentElement: { lang: 'es' } };

    storageMock = {
      getSettingsHandle: vi.fn(async () => storedHandle),
      putSettingsHandle: vi.fn(async (_id: string, handle: FsDirectoryHandle) => {
        storedHandle = handle;
      }),
      deleteSettingsHandle: vi.fn(async () => {
        storedHandle = null;
      }),
    };
    dataPortabilityMock = {
      exportZipBundle: vi.fn(async () => new Uint8Array([80, 75, 3, 4])),
      exportEncryptedZipBackup: vi.fn(async () => '{"encrypted":true}'),
    };
    tabSyncMock = {
      notify: vi.fn(),
      onRemoteChange: vi.fn((_events: string[], cb: () => void) => {
        remoteChangeCb = cb;
      }),
    };
    prefsMock = {
      folderSyncFrequency: vi.fn(() => 'off'),
      folderSyncFileStrategy: vi.fn(() => 'rolling'),
      folderSyncMaxSnapshots: vi.fn(() => 2),
      folderSyncIncludeEbooks: vi.fn(() => false),
      folderSyncIncludeAudiobooks: vi.fn(() => false),
      folderSyncEncryptBackups: vi.fn(() => false),
      lastFolderSyncAt: vi.fn(() => null),
      offlineMode: vi.fn(() => false),
      markFolderSyncNow: vi.fn(),
      markBackupExported: vi.fn(),
      backgroundTaskAutoDismiss: vi.fn(() => 'manual'),
      backgroundSystemNotifications: vi.fn(() => false),
    };
  });

  it('detects unsupported browser when showDirectoryPicker is absent', async () => {
    delete mockWin.showDirectoryPicker;
    const service = createService();

    expect(service.isSupported()).toBe(false);
    expect(service.permissionState()).toBe('unsupported');
    expect(await service.linkFolder()).toBe('unsupported');
  });

  it('links, handles AbortError cancellation, and unlinks a folder', async () => {
    const dir = new MockDirectoryHandle('PawlumSync');
    const picker = vi
      .fn<NonNullable<DirectoryPickerWindow['showDirectoryPicker']>>()
      .mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'))
      .mockResolvedValueOnce(dir);
    mockWin.showDirectoryPicker = picker;

    const service = createService();
    expect(await service.linkFolder()).toBe('cancelled');
    expect(service.isLinked()).toBe(false);

    expect(await service.linkFolder()).toBe('linked');
    expect(service.isLinked()).toBe(true);
    expect(service.linkedFolderName()).toBe('PawlumSync');
    expect(service.permissionState()).toBe('granted');
    expect(storageMock.putSettingsHandle).toHaveBeenCalledWith(BACKUP_DIRECTORY_HANDLE_ID, dir);

    await service.unlinkFolder();
    expect(storageMock.deleteSettingsHandle).toHaveBeenCalledWith(BACKUP_DIRECTORY_HANDLE_ID);
    expect(service.isLinked()).toBe(false);
    expect(service.linkedFolderName()).toBeNull();
    expect(service.permissionState()).toBe('unlinked');
  });

  it('syncs rolling, dated (pruning excess while keeping unrelated files), and both strategies', async () => {
    const dir = new MockDirectoryHandle('CloudDrive');
    storedHandle = dir;
    dir.seedFile('notes.txt', 'keep me');
    dir.seedFile('pawlum-backup-2026-01-01.zip', new Uint8Array([1]));
    dir.seedFile('pawlum-backup-2026-01-02.zip', new Uint8Array([2]));
    dir.seedFile('pawlum-backup-2026-01-03.zip', new Uint8Array([3]));

    const service = createService();

    prefsMock.folderSyncFileStrategy.mockReturnValue('rolling');
    const rolling = await service.syncNow();
    expect(rolling.filesWritten).toEqual(['pawlum-backup.zip']);
    expect(rolling.prunedFiles).toEqual([]);
    expect(dir.files.has('pawlum-backup.zip')).toBe(true);

    prefsMock.folderSyncFileStrategy.mockReturnValue('dated');
    const dated = await service.syncNow();
    expect(dated.filesWritten).toHaveLength(1);
    expect(dated.filesWritten[0]).toMatch(/^pawlum-backup-\d{4}-\d{2}-\d{2}\.zip$/);
    expect(dated.prunedFiles).toEqual([
      'pawlum-backup-2026-01-02.zip',
      'pawlum-backup-2026-01-01.zip',
    ]);
    expect(dir.files.has('notes.txt')).toBe(true);

    prefsMock.folderSyncFileStrategy.mockReturnValue('both');
    const both = await service.syncNow();
    expect(both.filesWritten).toHaveLength(2);
    expect(both.filesWritten[0]).toBe('pawlum-backup.zip');
    expect(both.filesWritten[1]).toMatch(/^pawlum-backup-\d{4}-\d{2}-\d{2}\.zip$/);
    expect(prefsMock.markFolderSyncNow).toHaveBeenCalled();
    expect(prefsMock.markBackupExported).toHaveBeenCalled();
    expect(tabSyncMock.notify).toHaveBeenCalledWith('preferences');
  });

  it('requires passphrase in encrypted mode and calls exportEncryptedZipBackup', async () => {
    const dir = new MockDirectoryHandle();
    storedHandle = dir;
    prefsMock.folderSyncEncryptBackups.mockReturnValue(true);

    const service = createService();
    await expect(service.syncNow({ password: '   ' })).rejects.toMatchObject({
      code: 'PASSPHRASE_REQUIRED',
    });

    const result = await service.syncNow({ password: 'correct horse battery staple' });
    expect(result.encrypted).toBe(true);
    expect(result.filesWritten).toEqual(['pawlum-backup.enc.json']);
    expect(dataPortabilityMock.exportEncryptedZipBackup).toHaveBeenCalledWith(
      'correct horse battery staple',
      { includeEbooks: false, includeAudiobooks: false },
      { suppressBackgroundTask: true }
    );
    expect(dir.files.has('pawlum-backup.enc.json')).toBe(true);
  });

  it('syncs cleanly while offlineMode is enabled', async () => {
    const dir = new MockDirectoryHandle();
    storedHandle = dir;
    prefsMock.offlineMode.mockReturnValue(true);

    const service = createService();
    const result = await service.syncNow();
    expect(result.filesWritten).toEqual(['pawlum-backup.zip']);
    expect(dataPortabilityMock.exportZipBundle).toHaveBeenCalledWith(
      {
        includeEbooks: false,
        includeAudiobooks: false,
      },
      { suppressBackgroundTask: true }
    );
  });

  it('aborts writable stream and throws WRITE_FAILED when disk write fails', async () => {
    const dir = new MockDirectoryHandle();
    dir.failNextWrite = true;
    storedHandle = dir;

    const service = createService();
    await expect(service.syncNow()).rejects.toMatchObject({
      code: 'WRITE_FAILED',
    });
    expect(dir.files.get('pawlum-backup.zip')?.abortCalls).toBe(1);
    expect(service.isSyncing()).toBe(false);
  });

  it('reads latest backup file and throws NO_BACKUP_FOUND on empty folder', async () => {
    const dir = new MockDirectoryHandle();
    storedHandle = dir;

    const service = createService();
    await expect(service.readLatestBackupFile()).rejects.toBeInstanceOf(FolderSyncError);
    await expect(service.readLatestBackupFile()).rejects.toMatchObject({
      code: 'NO_BACKUP_FOUND',
    });

    dir.seedFile('unrelated.txt', 'hello', 9999999999999);
    dir.seedFile('pawlum-backup-2026-01-01.zip', new Uint8Array([1]), 1000);
    dir.seedFile('pawlum-backup.enc.json', '{"enc":true}', 5000);

    const latest = await service.readLatestBackupFile();
    expect(latest.name).toBe('pawlum-backup.enc.json');
  });

  it('runs auto-sync silently when due, granted, and unencrypted', async () => {
    const dir = new MockDirectoryHandle();
    storedHandle = dir;
    prefsMock.folderSyncFrequency.mockReturnValue('daily');
    prefsMock.lastFolderSyncAt.mockReturnValue(null);

    const service = createService();
    await service.runAutoSyncIfDue();

    expect(dataPortabilityMock.exportZipBundle).toHaveBeenCalledTimes(1);
    expect(service.needsReauthForAutoSync()).toBe(false);
    expect(service.lastSyncFiles()).toEqual(['pawlum-backup.zip']);
  });

  it('flags needsReauthForAutoSync when due and permission is prompt or encryption is enabled', async () => {
    const dir = new MockDirectoryHandle();
    dir.permission = 'prompt';
    storedHandle = dir;
    prefsMock.folderSyncFrequency.mockReturnValue('daily');
    prefsMock.lastFolderSyncAt.mockReturnValue(null);

    const service = createService();
    await service.runAutoSyncIfDue();
    expect(dir.requestPermission).not.toHaveBeenCalled();
    expect(dataPortabilityMock.exportZipBundle).not.toHaveBeenCalled();
    expect(service.needsReauthForAutoSync()).toBe(true);

    service.resetMemoryState();
    dir.permission = 'granted';
    prefsMock.folderSyncEncryptBackups.mockReturnValue(true);
    await service.runAutoSyncIfDue();
    expect(dataPortabilityMock.exportEncryptedZipBackup).not.toHaveBeenCalled();
    expect(service.needsReauthForAutoSync()).toBe(true);

    // Remote factoryReset clears memory state
    remoteChangeCb?.();
    expect(service.linkedFolderName()).toBeNull();
    expect(service.needsReauthForAutoSync()).toBe(false);
  });

  it('tracks a single folder-sync background task and passes suppressBackgroundTask to DataPortabilityService', async () => {
    const dir = new MockDirectoryHandle('MyVault');
    storedHandle = dir;
    const service = createService();
    const backgroundTasks = TestBed.inject(BackgroundTaskService);

    await service.syncNow();

    expect(dataPortabilityMock.exportZipBundle).toHaveBeenCalledWith(
      { includeEbooks: false, includeAudiobooks: false },
      { suppressBackgroundTask: true }
    );
    const tasks = backgroundTasks.tasks();
    expect(tasks).toHaveLength(1);
    expect(tasks[0].category).toBe('folder-sync');
    expect(tasks[0].status).toBe('completed');
    expect(tasks[0].subtitle).toContain('pawlum-backup.zip');
    expect(tasks[0].subtitle).toContain('MyVault');
  });

  it('marks folder-sync task failed with retry on write failure', async () => {
    const dir = new MockDirectoryHandle('MyVault');
    dir.failNextWrite = true;
    storedHandle = dir;
    const service = createService();
    const backgroundTasks = TestBed.inject(BackgroundTaskService);

    await expect(service.syncNow()).rejects.toMatchObject({ code: 'WRITE_FAILED' });

    const failed = backgroundTasks.failedTasks();
    expect(failed).toHaveLength(1);
    expect(failed[0].category).toBe('folder-sync');
    expect(failed[0].hasRetry).toBe(true);

    backgroundTasks.retryTask(failed[0].id);
    await vi.waitFor(() => {
      expect(backgroundTasks.completedTasks()).toHaveLength(1);
    });
    expect(backgroundTasks.completedTasks()[0].category).toBe('folder-sync');
  });
});
