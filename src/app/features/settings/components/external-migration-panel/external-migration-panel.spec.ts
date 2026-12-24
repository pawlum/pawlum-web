import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { ExternalCsvPresetId } from '../../models/data-portability.model';
import { DataPortabilityService } from '../../services/data-portability.service';
import { ExternalMigrationPanelComponent } from './external-migration-panel';

describe('ExternalMigrationPanelComponent', () => {
  let component: ExternalMigrationPanelComponent;
  let fixture: ComponentFixture<ExternalMigrationPanelComponent>;

  const downloadGoodreadsCsvCatalogSpy = vi.fn();

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [ExternalMigrationPanelComponent],
      providers: [
        {
          provide: DataPortabilityService,
          useValue: {
            downloadGoodreadsCsvCatalog: downloadGoodreadsCsvCatalogSpy,
          },
        },
        {
          provide: I18nService,
          useValue: {
            locale: signal('en'),
            t: signal({
              settings: {
                portability: {
                  externalMigrationTitle: 'External platforms & migration',
                  externalMigrationSubtitle:
                    'Migrate your library from other platforms or export your catalog as universal CSV.',
                  externalImportGoodreadsDescription:
                    'Import ratings, bookshelves, read dates, and ISBNs from Goodreads.',
                  externalImportGoodreadsAction: 'Import Goodreads CSV',
                  externalImportStorygraphDescription:
                    'Import read status, half-star ratings, tags, moods, and ISBNs.',
                  externalImportStorygraphAction: 'Import StoryGraph CSV',
                  externalImportCalibreDescription:
                    'Import series indices, publishers, tags, ratings, and ISBNs.',
                  externalImportCalibreAction: 'Import Calibre CSV',
                  exportGoodreadsCsvTitle: 'Export Goodreads-compatible CSV',
                  exportGoodreadsCsvDescription:
                    'Standard Goodreads CSV for importing into StoryGraph or Goodreads.',
                  exportGoodreadsCsvAction: 'Export Goodreads CSV',
                  exportSuccessGoodreadsCsv: 'Goodreads-compatible CSV exported successfully.',
                  exportErrorGeneric: 'Export failed.',
                },
                ereaderImport: {
                  cardTitle: 'Local eReader (KOReader / Kobo)',
                  cardDescription: 'Import progress and highlights locally.',
                  cardAction: 'Import from eReader',
                  cardBadge: '100% local',
                },
              },
            }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ExternalMigrationPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should render Goodreads import and export buttons inside the Goodreads card without a separate bottom export strip', () => {
    const el: HTMLElement = fixture.nativeElement;
    const goodreadsCard = el.querySelector(
      '[data-testid="external-source-goodreads"]'
    ) as HTMLElement | null;
    expect(goodreadsCard).toBeTruthy();

    const importBtn = goodreadsCard?.querySelector(
      '[data-testid="import-source-goodreads-btn"]'
    ) as HTMLButtonElement | null;
    const exportBtn = goodreadsCard?.querySelector(
      '[data-testid="export-goodreads-csv-btn"]'
    ) as HTMLButtonElement | null;

    expect(importBtn).toBeTruthy();
    expect(exportBtn).toBeTruthy();
    expect(el.querySelectorAll('[data-testid="export-goodreads-csv-btn"]').length).toBe(1);
    expect(importBtn?.classList.contains('w-full')).toBe(true);
    expect(exportBtn?.classList.contains('w-full')).toBe(true);
    expect(importBtn?.classList.contains('min-h-[44px]')).toBe(true);
    expect(exportBtn?.classList.contains('min-h-[44px]')).toBe(true);
    expect(exportBtn?.classList.contains('whitespace-nowrap')).toBe(false);

    expect(el.querySelector('[data-testid="import-source-storygraph-btn"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="import-source-calibre-btn"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="import-source-ereader-btn"]')).toBeTruthy();
  });

  it('should emit requestEreaderImport and clearFeedback when clicking the eReader button', () => {
    const ereaderSpy = vi.fn();
    const clearSpy = vi.fn();
    component.requestEreaderImport.subscribe(ereaderSpy);
    component.clearFeedback.subscribe(clearSpy);

    const el: HTMLElement = fixture.nativeElement;
    (el.querySelector('[data-testid="import-source-ereader-btn"]') as HTMLButtonElement).click();

    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(ereaderSpy).toHaveBeenCalledTimes(1);
  });

  it('should emit requestCsvImport with the selected source preset', () => {
    const presets: ExternalCsvPresetId[] = [];
    const clearSpy = vi.fn();
    component.requestCsvImport.subscribe((preset) => presets.push(preset));
    component.clearFeedback.subscribe(clearSpy);

    const el: HTMLElement = fixture.nativeElement;
    (el.querySelector('[data-testid="import-source-goodreads-btn"]') as HTMLButtonElement).click();
    (el.querySelector('[data-testid="import-source-storygraph-btn"]') as HTMLButtonElement).click();
    (el.querySelector('[data-testid="import-source-calibre-btn"]') as HTMLButtonElement).click();

    expect(clearSpy).toHaveBeenCalledTimes(3);
    expect(presets).toEqual(['goodreads', 'storygraph', 'calibre']);
  });

  it('should call downloadGoodreadsCsvCatalog and emit statusChange on success', () => {
    const statuses: string[] = [];
    component.statusChange.subscribe((msg) => statuses.push(msg));

    const el: HTMLElement = fixture.nativeElement;
    (el.querySelector('[data-testid="export-goodreads-csv-btn"]') as HTMLButtonElement).click();

    expect(downloadGoodreadsCsvCatalogSpy).toHaveBeenCalledTimes(1);
    expect(statuses).toEqual(['Goodreads-compatible CSV exported successfully.']);
    expect(component.isExportingGoodreadsCsv()).toBe(false);
  });

  it('should emit errorChange when downloadGoodreadsCsvCatalog throws', () => {
    downloadGoodreadsCsvCatalogSpy.mockImplementationOnce(() => {
      throw new Error('CSV error');
    });

    const errors: string[] = [];
    component.errorChange.subscribe((msg) => errors.push(msg));

    const el: HTMLElement = fixture.nativeElement;
    (el.querySelector('[data-testid="export-goodreads-csv-btn"]') as HTMLButtonElement).click();

    expect(errors).toEqual(['Export failed.']);
    expect(component.isExportingGoodreadsCsv()).toBe(false);
  });

  it('applies tonal external-action-btn styling and reduced-motion guards to all action buttons', () => {
    const el: HTMLElement = fixture.nativeElement;
    const buttonIds = [
      'import-source-goodreads-btn',
      'import-source-storygraph-btn',
      'import-source-calibre-btn',
      'export-goodreads-csv-btn',
    ];

    for (const id of buttonIds) {
      const btn = el.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement | null;
      expect(btn).not.toBeNull();
      expect(btn?.classList.contains('external-action-btn')).toBe(true);
      expect(btn?.classList.contains('motion-reduce:transform-none')).toBe(true);
    }
  });
});
