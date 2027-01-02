import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { DataPortabilityService } from '../../services/data-portability.service';
import { BackupExportPanelComponent } from './backup-export-panel';

describe('BackupExportPanelComponent', () => {
  let fixture: ComponentFixture<BackupExportPanelComponent>;
  let component: BackupExportPanelComponent;
  let dataPortabilitySpy: {
    downloadZipBundle: ReturnType<typeof vi.fn>;
    downloadEncryptedZipBackup: ReturnType<typeof vi.fn>;
    downloadJsonBackup: ReturnType<typeof vi.fn>;
    downloadEncryptedJsonBackup: ReturnType<typeof vi.fn>;
    downloadLightweightJsonBackup: ReturnType<typeof vi.fn>;
    downloadCsvCatalog: ReturnType<typeof vi.fn>;
    downloadStructuredEbooksZip: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    dataPortabilitySpy = {
      downloadZipBundle: vi.fn().mockResolvedValue(undefined),
      downloadEncryptedZipBackup: vi.fn().mockResolvedValue(undefined),
      downloadJsonBackup: vi.fn().mockResolvedValue(undefined),
      downloadEncryptedJsonBackup: vi.fn().mockResolvedValue(undefined),
      downloadLightweightJsonBackup: vi.fn().mockResolvedValue(undefined),
      downloadCsvCatalog: vi.fn(),
      downloadStructuredEbooksZip: vi.fn().mockResolvedValue(undefined),
    };

    await TestBed.configureTestingModule({
      imports: [BackupExportPanelComponent],
      providers: [
        { provide: DataPortabilityService, useValue: dataPortabilitySpy },
        {
          provide: EbookStorageService,
          useValue: {
            fileCount: signal(0),
            totalBytes: signal(0),
          },
        },
        {
          provide: AudiobookStorageService,
          useValue: {
            fileCount: signal(2),
            totalBytes: signal(4096),
          },
        },
        {
          provide: AppPreferencesService,
          useValue: {
            includePreferencesInBackup: signal(true),
            updatePreferences: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BackupExportPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('toggles encryption and updates passphrase strength meter feedback', () => {
    expect(component.encryptionEnabled()).toBe(false);

    component.toggleEncryptionEnabled();
    fixture.detectChanges();

    expect(component.encryptionEnabled()).toBe(true);

    component.exportPassword.set('Str0ng!Passphrase#2026');
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="password-strength-meter"]')
    ).not.toBeNull();

    expect(component.passwordStrength()).toBe('strong');
    expect(component.isExportPasswordValid()).toBe(false);

    component.exportConfirmPassword.set('Str0ng!Passphrase#2026');
    fixture.detectChanges();

    expect(component.passwordsMismatch()).toBe(false);
    expect(component.isExportPasswordValid()).toBe(true);

    component.toggleEncryptionEnabled();
    expect(component.exportPassword()).toBe('');
    expect(component.exportConfirmPassword()).toBe('');
  });

  it('emits errorFeedback on password mismatch and statusFeedback on encrypted export', async () => {
    const errorSpy = vi.fn();
    const statusSpy = vi.fn();
    component.errorFeedback.subscribe(errorSpy);
    component.statusFeedback.subscribe(statusSpy);

    component.toggleEncryptionEnabled();
    component.exportPassword.set('ValidPassphrase123!');
    component.exportConfirmPassword.set('DifferentPassphrase123!');

    await component.onExportJson();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(dataPortabilitySpy.downloadEncryptedJsonBackup).not.toHaveBeenCalled();

    component.exportConfirmPassword.set('ValidPassphrase123!');
    await component.onExportJson();

    expect(dataPortabilitySpy.downloadEncryptedJsonBackup).toHaveBeenCalledWith(
      'ValidPassphrase123!',
      { includeCovers: true }
    );
    expect(statusSpy).toHaveBeenCalledTimes(1);
    expect(component.exportPassword()).toBe('');
  });

  it('keeps secondary export formats collapsed by default and toggles disclosure', () => {
    expect(component.showMoreExportOptions()).toBe(false);
    expect(
      fixture.nativeElement.querySelector('[data-testid="more-export-options-panel"]')
    ).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="export-zip-with-ebooks-btn"]')
    ).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="export-zip-btn"]')).not.toBeNull();

    const toggleBtn = fixture.nativeElement.querySelector(
      '[data-testid="toggle-more-export-options-btn"]'
    ) as HTMLButtonElement;
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');

    toggleBtn.click();
    fixture.detectChanges();

    expect(component.showMoreExportOptions()).toBe(true);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
    expect(
      fixture.nativeElement.querySelector('[data-testid="more-export-options-panel"]')
    ).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="export-json-btn"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="export-csv-btn"]')).not.toBeNull();
  });

  it('exports ZIP without eBooks via primary button and skips eBook ZIP when empty', async () => {
    const zipWithoutBtn = fixture.nativeElement.querySelector(
      '[data-testid="export-zip-btn"]'
    ) as HTMLButtonElement;
    zipWithoutBtn.click();
    await fixture.whenStable();

    expect(dataPortabilitySpy.downloadZipBundle).toHaveBeenCalledWith();

    await component.onExportZipWithEbooks();
    expect(dataPortabilitySpy.downloadZipBundle).toHaveBeenCalledTimes(1);
  });

  it('defaults includeAudiobooksInZip to false and includes audiobooks only when toggled on', async () => {
    const toggleBtn = fixture.nativeElement.querySelector(
      '[data-testid="include-audiobooks-in-zip-toggle"]'
    ) as HTMLButtonElement;
    expect(toggleBtn.getAttribute('aria-checked')).toBe('false');
    expect(component.includeAudiobooksInZip()).toBe(false);

    toggleBtn.click();
    fixture.detectChanges();
    expect(toggleBtn.getAttribute('aria-checked')).toBe('true');

    await component.onExportZipWithoutEbooks();
    expect(dataPortabilitySpy.downloadZipBundle).toHaveBeenCalledWith({
      includeAudiobooks: true,
    });
  });
});
