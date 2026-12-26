import { describe, expect, it } from 'vitest';
import { Book } from '@domain/books/models/book.model';
import { EbookExtractedMetadata, EbookExtractorError } from '@domain/books/models/ebook.model';
import {
  applyEbookMetadataMergePlan,
  buildEbookMetadataMergePlan,
  detectEbookFormat,
  estimateVirtualPages,
} from './ebook-metadata-merge.utils';

function createExistingBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'Dune',
    author: 'Frank Herbert',
    status: 'reading',
    totalPages: 412,
    currentPage: 120,
    rating: 9,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function createExtractedMetadata(
  overrides: Partial<EbookExtractedMetadata> = {}
): EbookExtractedMetadata {
  return {
    format: 'epub',
    title: 'Dune (Digital Edition)',
    author: 'Frank Herbert',
    publisher: 'Chilton Books',
    publicationYear: 1965,
    isbn: '9780441172719',
    description: 'Set on the desert planet Arrakis.',
    genres: ['Science Fiction', 'Classic'],
    seriesName: 'Dune',
    seriesVolume: 1,
    coverDataUrl: 'data:image/webp;base64,abc123',
    estimatedPages: 540,
    totalChapters: 24,
    ...overrides,
  };
}

describe('ebook-metadata-merge.utils', () => {
  describe('detectEbookFormat', () => {
    it('maps all supported extensions case-insensitively', () => {
      expect(detectEbookFormat('novel.EPUB')).toBe('epub');
      expect(detectEbookFormat('book.mobi')).toBe('mobi');
      expect(detectEbookFormat('legacy.prc')).toBe('mobi');
      expect(detectEbookFormat('kindle.AZW3')).toBe('azw3');
      expect(detectEbookFormat('kindle.kf8')).toBe('kf8');
      expect(detectEbookFormat('kindle.AZW')).toBe('azw');
      expect(detectEbookFormat('story.fb2')).toBe('fb2');
      expect(detectEbookFormat('story.fb2.zip')).toBe('fb2');
      expect(detectEbookFormat('comic.cbz')).toBe('cbz');
      expect(detectEbookFormat('paper.PDF')).toBe('pdf');
      expect(detectEbookFormat('notes.txt')).toBe('txt');
      expect(detectEbookFormat('readme.MD')).toBe('md');
      expect(detectEbookFormat('guide.markdown')).toBe('md');
      expect(detectEbookFormat('article.HTML')).toBe('html');
      expect(detectEbookFormat('page.htm')).toBe('html');
    });

    it('detects supported formats via MIME type when extension is omitted', () => {
      expect(detectEbookFormat({ name: 'doc', type: 'application/pdf' })).toBe('pdf');
      expect(detectEbookFormat({ name: 'note', type: 'text/plain' })).toBe('txt');
      expect(detectEbookFormat({ name: 'md', type: 'text/markdown' })).toBe('md');
      expect(detectEbookFormat({ name: 'web', type: 'text/html' })).toBe('html');
    });

    it('rejects unsupported formats (.cbr, .acsm, .kfx) with UNSUPPORTED_FORMAT', () => {
      for (const bad of ['comic.cbr', 'protected.acsm', 'kindle.kfx']) {
        expect(() => detectEbookFormat(bad)).toThrowError(EbookExtractorError);
        try {
          detectEbookFormat(bad);
        } catch (err) {
          expect(err).toBeInstanceOf(EbookExtractorError);
          expect((err as EbookExtractorError).code).toBe('UNSUPPORTED_FORMAT');
        }
      }
    });
  });

  describe('estimateVirtualPages', () => {
    it('prefers embedded pageList length for EPUBs', () => {
      const pages = estimateVirtualPages(
        { pageList: new Array(328).fill({ label: '1' }), sections: [{ size: 12000 }] },
        'epub'
      );
      expect(pages).toBe(328);
    });

    it('uses section count for CBZ comics', () => {
      const pages = estimateVirtualPages(
        { sections: [{ size: 50000 }, { size: 50000 }, { size: 50000 }] },
        'cbz'
      );
      expect(pages).toBe(3);
    });

    it('estimates deterministic virtual pages from section byte sizes (~1200 chars/page)', () => {
      const pages = estimateVirtualPages({ sections: [{ size: 12000 }, { size: 24000 }] }, 'epub');
      expect(pages).toBe(30);
    });
  });

  describe('buildEbookMetadataMergePlan', () => {
    it('selects all non-empty fields by default for a new book', () => {
      const extracted = createExtractedMetadata();
      const plan = buildEbookMetadataMergePlan(null, extracted, {
        ebookMetadataMergePolicy: 'ask',
        ebookPreservePhysicalPages: true,
      });

      expect(plan.mode).toBe('new-book');
      expect(plan.shouldPromptModal).toBe(false);
      expect(plan.shouldAutoApply).toBe(true);
      expect(plan.hasDifferences).toBe(true);
      expect(plan.fields.every((field) => field.selectedByDefault)).toBe(true);

      const pagesField = plan.fields.find((field) => field.key === 'totalPages');
      expect(pagesField?.totalPagesSource).toBe('ebook-estimate');
    });

    it('under "ask" policy: pre-selects empty fields, leaves populated fields unchecked, and preserves physical pages', () => {
      const existing = createExistingBook({
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: 412,
      });
      const extracted = createExtractedMetadata();

      const plan = buildEbookMetadataMergePlan(existing, extracted, {
        ebookMetadataMergePolicy: 'ask',
        ebookPreservePhysicalPages: true,
      });

      expect(plan.mode).toBe('ask');
      expect(plan.shouldPromptModal).toBe(true);
      expect(plan.shouldAutoApply).toBe(false);

      const byKey = new Map(plan.fields.map((field) => [field.key, field]));
      // Author is identical so excluded from diff
      expect(byKey.has('author')).toBe(false);
      // Title differs but already populated -> unchecked
      expect(byKey.get('title')?.selectedByDefault).toBe(false);
      // TotalPages populated & preservePhysicalPages=true -> unchecked + badge
      expect(byKey.get('totalPages')?.selectedByDefault).toBe(false);
      expect(byKey.get('totalPages')?.preservePhysicalPagesBadge).toBe(true);
      // Empty fields -> pre-selected
      expect(byKey.get('publisher')?.selectedByDefault).toBe(true);
      expect(byKey.get('isbn')?.selectedByDefault).toBe(true);
      expect(byKey.get('genre')?.selectedByDefault).toBe(true);
      expect(byKey.get('series')?.selectedByDefault).toBe(true);
    });

    it('under "fill-empty" policy: auto-applies only empty fields and never overwrites physical pages', () => {
      const existing = createExistingBook({ totalPages: 412 });
      const extracted = createExtractedMetadata();

      const plan = buildEbookMetadataMergePlan(existing, extracted, {
        ebookMetadataMergePolicy: 'fill-empty',
        ebookPreservePhysicalPages: true,
      });

      expect(plan.mode).toBe('fill-empty');
      expect(plan.shouldPromptModal).toBe(false);
      expect(plan.shouldAutoApply).toBe(true);

      const applied = applyEbookMetadataMergePlan(
        { title: existing.title, author: existing.author, totalPages: existing.totalPages },
        plan,
        undefined,
        extracted
      );

      expect(applied.title).toBe('Dune');
      expect(applied.totalPages).toBe(412);
      expect(applied.publisher).toBe('Chilton Books');
      expect(applied.isbn).toBe('9780441172719');
      expect(applied.series?.name).toBe('Dune');
      expect(applied.series?.volumeNumber).toBe(1);
    });

    it('under "never" policy: selects zero fields and skips modal', () => {
      const existing = createExistingBook();
      const extracted = createExtractedMetadata();

      const plan = buildEbookMetadataMergePlan(existing, extracted, {
        ebookMetadataMergePolicy: 'never',
        ebookPreservePhysicalPages: true,
      });

      expect(plan.mode).toBe('never');
      expect(plan.shouldPromptModal).toBe(false);
      expect(plan.shouldAutoApply).toBe(false);
      expect(plan.fields.every((field) => !field.selectedByDefault)).toBe(true);
    });

    it('maps extracted description to synopsis without overwriting personal notes', () => {
      const existing: Book = {
        ...createExistingBook(),
        notes: 'My personal reading reflection',
      };
      const extracted = {
        ...createExtractedMetadata(),
        description: 'Official publisher synopsis from OPF metadata.',
      };

      const plan = buildEbookMetadataMergePlan(existing, extracted, {
        ebookMetadataMergePolicy: 'fill-empty',
        ebookPreservePhysicalPages: true,
      });

      const synopsisField = plan.fields.find((f) => f.key === 'synopsis');
      expect(synopsisField).toBeDefined();
      expect(synopsisField?.selectedByDefault).toBe(true);
      expect(plan.fields.some((f) => f.key === 'notes')).toBe(false);

      const applied = applyEbookMetadataMergePlan(
        {
          title: existing.title,
          author: existing.author,
          totalPages: existing.totalPages,
          notes: existing.notes,
        },
        plan,
        undefined,
        extracted
      );

      expect(applied.synopsis).toBe('Official publisher synopsis from OPF metadata.');
      expect(applied.notes).toBe('My personal reading reflection');
    });
  });
});
