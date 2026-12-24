import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { FolderSyncPermissionStatus } from '../../models/local-folder-sync.model';
import { DataPortabilityService } from '../../services/data-portability.service';
import { FolderSyncError, LocalFolderSyncService } from '../../services/local-folder-sync.service';
import { LocalFolderSyncPanelComponent } from './local-folder-sync-panel';

function createMockFolderSyncService() {
  const isSupported = signal<boolean>(true);
  const linkedFolderName = signal<string | null>(null);
  const permissionState = signal<FolderSyncPermissionStatus>('unlinked');
  const isSyncing = signal<boolean>(false);
  const isRestoring = signal<boolean>(false);
  const needsReauthForAutoSync = signal<boolean>(false);
  const isLinked = signal<boolean>(false);
  const isSyncDue = signal<boolean>(false);

  return {
    isSupported,
    linkedFolderName,
    permissionState,
    isSyncing,
    isRestoring,
    needsReauthForAutoSync,
    isLinked,
    isSyncDue,
    initialize: vi.fn().mockResolvedValue(undefined),
    linkFolder: vi.fn().mockImplementation(async () => {
      linkedFolderName.set('Pawlum Backups');
      permissionState.set('granted');
      isLinked.set(true);
      return 'linked' as const;
    }),
    unlinkFolder: vi.fn().mockImplementation(async () => {
      linkedFolderName.set(null);
      permissionState.set('unlinked');
      isLinked.set(false);
    }),
    syncNow: vi.fn().mockResolvedValue({
      filesWritten: ['pawlum-backup.zip'],
      prunedFiles: [],
      syncedAt: '2026-12-24T10:00:00.000Z',
      encrypted: false,
      includeEbooks: false,
    }),
    readLatestBackupFile: vi.fn().mockResolvedValue(
      new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], 'pawlum-backup.zip', {
        type: 'application/zip',
      })
    ),
  };
}

describe('LocalFolderSyncPanelComponent', () => {
  let fixture: ComponentFixture<LocalFolderSyncPanelComponent>;
  let component: LocalFolderSyncPanelComponent;
  let mockFolderSync: ReturnType<typeof createMockFolderSyncService>;
  let mockPortability: { downloadZipBundle: ReturnType<typeof vi.fn> };
  let appPreferences: AppPreferencesService;
  let i18n: I18nService;

  beforeEach(async () => {
    mockFolderSync = createMockFolderSyncService();
    mockPortability = {
      downloadZipBundle: vi.fn().mockResolvedValue(undefined),
    };

    await TestBed.configureTestingModule({
      imports: [LocalFolderSyncPanelComponent],
      providers: [
        { provide: LocalFolderSyncService, useValue: mockFolderSync },
        { provide: DataPortabilityService, useValue: mockPortability },
      ],
    }).compileComponents();

    appPreferences = TestBed.inject(AppPreferencesService);
    appPreferences.setFolderSyncFrequency('off');
    appPreferences.setFolderSyncFileStrategy('rolling');
    appPreferences.setFolderSyncMaxSnapshots(5);
    appPreferences.setFolderSyncIncludeEbooks(false);
    appPreferences.setFolderSyncEncryptBackups(false);

    i18n = TestBed.inject(I18nService);
    i18n.setLocale('es');

    fixture = TestBed.createComponent(LocalFolderSyncPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('initializes LocalFolderSyncService on mount', () => {
    expect(mockFolderSync.initialize).toHaveBeenCalledTimes(1);
  });

  it('renders unsupported browser fallback card and triggers manual .ZIP download', async () => {
    mockFolderSync.isSupported.set(false);
    mockFolderSync.permissionState.set('unsupported');
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-unsupported-card"]'
    );
    expect(card).not.toBeNull();

    const statusSpy = vi.spyOn(component.statusFeedback, 'emit');
    const fallbackBtn = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-fallback-download-btn"]'
    ) as HTMLButtonElement;
    fallbackBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockPortability.downloadZipBundle).toHaveBeenCalledTimes(1);
    expect(statusSpy).toHaveBeenCalledWith(i18n.t().settings.folderSync.fallbackDownloadSuccess);
  });

  it('renders unlinked state and links a folder on click', async () => {
    const linkBtn = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-link-btn"]'
    ) as HTMLButtonElement;
    expect(linkBtn).not.toBeNull();

    const statusSpy = vi.spyOn(component.statusFeedback, 'emit');
    linkBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockFolderSync.linkFolder).toHaveBeenCalledTimes(1);
    expect(statusSpy).toHaveBeenCalledWith(
      i18n.t().settings.folderSync.linkSuccess.replace('{name}', 'Pawlum Backups')
    );
    expect(
      fixture.nativeElement.querySelector('[data-testid="folder-sync-folder-name"]')?.textContent
    ).toContain('Pawlum Backups');
  });

  it('syncs immediately when unencrypted and shows permission error on denial', async () => {
    mockFolderSync.linkedFolderName.set('Nextcloud');
    mockFolderSync.permissionState.set('granted');
    mockFolderSync.isLinked.set(true);
    fixture.detectChanges();

    const statusSpy = vi.spyOn(component.statusFeedback, 'emit');
    const syncBtn = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-now-btn"]'
    ) as HTMLButtonElement;
    syncBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockFolderSync.syncNow).toHaveBeenCalledWith({ password: undefined, interactive: true });
    expect(statusSpy).toHaveBeenCalledWith(
      i18n.t().settings.folderSync.syncSuccess.replace('{files}', 'pawlum-backup.zip')
    );

    const errorSpy = vi.spyOn(component.errorFeedback, 'emit');
    mockFolderSync.syncNow.mockRejectedValueOnce(new FolderSyncError('PERMISSION_DENIED'));
    syncBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(errorSpy).toHaveBeenCalledWith(i18n.t().settings.folderSync.syncErrorPermission);
  });

  it('prompts for ephemeral passphrase when encryption is enabled and clears it after sync', async () => {
    mockFolderSync.linkedFolderName.set('Dropbox');
    mockFolderSync.permissionState.set('granted');
    mockFolderSync.isLinked.set(true);
    appPreferences.setFolderSyncEncryptBackups(true);
    fixture.detectChanges();

    const syncBtn = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-now-btn"]'
    ) as HTMLButtonElement;
    syncBtn.click();
    fixture.detectChanges();

    const prompt = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-passphrase-prompt"]'
    );
    expect(prompt).not.toBeNull();
    expect(mockFolderSync.syncNow).not.toHaveBeenCalled();

    const input = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-passphrase-input"]'
    ) as HTMLInputElement;
    expect(input.getAttribute('id')).toBe('folder-sync-passphrase');
    expect(input.getAttribute('name')).toBe('folderSyncPassphrase');
    expect(input.type).toBe('password');

    const toggleVisibility = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-toggle-passphrase-visibility-btn"]'
    ) as HTMLButtonElement;
    toggleVisibility.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');

    input.value = 'SuperSecret!23';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const confirmBtn = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-confirm-encrypted-btn"]'
    ) as HTMLButtonElement;
    confirmBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockFolderSync.syncNow).toHaveBeenCalledWith({
      password: 'SuperSecret!23',
      interactive: true,
    });
    expect(component.passphrase()).toBe('');
    expect(component.showPassphrasePrompt()).toBe(false);
  });

  it('emits restoreFileLoaded when restoring from folder and reports NO_BACKUP_FOUND', async () => {
    mockFolderSync.linkedFolderName.set('Syncthing');
    mockFolderSync.permissionState.set('granted');
    mockFolderSync.isLinked.set(true);
    fixture.detectChanges();

    const restoreSpy = vi.spyOn(component.restoreFileLoaded, 'emit');
    const restoreBtn = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-restore-btn"]'
    ) as HTMLButtonElement;
    restoreBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockFolderSync.readLatestBackupFile).toHaveBeenCalledTimes(1);
    expect(restoreSpy).toHaveBeenCalledWith(expect.any(File));

    const errorSpy = vi.spyOn(component.errorFeedback, 'emit');
    mockFolderSync.readLatestBackupFile.mockRejectedValueOnce(
      new FolderSyncError('NO_BACKUP_FOUND')
    );
    restoreBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(errorSpy).toHaveBeenCalledWith(i18n.t().settings.folderSync.restoreErrorNoBackup);
  });

  it('displays re-auth banner when needsReauthForAutoSync is true and triggers sync on click', async () => {
    mockFolderSync.linkedFolderName.set('Drive');
    mockFolderSync.permissionState.set('prompt');
    mockFolderSync.isLinked.set(true);
    mockFolderSync.needsReauthForAutoSync.set(true);
    fixture.detectChanges();

    const banner = fixture.nativeElement.querySelector('[data-testid="folder-sync-reauth-banner"]');
    expect(banner).not.toBeNull();

    const reauthBtn = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-reauth-btn"]'
    ) as HTMLButtonElement;
    reauthBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockFolderSync.syncNow).toHaveBeenCalledWith({ password: undefined, interactive: true });
  });

  it('handles change/unlink actions and updates configuration preferences', async () => {
    mockFolderSync.linkedFolderName.set('Drive');
    mockFolderSync.permissionState.set('granted');
    mockFolderSync.isLinked.set(true);
    fixture.detectChanges();

    component.onFrequencyChange('daily');
    component.onStrategyChange('dated');
    component.onMaxSnapshotsChange('10');
    fixture.detectChanges();

    expect(appPreferences.folderSyncFrequency()).toBe('daily');
    expect(appPreferences.folderSyncFileStrategy()).toBe('dated');
    expect(appPreferences.folderSyncMaxSnapshots()).toBe(10);
    expect(
      fixture.nativeElement.querySelector('[data-testid="folder-sync-max-snapshots-select"]')
    ).not.toBeNull();

    const ebooksToggle = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-include-ebooks-toggle"]'
    ) as HTMLButtonElement;
    ebooksToggle.click();
    fixture.detectChanges();
    expect(appPreferences.folderSyncIncludeEbooks()).toBe(true);

    const encryptToggle = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-encrypt-toggle"]'
    ) as HTMLButtonElement;
    encryptToggle.click();
    fixture.detectChanges();
    expect(appPreferences.folderSyncEncryptBackups()).toBe(true);

    const changeBtn = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-change-btn"]'
    ) as HTMLButtonElement;
    changeBtn.click();
    await fixture.whenStable();
    expect(mockFolderSync.linkFolder).toHaveBeenCalledTimes(1);

    const unlinkBtn = fixture.nativeElement.querySelector(
      '[data-testid="folder-sync-unlink-btn"]'
    ) as HTMLButtonElement;
    unlinkBtn.click();
    await fixture.whenStable();
    expect(mockFolderSync.unlinkFolder).toHaveBeenCalledTimes(1);
  });
});
