import { describe, expect, it } from 'vitest';
import { computeStorageBreakdownSummary } from './storage-breakdown.utils';

describe('computeStorageBreakdownSummary', () => {
  it('includes audiobookFilesBytes and audiobookFilesCount in totalBookstackBytes and summary', () => {
    const summary = computeStorageBreakdownSummary({
      books: [],
      readingLogs: [],
      annotations: [],
      seriesMetadata: [],
      readingGoals: { year: 2026, targetBooks: 12, targetPages: 3000 },
      preferences: {},
      ebookFilesBytes: 1000,
      ebookFilesCount: 1,
      audiobookFilesBytes: 50_000,
      audiobookFilesCount: 2,
      usingIndexedDb: true,
      quotaEstimate: { usageBytes: 100_000, quotaBytes: 10_000_000 },
      persistenceStatus: 'best-effort',
      indexedDbInfo: { dbName: 'bookstackDB', version: 10, objectStoresCount: 11 },
    });

    expect(summary.audiobookFilesBytes).toBe(50_000);
    expect(summary.audiobookFilesCount).toBe(2);
    expect(summary.totalBookstackBytes).toBe(
      summary.booksMetadataBytes +
        summary.coversBase64Bytes +
        1000 +
        50_000 +
        summary.readingLogsBytes +
        (summary.annotationsBytes ?? 0) +
        summary.preferencesBytes
    );
    expect(summary.indexedDbInfo.version).toBe(10);
    expect(summary.indexedDbInfo.objectStoresCount).toBe(11);
  });

  it('defaults audiobook metrics to zero when omitted', () => {
    const summary = computeStorageBreakdownSummary({
      books: [],
      readingLogs: [],
      seriesMetadata: [],
      readingGoals: { year: 2026, targetBooks: 12, targetPages: 3000 },
      preferences: {},
      ebookFilesBytes: 0,
      ebookFilesCount: 0,
      usingIndexedDb: true,
      quotaEstimate: { usageBytes: null, quotaBytes: null },
      persistenceStatus: 'unsupported',
      indexedDbInfo: { dbName: 'bookstackDB', version: 10, objectStoresCount: 11 },
    });

    expect(summary.audiobookFilesBytes).toBe(0);
    expect(summary.audiobookFilesCount).toBe(0);
  });
});
