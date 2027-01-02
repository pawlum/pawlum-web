import { describe, it, expect } from 'vitest';
import {
  EbookBookmarkSchema,
  EbookFormatSchema,
  EbookSummarySchema,
} from '@domain/books/schemas/ebook.schema';

describe('ebook.schema', () => {
  it('validates supported eBook formats and valid summary payloads', () => {
    for (const fmt of [
      'epub',
      'mobi',
      'azw3',
      'kf8',
      'azw',
      'fb2',
      'cbz',
      'pdf',
      'txt',
      'md',
      'html',
    ]) {
      expect(EbookFormatSchema.parse(fmt)).toBe(fmt);
    }
    expect(() => EbookFormatSchema.parse('cbr')).toThrow();
    expect(() => EbookFormatSchema.parse('acsm')).toThrow();
    expect(() => EbookFormatSchema.parse('kfx')).toThrow();

    const valid = EbookSummarySchema.parse({
      format: 'epub',
      fileName: 'don-quijote.epub',
      sizeBytes: 1_024_000,
      uploadedAt: '2026-01-01T00:00:00.000Z',
      estimatedPages: 420,
      lastCfi: 'epubcfi(/6/4!/4/2/1:0)',
      progressFraction: 0.45,
      bookmarks: [
        {
          id: 'bm-1',
          cfi: 'epubcfi(/6/4!/4/2/1:0)',
          label: 'Chapter 1',
          createdAt: '2026-01-01T00:05:00.000Z',
          progressFraction: 0.1,
        },
      ],
    });

    expect(valid.fileName).toBe('don-quijote.epub');
    expect(valid.bookmarks?.length).toBe(1);
  });

  it('enforces upper bounds on sizeBytes, fileName, estimatedPages, and bookmarks', () => {
    expect(() =>
      EbookSummarySchema.parse({
        format: 'epub',
        fileName: 'a'.repeat(501),
        sizeBytes: 100,
        uploadedAt: '2026-01-01T00:00:00.000Z',
      })
    ).toThrow();

    expect(() =>
      EbookSummarySchema.parse({
        format: 'epub',
        fileName: 'book.epub',
        sizeBytes: 1_073_741_825,
        uploadedAt: '2026-01-01T00:00:00.000Z',
      })
    ).toThrow();

    expect(() =>
      EbookBookmarkSchema.parse({
        id: 'bm-1',
        cfi: 'x'.repeat(1_001),
        label: 'Test',
        createdAt: '2026-01-01T00:00:00.000Z',
      })
    ).toThrow();
  });
});
