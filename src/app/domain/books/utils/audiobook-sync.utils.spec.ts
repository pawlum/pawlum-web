import { describe, expect, it } from 'vitest';
import { Book } from '@domain/books/models/book.model';
import {
  AUDIOBOOK_SYNC_DELTA_THRESHOLD,
  applyAudiobookProgressToBook,
  computeFormatSyncDelta,
  computeListeningFraction,
  projectAudiobookFractionToPage,
  resolveAudiobookSecondsFromFraction,
  resolveBookReferenceFraction,
  shouldOfferFormatSync,
} from './audiobook-sync.utils';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-sync-1',
    title: 'Project Hail Mary',
    author: 'Andy Weir',
    status: 'reading',
    totalPages: 496,
    currentPage: 50,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('audiobook-sync.utils', () => {
  it('computes bounded listening fractions and timestamps safely', () => {
    expect(computeListeningFraction(0, 1000)).toBe(0);
    expect(computeListeningFraction(250, 1000)).toBe(0.25);
    expect(computeListeningFraction(1500, 1000)).toBe(1);
    expect(computeListeningFraction(-10, 1000)).toBe(0);
    expect(computeListeningFraction(10, 0)).toBe(0);

    expect(resolveAudiobookSecondsFromFraction(0.5, 3600)).toBe(1800);
    expect(resolveAudiobookSecondsFromFraction(1.4, 3600)).toBe(3600);
    expect(resolveAudiobookSecondsFromFraction(-0.2, 3600)).toBe(0);
    expect(resolveAudiobookSecondsFromFraction(0.5, 0)).toBe(0);
  });

  it('projects listening fraction onto physical pages without exceeding bounds', () => {
    expect(projectAudiobookFractionToPage(0, 400)).toBe(0);
    expect(projectAudiobookFractionToPage(0.25, 400)).toBe(100);
    expect(projectAudiobookFractionToPage(0.99, 400)).toBe(400);
    expect(projectAudiobookFractionToPage(1.2, 400)).toBe(400);
    expect(projectAudiobookFractionToPage(0.5, 0)).toBe(0);
  });

  it('resolves reference progress preferring eBook over physical page', () => {
    const withEbook = makeBook({
      currentPage: 100,
      totalPages: 400,
      ebook: {
        format: 'epub',
        fileName: 'book.epub',
        sizeBytes: 1024,
        uploadedAt: '2026-01-01T00:00:00.000Z',
        progressFraction: 0.6,
      },
    });
    expect(resolveBookReferenceFraction(withEbook)).toEqual({
      fraction: 0.6,
      source: 'ebook',
      percent: 60,
    });

    const physicalOnly = makeBook({ currentPage: 100, totalPages: 400 });
    expect(resolveBookReferenceFraction(physicalOnly)).toEqual({
      fraction: 0.25,
      source: 'physical',
      percent: 25,
    });

    expect(resolveBookReferenceFraction(makeBook({ currentPage: 0, totalPages: 400 }))).toBeNull();
  });

  it('detects format sync deltas strictly above the 2% threshold', () => {
    expect(computeFormatSyncDelta(0.5, 0.52)).toBeCloseTo(0.02, 4);
    expect(shouldOfferFormatSync(0.5, 0.51, AUDIOBOOK_SYNC_DELTA_THRESHOLD)).toBe(false);
    expect(shouldOfferFormatSync(0.5, 0.55, AUDIOBOOK_SYNC_DELTA_THRESHOLD)).toBe(true);
    expect(shouldOfferFormatSync(0.5, 0)).toBe(false);
  });

  it('syncs eBook progressFraction and projected currentPage without EVER overwriting totalPages', () => {
    const book = makeBook({
      status: 'pending',
      totalPages: 496,
      currentPage: 0,
      ebook: {
        format: 'epub',
        fileName: 'phm.epub',
        sizeBytes: 5000,
        uploadedAt: '2026-01-01T00:00:00.000Z',
        lastCfi: 'epubcfi(/6/4!/4/2)',
        progressFraction: 0.1,
      },
    });

    const result = applyAudiobookProgressToBook(book, 500, 1000, {
      syncWithEbook: true,
      syncedAtIso: '2026-12-25T12:00:00.000Z',
      todayIso: '2026-12-25',
    });

    expect(result.didChange).toBe(true);
    expect(result.transitionedToReading).toBe(true);
    expect(result.transitionedToCompleted).toBe(false);
    expect(result.updatedBook.totalPages).toBe(496);
    expect(result.updatedBook.currentPage).toBe(248);
    expect(result.updatedBook.status).toBe('reading');
    expect(result.updatedBook.startDate).toBe('2026-12-25');
    expect(result.updatedBook.ebook?.progressFraction).toBe(0.5);
    expect(result.updatedBook.ebook?.lastCfi).toBeUndefined();
    expect(result.updatedBook.ebook?.syncedFromPhysicalAt).toBe('2026-12-25T12:00:00.000Z');
  });

  it('does not touch ebook or currentPage when syncWithEbook is false, while still tracking status', () => {
    const book = makeBook({
      status: 'pending',
      totalPages: 400,
      currentPage: 40,
      ebook: {
        format: 'epub',
        fileName: 'book.epub',
        sizeBytes: 2048,
        uploadedAt: '2026-01-01T00:00:00.000Z',
        lastCfi: 'epubcfi(/6/2)',
        progressFraction: 0.1,
      },
    });

    const result = applyAudiobookProgressToBook(book, 600, 1000, {
      syncWithEbook: false,
      syncedAtIso: '2026-12-25T12:00:00.000Z',
      todayIso: '2026-12-25',
    });

    expect(result.didChange).toBe(true);
    expect(result.transitionedToReading).toBe(true);
    expect(result.updatedBook.totalPages).toBe(400);
    expect(result.updatedBook.currentPage).toBe(40);
    expect(result.updatedBook.ebook?.progressFraction).toBe(0.1);
    expect(result.updatedBook.ebook?.lastCfi).toBe('epubcfi(/6/2)');
    expect(result.updatedBook.status).toBe('reading');
  });

  it('marks reading book as completed when reaching end of audiobook without clobbering abandoned/discarded', () => {
    const readingBook = makeBook({ status: 'reading', totalPages: 300, currentPage: 250 });
    const completedResult = applyAudiobookProgressToBook(readingBook, 995, 1000, {
      syncWithEbook: true,
      syncedAtIso: '2026-12-25T15:00:00.000Z',
      todayIso: '2026-12-25',
    });

    expect(completedResult.transitionedToCompleted).toBe(true);
    expect(completedResult.updatedBook.status).toBe('completed');
    expect(completedResult.updatedBook.endDate).toBe('2026-12-25');
    expect(completedResult.updatedBook.currentPage).toBe(300);
    expect(completedResult.updatedBook.totalPages).toBe(300);

    const abandonedBook = makeBook({ status: 'abandoned', totalPages: 300, currentPage: 50 });
    const abandonedResult = applyAudiobookProgressToBook(abandonedBook, 1000, 1000, {
      syncWithEbook: false,
      markCompleted: true,
    });
    expect(abandonedResult.transitionedToCompleted).toBe(false);
    expect(abandonedResult.updatedBook.status).toBe('abandoned');
    expect(abandonedResult.updatedBook.totalPages).toBe(300);
  });

  it('skips status transition when allowStatusTransition is false and transitions at 0s when hasStartedPlayback is true', () => {
    const pendingBook = makeBook({ status: 'pending', totalPages: 200, currentPage: 0 });
    const result = applyAudiobookProgressToBook(pendingBook, 20, 200, {
      syncWithEbook: false,
      allowStatusTransition: false,
    });
    expect(result.didChange).toBe(false);
    expect(result.updatedBook.status).toBe('pending');

    const startedAtZero = applyAudiobookProgressToBook(pendingBook, 0, 200, {
      syncWithEbook: false,
      allowStatusTransition: true,
      hasStartedPlayback: true,
      todayIso: '2026-12-25',
    });
    expect(startedAtZero.transitionedToReading).toBe(true);
    expect(startedAtZero.updatedBook.status).toBe('reading');
    expect(startedAtZero.updatedBook.startDate).toBe('2026-12-25');
  });
});
