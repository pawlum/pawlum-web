import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { UiStateService } from '@core/services/ui-state.service';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { CoverBlobService } from '@core/services/cover-blob.service';
import { LegacyNotesMigrationModalComponent } from './legacy-notes-migration-modal';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: overrides.id ?? 'b-1',
    title: overrides.title ?? 'Dune',
    author: overrides.author ?? 'Frank Herbert',
    status: overrides.status ?? 'completed',
    currentPage: overrides.currentPage ?? 412,
    totalPages: overrides.totalPages ?? 412,
    notes: overrides.notes ?? 'Desert planet epic blurb.',
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('LegacyNotesMigrationModalComponent', () => {
  let fixture: ComponentFixture<LegacyNotesMigrationModalComponent>;
  let booksServiceMock: { updateMany: ReturnType<typeof vi.fn> };
  let uiStateMock: {
    acquireScrollLock: ReturnType<typeof vi.fn>;
    releaseScrollLock: ReturnType<typeof vi.fn>;
    showToast: ReturnType<typeof vi.fn>;
  };

  const candidates = [
    makeBook({ id: 'b-1', title: 'Dune', notes: 'Desert planet epic blurb.' }),
    makeBook({ id: 'b-2', title: 'Foundation', author: 'Isaac Asimov', notes: 'Psychohistory.' }),
  ];

  beforeEach(async () => {
    booksServiceMock = {
      updateMany: vi.fn().mockResolvedValue(true),
    };
    uiStateMock = {
      acquireScrollLock: vi.fn(),
      releaseScrollLock: vi.fn(),
      showToast: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [LegacyNotesMigrationModalComponent],
      providers: [
        { provide: BooksService, useValue: booksServiceMock },
        { provide: UiStateService, useValue: uiStateMock },
        {
          provide: CoverBlobService,
          useValue: {
            getResolvedCover: () => null,
            retain: () => undefined,
            release: () => undefined,
          },
        },
        I18nService,
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LegacyNotesMigrationModalComponent);
    fixture.componentRef.setInput('candidates', candidates);
    fixture.detectChanges();
  });

  it('acquires scroll lock on init, releases on destroy, and closes on Escape', () => {
    vi.useFakeTimers();
    try {
      expect(uiStateMock.acquireScrollLock).toHaveBeenCalledTimes(1);

      const closedSpy = vi.fn();
      fixture.componentInstance.closed.subscribe(closedSpy);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(1);

      fixture.destroy();
      expect(uiStateMock.releaseScrollLock).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders candidate books with explicit id and name on every input', () => {
    const el = fixture.nativeElement as HTMLElement;
    const inputs = Array.from(el.querySelectorAll('input'));
    expect(inputs.length).toBeGreaterThanOrEqual(4);
    for (const inputEl of inputs) {
      expect(inputEl.id || inputEl.name).toBeTruthy();
    }
  });

  it('copies selected notes into synopsis while preserving notes and untouched books', async () => {
    const el = fixture.nativeElement as HTMLElement;
    const clearBtn = el.querySelector(
      '[data-testid="legacy-notes-clear-all"]'
    ) as HTMLButtonElement;
    clearBtn.click();
    fixture.detectChanges();

    const applyBtn = el.querySelector(
      '[data-testid="legacy-notes-apply-btn"]'
    ) as HTMLButtonElement;
    expect(applyBtn.disabled).toBe(true);

    const checkbox1 = el.querySelector(
      '[data-testid="legacy-notes-checkbox-b-1"]'
    ) as HTMLInputElement;
    checkbox1.click();
    fixture.detectChanges();
    expect(applyBtn.disabled).toBe(false);

    const migratedSpy = vi.fn();
    const closedSpy = vi.fn();
    fixture.componentInstance.migrated.subscribe(migratedSpy);
    fixture.componentInstance.closed.subscribe(closedSpy);

    vi.useFakeTimers();
    try {
      applyBtn.click();
      await Promise.resolve();
      await Promise.resolve();

      expect(booksServiceMock.updateMany).toHaveBeenCalledTimes(1);
      const updatedBooks = booksServiceMock.updateMany.mock.calls[0][0] as Book[];
      expect(updatedBooks).toHaveLength(1);
      expect(updatedBooks[0]).toMatchObject({
        id: 'b-1',
        synopsis: 'Desert planet epic blurb.',
        notes: 'Desert planet epic blurb.',
      });
      expect(uiStateMock.showToast).toHaveBeenCalledTimes(1);
      expect(migratedSpy).toHaveBeenCalledWith(1);
      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('moves notes into synopsis and clears notes in move mode', async () => {
    const el = fixture.nativeElement as HTMLElement;
    const moveRadio = el.querySelector(
      '[data-testid="legacy-notes-mode-move"]'
    ) as HTMLInputElement;
    moveRadio.click();
    fixture.detectChanges();

    const applyBtn = el.querySelector(
      '[data-testid="legacy-notes-apply-btn"]'
    ) as HTMLButtonElement;
    applyBtn.click();
    await fixture.whenStable();

    expect(booksServiceMock.updateMany).toHaveBeenCalledTimes(1);
    const updatedBooks = booksServiceMock.updateMany.mock.calls[0][0] as Book[];
    expect(updatedBooks).toHaveLength(2);
    expect(updatedBooks[0]).toMatchObject({
      id: 'b-1',
      synopsis: 'Desert planet epic blurb.',
      notes: undefined,
    });
    expect(updatedBooks[1]).toMatchObject({
      id: 'b-2',
      synopsis: 'Psychohistory.',
      notes: undefined,
    });
  });
});
