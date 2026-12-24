import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { ImportPreviewSummary } from '../../models/data-portability.model';
import { CoverEnrichmentService } from '../../services/cover-enrichment.service';
import { DataPortabilityService } from '../../services/data-portability.service';
import { BackupCryptoError } from '../../utils/backup-crypto.utils';
import { BackupExportPanelComponent } from '../backup-export-panel/backup-export-panel';
import { BackupImportPanelComponent } from '../backup-import-panel/backup-import-panel';
import { DataPortabilitySectionComponent } from './data-portability-section';

function buildPreview(overrides: Partial<ImportPreviewSummary> = {}): ImportPreviewSummary {
  return {
    format: 'json',
    fileName: 'bookstack-backup.json',
    validBooks: [
      {
        id: 'book-1',
        title: 'Dune',
        author: 'Frank Herbert',
        status: 'reading',
        totalPages: 500,
        currentPage: 120,
        format: 'physical',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    validReadingLogs: [
      {
        id: 'log-1',
        bookId: 'book-1',
        date: '2026-01-02',
        pagesRead: 35,
        createdAt: '2026-01-02T10:00:00.000Z',
      },
    ],
    validSeriesMetadata: [],
    readingGoals: {
      year: 2026,
      targetBooks: 24,
      targetPages: 6000,
    },
    preferences: null,
    hasPreferences: false,
    invalidBooksCount: 1,
    invalidLogsCount: 0,
    invalidSeriesMetadataCount: 0,
    duplicateBooksCount: 0,
    newBooksCount: 1,
    ...overrides,
  };
}

describe('DataPortabilitySectionComponent', () => {
  let fixture: ComponentFixture<DataPortabilitySectionComponent>;
  let component: DataPortabilitySectionComponent;
  const exportPanel = () =>
    fixture.debugElement.query(By.directive(BackupExportPanelComponent))
      .componentInstance as BackupExportPanelComponent;
  const importPanel = () =>
    fixture.debugElement.query(By.directive(BackupImportPanelComponent))
      .componentInstance as BackupImportPanelComponent;
  let i18n: I18nService;

  const mockPortabilityService = {
    downloadZipBundle: vi.fn().mockResolvedValue(undefined),
    downloadJsonBackup: vi.fn().mockResolvedValue(undefined),
    downloadLightweightJsonBackup: vi.fn().mockResolvedValue(undefined),
    downloadEncryptedZipBackup: vi.fn().mockResolvedValue(undefined),
    downloadEncryptedJsonBackup: vi.fn().mockResolvedValue(undefined),
    downloadStructuredEbooksZip: vi.fn().mockResolvedValue(undefined),
    downloadCsvCatalog: vi.fn(),
    detectEncryptedBackup: vi.fn().mockReturnValue(false),
    decryptBackupFile: vi.fn(),
    analyzeImportFile: vi.fn(),
    analyzeImportZipFile: vi.fn(),
    executeImport: vi.fn(),
  };

  const mockCoverEnrichmentService = {
    runIntegralEnrichment: vi.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [DataPortabilitySectionComponent],
      providers: [
        { provide: DataPortabilityService, useValue: mockPortabilityService },
        { provide: CoverEnrichmentService, useValue: mockCoverEnrichmentService },
      ],
    }).compileComponents();

    i18n = TestBed.inject(I18nService);
    i18n.setLocale('es');

    fixture = TestBed.createComponent(DataPortabilitySectionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('triggers ZIP, full JSON, light JSON, and CSV downloads and shows feedback status', async () => {
    const zipBtn = fixture.nativeElement.querySelector(
      '[data-testid="export-zip-btn"]'
    ) as HTMLButtonElement;
    zipBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockPortabilityService.downloadZipBundle).toHaveBeenCalledTimes(1);
    expect(
      fixture.nativeElement.querySelector('[data-testid="portability-status-banner"]')?.textContent
    ).toContain(i18n.t().settings.portability.exportSuccessZip);

    const moreOptionsBtn = fixture.nativeElement.querySelector(
      '[data-testid="toggle-more-export-options-btn"]'
    ) as HTMLButtonElement;
    moreOptionsBtn.click();
    fixture.detectChanges();

    const jsonBtn = fixture.nativeElement.querySelector(
      '[data-testid="export-json-btn"]'
    ) as HTMLButtonElement;
    jsonBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockPortabilityService.downloadJsonBackup).toHaveBeenCalledTimes(1);
    expect(
      fixture.nativeElement.querySelector('[data-testid="portability-status-banner"]')?.textContent
    ).toContain(i18n.t().settings.portability.exportSuccessJson);

    const lightJsonBtn = fixture.nativeElement.querySelector(
      '[data-testid="export-json-light-btn"]'
    ) as HTMLButtonElement;
    lightJsonBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockPortabilityService.downloadLightweightJsonBackup).toHaveBeenCalledTimes(1);
    expect(
      fixture.nativeElement.querySelector('[data-testid="portability-status-banner"]')?.textContent
    ).toContain(i18n.t().settings.portability.exportSuccessLightJson);

    const csvBtn = fixture.nativeElement.querySelector(
      '[data-testid="export-csv-btn"]'
    ) as HTMLButtonElement;
    csvBtn.click();
    fixture.detectChanges();

    expect(mockPortabilityService.downloadCsvCatalog).toHaveBeenCalledTimes(1);
    expect(
      fixture.nativeElement.querySelector('[data-testid="portability-status-banner"]')?.textContent
    ).toContain(i18n.t().settings.portability.exportSuccessCsv);
  });

  it('analyzes selected .zip file using analyzeImportZipFile', async () => {
    const zipPreview = buildPreview({ format: 'zip', fileName: 'library.zip' });
    mockPortabilityService.analyzeImportZipFile.mockResolvedValue(zipPreview);

    const zipBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
    const zipFile = new File([zipBytes], 'library.zip', { type: 'application/zip' });

    await importPanel().onFileSelected({ target: { files: [zipFile] } } as unknown as Event);
    fixture.detectChanges();

    expect(mockPortabilityService.analyzeImportZipFile).toHaveBeenCalledWith(
      'library.zip',
      expect.any(Uint8Array)
    );
    expect(
      fixture.nativeElement.querySelector('[data-testid="import-preview-format"]')?.textContent
    ).toContain('zip');
  });

  it('detects ZIP archive by magic header bytes when MIME and extension are absent and displays series & cover counts', async () => {
    const zipPreview = buildPreview({
      format: 'zip',
      fileName: 'backup-bundle',
      validSeriesMetadata: [
        {
          id: 'saga-1',
          normalizedKey: 'cosmere',
          name: 'Cosmere',
          publicationStatus: 'ongoing',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      rehydratedCoversCount: 3,
    });
    mockPortabilityService.analyzeImportZipFile.mockResolvedValue(zipPreview);

    const zipBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    const extensionlessZip = new File([zipBytes], 'backup-bundle', { type: '' });

    await importPanel().onFileSelected({
      target: { files: [extensionlessZip] },
    } as unknown as Event);
    fixture.detectChanges();

    expect(mockPortabilityService.analyzeImportZipFile).toHaveBeenCalledWith(
      'backup-bundle',
      expect.any(Uint8Array)
    );
    expect(
      fixture.nativeElement.querySelector('[data-testid="import-preview-series-count"]')
        ?.textContent
    ).toContain('1');
    expect(
      fixture.nativeElement.querySelector('[data-testid="import-preview-covers-count"]')
        ?.textContent
    ).toContain('3');
  });

  it('shows exportErrorGeneric when async ZIP export rejects', async () => {
    mockPortabilityService.downloadZipBundle.mockRejectedValue(new Error('Export failed'));

    await exportPanel().onExportZip();
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="portability-error-banner"]')?.textContent
    ).toContain(i18n.t().settings.portability.exportErrorGeneric);
    expect(exportPanel().isExporting()).toBe(false);
  });

  it('analyzes selected file and renders the validation preview panel', async () => {
    const preview = buildPreview();
    mockPortabilityService.analyzeImportFile.mockReturnValue(preview);

    const file = new File(['{"books":[]}'], 'bookstack-backup.json', { type: 'application/json' });
    const fileInput = fixture.nativeElement.querySelector(
      '[data-testid="import-file-input"]'
    ) as HTMLInputElement;

    Object.defineProperty(fileInput, 'files', {
      value: [file],
      configurable: true,
    });

    await importPanel().onFileSelected({ target: fileInput } as unknown as Event);
    fixture.detectChanges();

    expect(mockPortabilityService.analyzeImportFile).toHaveBeenCalledWith(
      'bookstack-backup.json',
      '{"books":[]}'
    );

    const previewPanel = fixture.nativeElement.querySelector(
      '[data-testid="import-preview-panel"]'
    ) as HTMLElement;
    expect(previewPanel).not.toBeNull();
    expect(previewPanel.textContent).toContain('bookstack-backup.json');
    expect(
      fixture.nativeElement.querySelector('[data-testid="import-preview-format"]')?.textContent
    ).toContain('json');
    expect(importPanel().conflictMode()).toBe('merge');
  });

  it('shows an error banner when file analysis fails or yields no valid records', async () => {
    mockPortabilityService.analyzeImportFile.mockImplementation(() => {
      throw new Error('Invalid JSON');
    });

    const invalidFile = new File(['{bad'], 'broken.json', { type: 'application/json' });
    await importPanel().onFileSelected({
      target: { files: [invalidFile] },
    } as unknown as Event);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="portability-error-banner"]')?.textContent
    ).toContain(i18n.t().settings.portability.importErrorInvalidFile);
    expect(fixture.nativeElement.querySelector('[data-testid="import-preview-panel"]')).toBeNull();

    mockPortabilityService.analyzeImportFile.mockReturnValue(
      buildPreview({ validBooks: [], validReadingLogs: [] })
    );
    const emptyFile = new File(['{}'], 'empty.json', { type: 'application/json' });
    await importPanel().onFileSelected({
      target: { files: [emptyFile] },
    } as unknown as Event);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="portability-error-banner"]')?.textContent
    ).toContain(i18n.t().settings.portability.importErrorNoValidRecords);
  });

  it('rejects oversized backup files (>100MB) without reading them into memory', async () => {
    const hugeFile = new File(['{}'], 'huge.json', { type: 'application/json' });
    Object.defineProperty(hugeFile, 'size', { value: 101 * 1024 * 1024 });

    await importPanel().onFileSelected({
      target: { files: [hugeFile] },
    } as unknown as Event);
    fixture.detectChanges();

    expect(mockPortabilityService.analyzeImportFile).not.toHaveBeenCalled();
    expect(
      fixture.nativeElement.querySelector('[data-testid="portability-error-banner"]')?.textContent
    ).toContain(i18n.t().settings.portability.importErrorInvalidFile);
  });

  it('toggles between merge and overwrite conflict modes with overwrite warning', () => {
    importPanel().previewSummary.set(buildPreview());
    fixture.detectChanges();

    const mergeBtn = fixture.nativeElement.querySelector(
      '[data-testid="import-mode-merge"]'
    ) as HTMLButtonElement;
    const overwriteBtn = fixture.nativeElement.querySelector(
      '[data-testid="import-mode-overwrite"]'
    ) as HTMLButtonElement;

    expect(mergeBtn.getAttribute('aria-checked')).toBe('true');
    expect(overwriteBtn.getAttribute('aria-checked')).toBe('false');
    expect(
      fixture.nativeElement.querySelector('[data-testid="import-overwrite-warning"]')
    ).toBeNull();

    overwriteBtn.click();
    fixture.detectChanges();

    expect(importPanel().conflictMode()).toBe('overwrite');
    expect(overwriteBtn.getAttribute('aria-checked')).toBe('true');
    expect(
      fixture.nativeElement.querySelector('[data-testid="import-overwrite-warning"]')?.textContent
    ).toContain(i18n.t().settings.portability.modeOverwriteWarning);
  });

  it('executes import, emits dataChanged, and clears preview on confirm', async () => {
    const preview = buildPreview();
    importPanel().previewSummary.set(preview);
    importPanel().setConflictMode('overwrite');
    mockPortabilityService.executeImport.mockResolvedValue({
      mode: 'overwrite',
      format: 'json',
      booksImported: 1,
      logsImported: 1,
      skippedRecords: 1,
      goalsRestored: true,
      preferencesRestored: false,
      missingCoversCount: 0,
      missingCoversWithIsbnCount: 0,
      incompleteMetadataCount: 0,
    });
    const emitSpy = vi.spyOn(component.dataChanged, 'emit');
    fixture.detectChanges();

    const confirmBtn = fixture.nativeElement.querySelector(
      '[data-testid="confirm-import-btn"]'
    ) as HTMLButtonElement;
    confirmBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockPortabilityService.executeImport).toHaveBeenCalledWith(preview, 'overwrite', {
      applyPreferences: true,
    });
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(importPanel().previewSummary()).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="portability-status-banner"]')?.textContent
    ).toContain(i18n.t().settings.portability.importSuccessMessage);
  });

  it('clears preview and resets conflict mode on cancel', () => {
    importPanel().previewSummary.set(buildPreview());
    importPanel().setConflictMode('overwrite');
    fixture.detectChanges();

    const cancelBtn = fixture.nativeElement.querySelector(
      '[data-testid="cancel-import-btn"]'
    ) as HTMLButtonElement;
    cancelBtn.click();
    fixture.detectChanges();

    expect(importPanel().previewSummary()).toBeNull();
    expect(importPanel().conflictMode()).toBe('merge');
    expect(fixture.nativeElement.querySelector('[data-testid="import-preview-panel"]')).toBeNull();
  });

  it('renders post-import cover enrichment prompt when missingCoversCount > 0 and emits requestCoverEnrichment', async () => {
    importPanel().previewSummary.set(buildPreview());
    importPanel().autoEnrichOnImport.set(false);
    mockPortabilityService.executeImport.mockResolvedValue({
      mode: 'merge',
      format: 'csv',
      booksImported: 5,
      logsImported: 0,
      skippedRecords: 0,
      goalsRestored: false,
      preferencesRestored: false,
      missingCoversCount: 4,
      missingCoversWithIsbnCount: 3,
      incompleteMetadataCount: 4,
    });
    const emitSpy = vi.spyOn(component.requestCoverEnrichment, 'emit');
    fixture.detectChanges();

    const confirmBtn = fixture.nativeElement.querySelector(
      '[data-testid="confirm-import-btn"]'
    ) as HTMLButtonElement;
    confirmBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const callout = fixture.nativeElement.querySelector(
      '[data-testid="post-import-cover-enrichment-callout"]'
    ) as HTMLElement | null;
    expect(callout).not.toBeNull();
    expect(callout?.textContent).toContain('4');
    expect(callout?.textContent).toContain('3');

    const enrichBtn = fixture.nativeElement.querySelector(
      '[data-testid="post-import-enrich-covers-btn"]'
    ) as HTMLButtonElement;
    enrichBtn.click();
    expect(emitSpy).toHaveBeenCalledTimes(1);
  });

  it('does not render post-import cover enrichment prompt when missingCoversCount is 0', async () => {
    importPanel().previewSummary.set(buildPreview());
    importPanel().autoEnrichOnImport.set(false);
    mockPortabilityService.executeImport.mockResolvedValue({
      mode: 'merge',
      format: 'json',
      booksImported: 1,
      logsImported: 1,
      skippedRecords: 0,
      goalsRestored: false,
      preferencesRestored: false,
      missingCoversCount: 0,
      missingCoversWithIsbnCount: 0,
      incompleteMetadataCount: 0,
    });
    fixture.detectChanges();

    const confirmBtn = fixture.nativeElement.querySelector(
      '[data-testid="confirm-import-btn"]'
    ) as HTMLButtonElement;
    confirmBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="post-import-cover-enrichment-callout"]')
    ).toBeNull();
  });

  it('auto-enriches when import-auto-enrich-checkbox is checked and skips when unchecked', async () => {
    const preview = buildPreview();
    importPanel().previewSummary.set(preview);
    mockPortabilityService.executeImport.mockResolvedValue({
      mode: 'merge',
      format: 'json',
      booksImported: 1,
      logsImported: 0,
      seriesMetadataImported: 0,
      skippedRecords: 0,
      goalsRestored: false,
      preferencesRestored: false,
      missingCoversCount: 1,
      missingCoversWithIsbnCount: 0,
      incompleteMetadataCount: 1,
    });
    const enrichEmitSpy = vi.spyOn(component.requestCoverEnrichment, 'emit');
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector(
      '[data-testid="import-auto-enrich-checkbox"]'
    ) as HTMLInputElement;
    expect(checkbox).not.toBeNull();
    expect(checkbox.checked).toBe(true);

    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const confirmBtn = fixture.nativeElement.querySelector(
      '[data-testid="confirm-import-btn"]'
    ) as HTMLButtonElement;
    confirmBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockCoverEnrichmentService.runIntegralEnrichment).not.toHaveBeenCalled();

    importPanel().previewSummary.set(preview);
    importPanel().autoEnrichOnImport.set(true);
    fixture.detectChanges();

    const confirmBtnAgain = fixture.nativeElement.querySelector(
      '[data-testid="confirm-import-btn"]'
    ) as HTMLButtonElement;
    confirmBtnAgain.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(enrichEmitSpy).toHaveBeenCalledTimes(1);
    expect(mockCoverEnrichmentService.runIntegralEnrichment).toHaveBeenCalledTimes(1);
  });

  it('requires danger confirmation when overwriting a non-empty local library', async () => {
    const booksService = TestBed.inject(BooksService);
    const readingLogService = TestBed.inject(ReadingLogService);
    const confirmDialogService = TestBed.inject(ConfirmDialogService);
    const preview = buildPreview();
    vi.spyOn(booksService, 'books').mockReturnValue(preview.validBooks);
    vi.spyOn(readingLogService, 'readingLogs').mockReturnValue(preview.validReadingLogs);

    importPanel().previewSummary.set(preview);
    importPanel().setConflictMode('overwrite');
    mockPortabilityService.executeImport.mockResolvedValue({
      mode: 'overwrite',
      format: 'json',
      booksImported: 1,
      logsImported: 1,
      skippedRecords: 0,
      goalsRestored: false,
      preferencesRestored: false,
      missingCoversCount: 0,
      missingCoversWithIsbnCount: 0,
      incompleteMetadataCount: 0,
    });

    const importPromise = importPanel().confirmImport();
    const dialog = confirmDialogService.activeDialog();
    expect(dialog).not.toBeNull();
    expect(dialog?.severity).toBe('danger');
    expect(dialog?.suppressibleKey).toBeUndefined();

    confirmDialogService.cancel();
    await importPromise;
    expect(mockPortabilityService.executeImport).not.toHaveBeenCalled();

    const confirmedPromise = importPanel().confirmImport();
    confirmDialogService.accept();
    await confirmedPromise;
    expect(mockPortabilityService.executeImport).toHaveBeenCalledWith(preview, 'overwrite', {
      applyPreferences: true,
    });
  });

  it('toggles includePreferencesInBackup, shows last backup indicator, and allows opting out of preference restore', async () => {
    const lastBackupEl = fixture.nativeElement.querySelector(
      '[data-testid="last-backup-indicator"]'
    ) as HTMLElement;
    expect(lastBackupEl.textContent).toContain('Sin copias registradas');

    const toggleBtn = fixture.nativeElement.querySelector(
      '[data-testid="include-preferences-toggle"]'
    ) as HTMLButtonElement;
    expect(toggleBtn.getAttribute('aria-checked')).toBe('true');
    toggleBtn.click();
    fixture.detectChanges();
    expect(toggleBtn.getAttribute('aria-checked')).toBe('false');

    const previewWithPrefs = buildPreview({
      hasPreferences: true,
      preferences: { locale: 'en', theme: 'dark' },
    });
    importPanel().previewSummary.set(previewWithPrefs);
    fixture.detectChanges();

    const restoreCheckbox = fixture.nativeElement.querySelector(
      '[data-testid="import-restore-preferences-checkbox"]'
    ) as HTMLInputElement;
    expect(restoreCheckbox).not.toBeNull();
    expect(restoreCheckbox.checked).toBe(true);

    restoreCheckbox.click();
    fixture.detectChanges();
    expect(restoreCheckbox.checked).toBe(false);

    mockPortabilityService.executeImport.mockResolvedValue({
      mode: 'merge',
      format: 'json',
      booksImported: 1,
      logsImported: 1,
      seriesMetadataImported: 0,
      skippedRecords: 0,
      goalsRestored: false,
      preferencesRestored: false,
      missingCoversCount: 0,
      missingCoversWithIsbnCount: 0,
      incompleteMetadataCount: 0,
    });

    await importPanel().confirmImport();
    expect(mockPortabilityService.executeImport).toHaveBeenCalledWith(previewWithPrefs, 'merge', {
      applyPreferences: false,
    });
  });

  it('encrypts JSON/ZIP exports when password encryption is enabled and clears password state', async () => {
    const toggle = fixture.nativeElement.querySelector(
      '[data-testid="pref-backup-encryption"]'
    ) as HTMLButtonElement;
    toggle.click();
    const moreOptionsBtn = fixture.nativeElement.querySelector(
      '[data-testid="toggle-more-export-options-btn"]'
    ) as HTMLButtonElement;
    moreOptionsBtn.click();
    fixture.detectChanges();

    const jsonBtn = fixture.nativeElement.querySelector(
      '[data-testid="export-json-btn"]'
    ) as HTMLButtonElement;
    expect(jsonBtn.disabled).toBe(true);

    const passwordInput = fixture.nativeElement.querySelector(
      '[data-testid="export-encryption-password"]'
    ) as HTMLInputElement;
    const confirmInput = fixture.nativeElement.querySelector(
      '[data-testid="export-encryption-confirm-password"]'
    ) as HTMLInputElement;

    passwordInput.value = 'Str0ngPass!1';
    passwordInput.dispatchEvent(new Event('input'));
    confirmInput.value = 'DifferentPass!1';
    confirmInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="password-mismatch-hint"]')
    ).not.toBeNull();
    expect(jsonBtn.disabled).toBe(true);

    confirmInput.value = 'Str0ngPass!1';
    confirmInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(jsonBtn.disabled).toBe(false);
    await exportPanel().onExportJson();
    fixture.detectChanges();

    expect(mockPortabilityService.downloadEncryptedJsonBackup).toHaveBeenCalledWith(
      'Str0ngPass!1',
      {
        includeCovers: true,
      }
    );
    expect(exportPanel().exportPassword()).toBe('');
    expect(exportPanel().exportConfirmPassword()).toBe('');

    passwordInput.value = 'ZipSecret!123';
    passwordInput.dispatchEvent(new Event('input'));
    confirmInput.value = 'ZipSecret!123';
    confirmInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    await exportPanel().onExportZip();
    fixture.detectChanges();

    expect(mockPortabilityService.downloadEncryptedZipBackup).toHaveBeenCalledWith('ZipSecret!123');
    expect(exportPanel().exportPassword()).toBe('');
  });

  it('prompts inline password for encrypted backup files and handles wrong password retry', async () => {
    const encryptedContent = JSON.stringify({ format: 'bookstack-encrypted-backup' });
    mockPortabilityService.detectEncryptedBackup.mockReturnValue(true);

    const file = new File([encryptedContent], 'backup.enc.json', { type: 'application/json' });
    await importPanel().onFileSelected({
      target: { files: [file], value: '' },
    } as unknown as Event);
    fixture.detectChanges();

    expect(importPanel().pendingEncryptedBackup()).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="encrypted-backup-prompt"]')
    ).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="portability-error-banner"]')
    ).toBeNull();

    mockPortabilityService.decryptBackupFile.mockRejectedValueOnce(
      new BackupCryptoError('INVALID_PASSWORD_OR_CORRUPTED', 'Wrong password')
    );

    const decryptInput = fixture.nativeElement.querySelector(
      '[data-testid="decrypt-backup-password"]'
    ) as HTMLInputElement;
    decryptInput.value = 'WrongPass';
    decryptInput.dispatchEvent(new Event('input'));
    await importPanel().unlockEncryptedBackup();
    fixture.detectChanges();

    expect(importPanel().pendingEncryptedBackup()).not.toBeNull();
    expect(component.errorMessage()).toBe(
      i18n.t().settings.portability.decryptErrorInvalidPassword
    );

    const expectedPreview = buildPreview({ fileName: 'backup.enc.json' });
    mockPortabilityService.decryptBackupFile.mockResolvedValueOnce(expectedPreview);
    decryptInput.value = 'CorrectPass1!';
    decryptInput.dispatchEvent(new Event('input'));
    await importPanel().unlockEncryptedBackup();
    fixture.detectChanges();

    expect(importPanel().pendingEncryptedBackup()).toBeNull();
    expect(importPanel().decryptPassword()).toBe('');
    expect(importPanel().previewSummary()).toEqual(expectedPreview);
  });

  it('disables eBook ZIP options when no eBooks are attached and enables them when eBooks exist', async () => {
    const moreOptionsBtn = fixture.nativeElement.querySelector(
      '[data-testid="toggle-more-export-options-btn"]'
    ) as HTMLButtonElement;
    moreOptionsBtn.click();
    fixture.detectChanges();

    const zipWithEbooksBtn = fixture.nativeElement.querySelector(
      '[data-testid="export-zip-with-ebooks-btn"]'
    ) as HTMLButtonElement;
    const libraryBtn = fixture.nativeElement.querySelector(
      '[data-testid="export-ebook-library-btn"]'
    ) as HTMLButtonElement;

    expect(zipWithEbooksBtn.disabled).toBe(true);
    expect(libraryBtn.disabled).toBe(true);

    const ebookStorage = TestBed.inject(EbookStorageService);
    await ebookStorage.saveFile({
      bookId: 'ui-ebook-1',
      fileName: 'dune.epub',
      mimeType: 'application/epub+zip',
      format: 'epub',
      sizeBytes: 2048,
      uploadedAt: '2026-12-01T10:00:00.000Z',
      blob: new Blob([new Uint8Array(2048)], { type: 'application/epub+zip' }),
    });
    fixture.detectChanges();

    expect(zipWithEbooksBtn.disabled).toBe(false);
    expect(libraryBtn.disabled).toBe(false);

    zipWithEbooksBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(mockPortabilityService.downloadZipBundle).toHaveBeenCalledWith({ includeEbooks: true });

    libraryBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(mockPortabilityService.downloadStructuredEbooksZip).toHaveBeenCalledTimes(1);
    expect(
      fixture.nativeElement.querySelector('[data-testid="portability-status-banner"]')?.textContent
    ).toContain(i18n.t().settings.portability.exportSuccessEbookLibrary);
  });

  it('renders an accessible passphrase strength meter and blocks corrupted ZIP imports', async () => {
    const toggleBtn = fixture.nativeElement.querySelector(
      '[data-testid="pref-backup-encryption"]'
    ) as HTMLButtonElement;
    toggleBtn.click();
    fixture.detectChanges();

    const passwordInput = fixture.nativeElement.querySelector(
      '[data-testid="export-encryption-password"]'
    ) as HTMLInputElement;
    passwordInput.value = 'BookStack#2026!Secure';
    passwordInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const meter = fixture.nativeElement.querySelector(
      '[data-testid="password-strength-meter"]'
    ) as HTMLElement;
    expect(meter).not.toBeNull();
    expect(meter.getAttribute('role')).toBe('meter');
    expect(meter.getAttribute('aria-valuenow')).toBe('4');

    const corruptedPreview = buildPreview({
      format: 'zip',
      fileName: 'corrupted.zip',
      integrityStatus: 'corrupted',
      integrityMismatchPaths: ['backup.json'],
    });
    mockPortabilityService.analyzeImportZipFile.mockResolvedValueOnce(corruptedPreview);
    const zipFile = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], 'corrupted.zip', {
      type: 'application/zip',
    });
    await importPanel().onFileSelected({
      target: { files: [zipFile], value: '' },
    } as unknown as Event);
    fixture.detectChanges();

    const alertEl = fixture.nativeElement.querySelector(
      '[data-testid="zip-integrity-corrupted"]'
    ) as HTMLElement;
    const confirmBtn = fixture.nativeElement.querySelector(
      '[data-testid="confirm-import-btn"]'
    ) as HTMLButtonElement;

    expect(alertEl).not.toBeNull();
    expect(alertEl.textContent).toContain('backup.json');
    expect(confirmBtn.disabled).toBe(true);

    await importPanel().confirmImport();
    expect(mockPortabilityService.executeImport).not.toHaveBeenCalled();
  });

  it('uses a 2-row backup studio layout with symmetric toggle icons and side-by-side ZIP cards', () => {
    const studioContainer =
      fixture.nativeElement.querySelector('app-backup-export-panel')?.parentElement;
    expect(studioContainer?.classList.contains('flex-col')).toBe(true);
    expect(studioContainer?.classList.contains('lg:grid-cols-2')).toBe(false);

    const includePrefsToggle = fixture.nativeElement.querySelector(
      '[data-testid="include-preferences-toggle"]'
    ) as HTMLElement | null;
    const includePrefsRow = includePrefsToggle?.parentElement;
    const includePrefsIcon = includePrefsRow?.querySelector('svg[aria-hidden="true"]');
    expect(includePrefsIcon).not.toBeNull();

    const zipWithEbooksBtn = fixture.nativeElement.querySelector(
      '[data-testid="export-zip-with-ebooks-btn"]'
    ) as HTMLElement | null;
    const zipGrid = zipWithEbooksBtn?.parentElement?.parentElement;
    expect(zipGrid?.classList.contains('md:grid-cols-2')).toBe(true);
  });

  it('routes folder sync restoreFileLoaded into BackupImportPanelComponent.loadExternalFile', async () => {
    const loadSpy = vi.spyOn(importPanel(), 'loadExternalFile').mockResolvedValue(undefined);
    const restoredFile = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], 'folder-backup.zip', {
      type: 'application/zip',
    });

    await component.onFolderRestoreFile(restoredFile);

    expect(loadSpy).toHaveBeenCalledWith(restoredFile);
  });
});
