import { describe, expect, it } from 'vitest';
import { computePhysicalProgressFraction, syncEbookProgressFromPhysical } from './ebook-sync.utils';

describe('ebook physical progress synchronization', () => {
  it('bounds invalid and out-of-range page counts', () => {
    expect(computePhysicalProgressFraction(50, 200)).toBe(0.25);
    expect(computePhysicalProgressFraction(300, 200)).toBe(1);
    expect(computePhysicalProgressFraction(-1, 200)).toBe(0);
    expect(computePhysicalProgressFraction(10, 0)).toBe(0);
    expect(computePhysicalProgressFraction(Number.NaN, 200)).toBe(0);
  });

  it('preserves metadata and clears the stale reader location', () => {
    const ebook = {
      format: 'epub' as const,
      fileName: 'book.epub',
      sizeBytes: 100,
      uploadedAt: '2025-01-01',
      estimatedPages: 300,
      lastCfi: 'old',
    };
    const result = syncEbookProgressFromPhysical(ebook, 50, 200, '2025-02-01');
    expect(result).toEqual({
      format: 'epub',
      fileName: 'book.epub',
      sizeBytes: 100,
      uploadedAt: '2025-01-01',
      estimatedPages: 300,
      progressFraction: 0.25,
      syncedFromPhysicalAt: '2025-02-01',
    });
    expect(ebook.lastCfi).toBe('old');
  });
});
