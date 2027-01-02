import { describe, expect, it } from 'vitest';
import { Book } from '@domain/books/models/book.model';
import { BookMetadataCandidate } from '../../books/models/book-metadata.model';
import {
  buildEnrichmentPatch,
  filterBooksMissingFields,
  mergeCandidateIntoBook,
  optimizeCoverIfNeeded,
} from './cover-enrichment-merge.utils';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'b-1',
    title: 'Dune',
    author: 'Frank Herbert',
    status: 'reading',
    totalPages: 412,
    currentPage: 100,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeCandidate(overrides: Partial<BookMetadataCandidate> = {}): BookMetadataCandidate {
  return {
    id: 'cand-1',
    title: 'Dune',
    author: 'Frank Herbert',
    source: 'openlibrary',
    ...overrides,
  };
}

describe('cover-enrichment-merge.utils', () => {
  it('backfills synopsis and genre non-destructively without touching notes', () => {
    const book = makeBook({
      synopsis: '   ',
      genre: [],
      notes: 'Personal reading notes must remain untouched.',
    });

    const candidate = makeCandidate({
      synopsis: '<p>A desert planet epic.</p>',
      genre: ['Science Fiction', 'science fiction', '  Space Opera  ', '<b>Classic</b>'],
    });

    const { patch, metadataChanged, updatedFields } = buildEnrichmentPatch(book, candidate);

    expect(metadataChanged).toBe(true);
    expect(updatedFields).toEqual(['synopsis', 'genre']);
    expect(patch.synopsis).toBe('A desert planet epic.');
    expect(patch.genre).toEqual(['Science Fiction', 'Space Opera', 'Classic']);
    expect(patch.notes).toBeUndefined();

    const merged = mergeCandidateIntoBook(book, candidate);
    expect(merged.updatedBook.notes).toBe('Personal reading notes must remain untouched.');
    expect(merged.updatedBook.synopsis).toBe('A desert planet epic.');
    expect(merged.updatedBook.genre).toEqual(['Science Fiction', 'Space Opera', 'Classic']);
  });

  it('never overwrites existing synopsis or genre values', () => {
    const book = makeBook({
      synopsis: 'User-curated synopsis.',
      genre: ['Sci-Fi'],
    });

    const candidate = makeCandidate({
      synopsis: 'Provider synopsis that should be ignored.',
      genre: ['Fantasy', 'Adventure'],
    });

    const result = mergeCandidateIntoBook(book, candidate);
    expect(result.metadataChanged).toBe(false);
    expect(result.updatedFields).toEqual([]);
    expect(result.updatedBook.synopsis).toBe('User-curated synopsis.');
    expect(result.updatedBook.genre).toEqual(['Sci-Fi']);
  });

  it('caps normalized genres to 30 unique entries and 100 chars per tag', () => {
    const longTag = 'x'.repeat(130);
    const manyGenres = [longTag, ...Array.from({ length: 35 }, (_v, idx) => `Genre ${idx + 1}`)];
    const book = makeBook();
    const candidate = makeCandidate({ genre: manyGenres });

    const { patch } = buildEnrichmentPatch(book, candidate);
    expect(patch.genre).toHaveLength(30);
    expect(patch.genre?.[0]).toHaveLength(100);
  });

  it('filters books by target missing fields', () => {
    const missingSynopsis = makeBook({
      id: 'b-syn',
      coverUrl: 'c',
      publisher: 'P',
      isbn: '9780441172719',
      publicationYear: 1965,
      genre: ['Sci-Fi'],
    });
    const completeBook = makeBook({
      id: 'b-ok',
      coverUrl: 'c',
      publisher: 'P',
      isbn: '9780441172719',
      publicationYear: 1965,
      synopsis: 'Ready',
      genre: ['Sci-Fi'],
    });

    const filtered = filterBooksMissingFields([missingSynopsis, completeBook], ['synopsis']);
    expect(filtered.map((b) => b.id)).toEqual(['b-syn']);
  });

  describe('optimizeCoverIfNeeded CORS fallback', () => {
    it('falls back to safe https URL when optimizeRemoteUrlDetailed reports fetch_failed', async () => {
      const book = makeBook({ coverUrl: undefined });
      const coverUrl = 'https://is1-ssl.mzstatic.com/image/thumb/cover.jpg';
      const candidate = makeCandidate({ coverUrl });

      const outcome = await optimizeCoverIfNeeded(
        book,
        candidate,
        async () => '',
        async () => ({ ok: false, reason: 'fetch_failed' })
      );

      expect(outcome).toEqual({ optimizedCover: coverUrl });
    });

    it('still rejects undersized placeholder images (< 80x120)', async () => {
      const book = makeBook({ coverUrl: undefined });
      const candidate = makeCandidate({
        coverUrl: 'https://covers.openlibrary.org/b/id/blank-L.jpg',
      });

      const outcome = await optimizeCoverIfNeeded(
        book,
        candidate,
        async () => '',
        async () => ({ ok: false, reason: 'undersized' })
      );

      expect(outcome).toEqual({ coverFailureReason: 'invalid_cover_dimensions' });
    });

    it('never falls back to unsafe http:// URLs', async () => {
      const book = makeBook({ coverUrl: undefined });
      const candidate = makeCandidate({
        coverUrl: 'http://example.com/cover.jpg',
      });

      const outcome = await optimizeCoverIfNeeded(
        book,
        candidate,
        async () => '',
        async () => ({ ok: false, reason: 'fetch_failed' })
      );

      expect(outcome).toEqual({ coverFailureReason: 'network_error' });
    });
  });
});
