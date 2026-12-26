import { describe, expect, it } from 'vitest';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { computeAnnualHybridProgress } from '@domain/books/utils/hybrid-reading.utils';
import {
  AUDIOBOOK_SYNC_DELTA_THRESHOLD,
  applyAudiobookProgressToBook,
  computeAudiobookSessionDelta,
  computeFormatSyncDelta,
  computeListeningFraction,
  computeReadingLogPercentDelta,
  formatPercentDeltaLabel,
  isAudiobookReadingLog,
  projectAudiobookFractionToPage,
  resolveAudiobookSecondsFromFraction,
  resolveBookHybridSyncSuggestion,
  resolveBookReferenceFraction,
  roundFraction4,
  roundPercent2,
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

  it('rounds fractions to 4 decimals and computes listening session deltas safely', () => {
    expect(roundFraction4(0.123456)).toBe(0.1235);
    expect(computeListeningFraction(333, 1000)).toBe(0.333);
    expect(computeListeningFraction(100, 300)).toBe(0.3333);
    expect(roundPercent2(4.256)).toBe(4.26);

    expect(computeAudiobookSessionDelta(100, 225, 1000)).toEqual({
      startFraction: 0.1,
      endFraction: 0.225,
      deltaFraction: 0.125,
      progressPercentDelta: 12.5,
    });
    expect(computeAudiobookSessionDelta(500, 200, 1000).progressPercentDelta).toBe(0);
    expect(computeAudiobookSessionDelta(0, 100, 0).progressPercentDelta).toBe(0);
  });

  it('detects bidirectional hybrid sync suggestion from audiobook back to physical/eBook', () => {
    const book = makeBook({
      totalPages: 400,
      currentPage: 0,
      audiobook: {
        format: 'mp3',
        totalDurationSeconds: 1000,
        totalSizeBytes: 5000,
        trackCount: 1,
        uploadedAt: '2026-12-25T10:00:00.000Z',
        positionSeconds: 300,
        progressFraction: 0.3,
      },
    });
    expect(resolveBookHybridSyncSuggestion(book)).toEqual({
      audiobookFraction: 0.3,
      audiobookPercent: 30,
      projectedPage: 120,
      bookFraction: 0,
      delta: 0.3,
    });

    const syncedBook = makeBook({
      totalPages: 400,
      currentPage: 120,
      audiobook: book.audiobook,
    });
    expect(resolveBookHybridSyncSuggestion(syncedBook)).toBeNull();
  });

  it('identifies audiobook logs, computes decimal % tramos, and does not inflate annual pagesRead', () => {
    const audioLog: ReadingLog = {
      id: 'audio-book-1-2026-12-25',
      bookId: 'book-1',
      date: '2026-12-25',
      pagesRead: 0,
      timeSpentMinutes: 45,
      source: 'audiobook',
      progressPercentDelta: 8.75,
      createdAt: '2026-12-25T12:00:00.000Z',
    };
    const pageLog: ReadingLog = {
      id: 'log-1',
      bookId: 'book-1',
      date: '2026-12-25',
      pagesRead: 25,
      createdAt: '2026-12-25T12:00:00.000Z',
    };

    expect(isAudiobookReadingLog(audioLog)).toBe(true);
    expect(isAudiobookReadingLog({ id: 'audio-legacy-1', pagesRead: 0 })).toBe(true);
    expect(isAudiobookReadingLog(pageLog)).toBe(false);

    expect(computeReadingLogPercentDelta(audioLog, 400)).toBe(8.75);
    expect(computeReadingLogPercentDelta(pageLog, 400)).toBe(6.25);
    expect(computeReadingLogPercentDelta(pageLog, 0)).toBeNull();
    expect(formatPercentDeltaLabel(8.75, 'en-US')).toBe('+8.75%');
    expect(formatPercentDeltaLabel(8.75, 'es-ES')).toBe('+8,75%');

    const annual = computeAnnualHybridProgress(
      [makeBook({ id: 'book-1', currentPage: 0, totalPages: 400 })],
      [audioLog],
      new Date('2026-12-25T12:00:00.000Z')
    );
    expect(annual.pagesRead).toBe(0);
  });
});
