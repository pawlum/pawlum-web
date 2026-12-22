import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { NetworkStatusService } from '@core/services/network-status.service';
import { UiStateService } from '@core/services/ui-state.service';
import type { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import type { ExploreSagaImportResult, ExploreSagaItem } from '../../models/explore-saga.model';
import { ExploreSagaService } from '../../services/explore-saga.service';
import { ExploreSagaPreviewModal } from './explore-saga-preview-modal';

function makeBook(overrides: Partial<Book>): Book {
  return {
    id: overrides.id ?? 'book-1',
    title: overrides.title ?? 'Book Title',
    author: overrides.author ?? 'Brandon Sanderson',
    totalPages: overrides.totalPages ?? 500,
    currentPage: overrides.currentPage ?? 0,
    status: overrides.status ?? 'pending',
    createdAt: overrides.createdAt ?? '2026-01-01T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const SAMPLE_SAGA: ExploreSagaItem = {
  id: 'saga:mistborn',
  title: 'Mistborn',
  normalizedKey: 'mistborn',
  authors: ['Brandon Sanderson'],
  description: 'Allomancy epic trilogy.',
  expectedVolumes: 3,
  publicationStatus: 'completed',
  genres: ['fantasy'],
  coverUrls: [],
  source: 'wikidata',
  fetchedAt: Date.now(),
  volumes: [
    {
      id: 'vol-1',
      title: 'The Final Empire',
      author: 'Brandon Sanderson',
      volumeNumber: 1,
      publicationYear: 2006,
      isbn: '9780765311788',
    },
    {
      id: 'vol-2',
      title: 'The Well of Ascension',
      author: 'Brandon Sanderson',
      volumeNumber: 2,
      publicationYear: 2007,
      isbn: '9780765316882',
    },
    {
      id: 'vol-3',
      title: 'The Hero of Ages',
      author: 'Brandon Sanderson',
      volumeNumber: 3,
      publicationYear: 2008,
      isbn: '9780765316899',
    },
  ],
};

describe('ExploreSagaPreviewModal', () => {
  let fixture: ComponentFixture<ExploreSagaPreviewModal>;
  let component: ExploreSagaPreviewModal;
  const booksSignal = signal<Book[]>([]);
  const offlineSignal = signal(false);

  const mockExploreSagaService = {
    hydrateSagaVolumes: vi.fn(async (saga: ExploreSagaItem) => saga),
    importSagaToLibrary: vi.fn(async (): Promise<ExploreSagaImportResult> => ({
      seriesId: 'series-1',
      seriesName: 'Mistborn',
      addedCount: 2,
      linkedCount: 1,
      skippedCount: 0,
    })),
  };

  const mockUiState = {
    acquireScrollLock: vi.fn(),
    releaseScrollLock: vi.fn(),
    showToast: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    booksSignal.set([
      makeBook({
        id: 'existing-1',
        title: 'The Final Empire',
        isbn: '9780765311788',
        series: { id: 'series-1', name: 'Mistborn', volumeNumber: 1 },
      }),
      makeBook({
        id: 'existing-2',
        title: 'The Well of Ascension',
        isbn: '9780765316882',
      }),
    ]);
    offlineSignal.set(false);

    await TestBed.configureTestingModule({
      imports: [ExploreSagaPreviewModal],
      providers: [
        provideRouter([]),
        {
          provide: BooksService,
          useValue: { books: booksSignal.asReadonly() },
        },
        {
          provide: ExploreSagaService,
          useValue: mockExploreSagaService,
        },
        {
          provide: AppPreferencesService,
          useValue: { offlineMode: offlineSignal.asReadonly() },
        },
        {
          provide: NetworkStatusService,
          useValue: { isOffline: signal(false).asReadonly() },
        },
        {
          provide: UiStateService,
          useValue: mockUiState,
        },
      ],
    }).compileComponents();

    TestBed.inject(I18nService).setLocale('es');
    fixture = TestBed.createComponent(ExploreSagaPreviewModal);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('saga', SAMPLE_SAGA);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('acquires scroll lock on init and releases it on destroy', () => {
    expect(mockUiState.acquireScrollLock).toHaveBeenCalledTimes(1);
    fixture.destroy();
    expect(mockUiState.releaseScrollLock).toHaveBeenCalledTimes(1);
  });

  it('labels volumes with already-in-saga, will-link, and new badges', () => {
    const el: HTMLElement = fixture.nativeElement;
    const checkboxes = el.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(checkboxes.length).toBe(3);

    // Every checkbox has id & name (Form A11y guardrail)
    checkboxes.forEach((cb) => {
      expect(cb.id).toBeTruthy();
      expect(cb.name).toBeTruthy();
    });

    // Volume 1 is already linked to Mistborn -> disabled & checked
    expect(checkboxes[0].disabled).toBe(true);
    expect(checkboxes[0].checked).toBe(true);

    // Volume 2 is owned but unlinked -> enabled & checked
    expect(checkboxes[1].disabled).toBe(false);
    expect(checkboxes[1].checked).toBe(true);

    // Volume 3 is new -> enabled & checked
    expect(checkboxes[2].disabled).toBe(false);
    expect(checkboxes[2].checked).toBe(true);

    const text = el.textContent ?? '';
    expect(text).toContain('Ya en saga');
    expect(text).toContain('En biblioteca · se vinculará');
    expect(text).toContain('Nuevo');
  });

  it('toggles Select All / Deselect All and updates primary CTA disabled state', () => {
    const el: HTMLElement = fixture.nativeElement;
    const selectAllBtn = el.querySelector<HTMLButtonElement>(
      '[data-testid="explore-saga-select-all"]'
    )!;
    const importBtn = el.querySelector<HTMLButtonElement>(
      '[data-testid="explore-saga-import-btn"]'
    )!;

    expect(importBtn.disabled).toBe(false);
    selectAllBtn.click();
    fixture.detectChanges();
    expect(importBtn.disabled).toBe(true);

    selectAllBtn.click();
    fixture.detectChanges();
    expect(importBtn.disabled).toBe(false);
  });

  it('imports selected volumes with chosen initial status and shows toast linking to /series', async () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const closedSpy = vi.fn();
    const importedSpy = vi.fn();
    component.closed.subscribe(closedSpy);
    component.imported.subscribe(importedSpy);

    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('[data-testid="explore-saga-status-completed"]')?.click();
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('[data-testid="explore-saga-import-btn"]')?.click();
    await fixture.whenStable();

    expect(mockExploreSagaService.importSagaToLibrary).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'saga:mistborn' }),
      ['vol-2', 'vol-3'],
      { initialStatus: 'completed' }
    );
    expect(importedSpy).toHaveBeenCalledTimes(1);
    expect(closedSpy).toHaveBeenCalledTimes(1);
    expect(mockUiState.showToast).toHaveBeenCalledTimes(1);

    const toastOpts = mockUiState.showToast.mock.calls[0][1] as {
      actionLabel?: string;
      onAction?: () => void;
    };
    expect(toastOpts.actionLabel).toBe('Ver sagas');
    toastOpts.onAction?.();
    expect(navigateSpy).toHaveBeenCalledWith(['/series']);
  });
});
