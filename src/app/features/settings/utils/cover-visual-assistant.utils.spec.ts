import { describe, expect, it, vi } from 'vitest';
import type { Book } from '@domain/books/models/book.model';
import type { BookMetadataCandidate } from '../../books/models/book-metadata.model';
import { applyAssistantCandidateToBook } from './cover-visual-assistant.utils';

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'b-1',
    title: 'Dune',
    author: 'Frank Herbert',
    status: 'pending',
    totalPages: 412,
    currentPage: 0,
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
    source: 'applebooks',
    coverUrl: 'https://is1-ssl.mzstatic.com/image/thumb/cover.jpg',
    ...overrides,
  };
}

describe('cover-visual-assistant.utils', () => {
  it('applies locally optimized cover when optimizeRemoteUrlDetailed succeeds', async () => {
    const updateBook = vi.fn().mockResolvedValue(undefined);
    const applied = await applyAssistantCandidateToBook(makeBook(), makeCandidate(), {
      optimizeRemoteUrl: vi.fn(),
      optimizeRemoteUrlDetailed: vi
        .fn()
        .mockResolvedValue({ ok: true, dataUrl: 'data:image/webp;base64,local' }),
      updateBook,
    });

    expect(applied).toBe(true);
    expect(updateBook).toHaveBeenCalledWith(
      'b-1',
      expect.objectContaining({ coverUrl: 'data:image/webp;base64,local' })
    );
  });

  it('falls back to safe https URL when CORS blocks fetch (fetch_failed)', async () => {
    const updateBook = vi.fn().mockResolvedValue(undefined);
    const candidate = makeCandidate();
    const applied = await applyAssistantCandidateToBook(makeBook(), candidate, {
      optimizeRemoteUrl: vi.fn(),
      optimizeRemoteUrlDetailed: vi.fn().mockResolvedValue({ ok: false, reason: 'fetch_failed' }),
      updateBook,
    });

    expect(applied).toBe(true);
    expect(updateBook).toHaveBeenCalledWith(
      'b-1',
      expect.objectContaining({ coverUrl: candidate.coverUrl })
    );
  });

  it('rejects undersized placeholders (< 80x120) and returns false', async () => {
    const updateBook = vi.fn().mockResolvedValue(undefined);
    const applied = await applyAssistantCandidateToBook(
      makeBook(),
      makeCandidate({ coverUrl: 'https://covers.openlibrary.org/b/id/blank-L.jpg' }),
      {
        optimizeRemoteUrl: vi.fn(),
        optimizeRemoteUrlDetailed: vi.fn().mockResolvedValue({ ok: false, reason: 'undersized' }),
        updateBook,
      }
    );

    expect(applied).toBe(false);
    expect(updateBook).not.toHaveBeenCalled();
  });

  it('rejects unsafe http:// URLs and offline failures', async () => {
    const updateBook = vi.fn().mockResolvedValue(undefined);

    const httpApplied = await applyAssistantCandidateToBook(
      makeBook(),
      makeCandidate({ coverUrl: 'http://example.com/cover.jpg' }),
      {
        optimizeRemoteUrl: vi.fn(),
        optimizeRemoteUrlDetailed: vi.fn().mockResolvedValue({ ok: false, reason: 'fetch_failed' }),
        updateBook,
      }
    );
    expect(httpApplied).toBe(false);

    const offlineApplied = await applyAssistantCandidateToBook(makeBook(), makeCandidate(), {
      optimizeRemoteUrl: vi.fn(),
      optimizeRemoteUrlDetailed: vi.fn().mockResolvedValue({ ok: false, reason: 'offline' }),
      updateBook,
    });
    expect(offlineApplied).toBe(false);
    expect(updateBook).not.toHaveBeenCalled();
  });
});
