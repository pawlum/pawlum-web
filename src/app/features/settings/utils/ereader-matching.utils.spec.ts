import { describe, expect, it } from 'vitest';
import { Book } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { EreaderImportedBook } from '../models/ereader-import.model';
import {
  buildEreaderImportPreview,
  computeAnnotationFingerprint,
  matchImportedBookToLibrary,
} from './ereader-matching.utils';

function makeBook(overrides: Partial<Book>): Book {
  return {
    id: overrides.id ?? 'book-1',
    title: overrides.title ?? 'Dune',
    author: overrides.author ?? 'Frank Herbert',
    totalPages: overrides.totalPages ?? 600,
    currentPage: overrides.currentPage ?? 100,
    status: overrides.status ?? 'reading',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('ereader-matching.utils', () => {
  const library: Book[] = [
    makeBook({
      id: 'b-isbn',
      title: 'Different Edition',
      author: 'F. Herbert',
      isbn: '0-441-17271-7',
    }),
    makeBook({ id: 'b-fuzzy', title: 'Cien años de soledad', author: 'Gabriel García Márquez' }),
  ];

  it('prefers exact normalized ISBN-10/13 match over title/author', () => {
    const imported: EreaderImportedBook = {
      sourceKind: 'koreader-lua',
      sourceFileName: 'dune.lua',
      title: 'Totally Unrelated Title',
      author: 'Someone Else',
      isbn: '978-0-441-17271-9',
      annotations: [],
    };

    const match = matchImportedBookToLibrary(imported, library);
    expect(match).toEqual({
      bookId: 'b-isbn',
      title: 'Different Edition',
      author: 'F. Herbert',
      reason: 'isbn',
      score: 1,
    });
  });

  it('matches normalized title and author above 0.85 threshold', () => {
    const imported: EreaderImportedBook = {
      sourceKind: 'kobo-sqlite',
      sourceFileName: 'KoboReader.sqlite',
      title: 'Cien anos de soledad',
      author: 'Gabriel Garcia Marquez',
      annotations: [],
    };

    const match = matchImportedBookToLibrary(imported, library);
    expect(match?.bookId).toBe('b-fuzzy');
    expect(match?.reason).toBe('title-author');
    expect(match?.score).toBeGreaterThanOrEqual(0.85);
  });

  it('returns null when no book meets the match threshold', () => {
    const imported: EreaderImportedBook = {
      sourceKind: 'kobo-highlights',
      sourceFileName: 'unknown.txt',
      title: 'The Completely Unknown Book',
      author: 'Nobody Special',
      annotations: [],
    };

    expect(matchImportedBookToLibrary(imported, library)).toBeNull();
  });

  it('builds a Zod-validated preview and deduplicates existing & repeated annotations', () => {
    const existingAnnotations: ReadingAnnotation[] = [
      {
        id: 'ann-1',
        bookId: 'b-fuzzy',
        type: 'quote',
        content: 'Muchos años después, frente al pelotón de fusilamiento.',
        commentary: 'Great opener',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    const importedBooks: EreaderImportedBook[] = [
      {
        sourceKind: 'koreader-lua',
        sourceFileName: 'cien.lua',
        title: 'Cien anos de soledad',
        author: 'Gabriel Garcia Marquez',
        annotations: [
          {
            type: 'quote',
            text: 'Muchos anos despues, frente al peloton de fusilamiento!',
            note: 'great opener',
          },
          {
            type: 'quote',
            text: 'El mundo era tan reciente.',
          },
          {
            type: 'quote',
            text: 'El mundo era tan reciente.',
          },
        ],
      },
      {
        sourceKind: 'koreader-lua',
        sourceFileName: 'new.lua',
        title: 'New Unmatched Book',
        author: 'New Author',
        annotations: [{ type: 'note', text: '', note: 'Fresh note' }],
      },
    ];

    const preview = buildEreaderImportPreview(
      'koreader-lua',
      'batch.lua',
      importedBooks,
      library,
      existingAnnotations
    );

    expect(preview.matchedCount).toBe(1);
    expect(preview.unmatchedCount).toBe(1);
    expect(preview.totalAnnotations).toBe(4);
    expect(preview.totalDuplicates).toBe(2);
    expect(preview.items[0].action).toBe('link');
    expect(preview.items[0].newAnnotations).toHaveLength(1);
    expect(preview.items[0].duplicateAnnotationCount).toBe(2);
    expect(preview.items[1].action).toBe('create');
    expect(preview.items[1].newAnnotations).toHaveLength(1);
  });

  it('produces identical fingerprints regardless of casing, diacritics, or punctuation', () => {
    const a = computeAnnotationFingerprint({
      type: 'quote',
      text: '¡Hola, mundo!',
      note: 'Nota rápida',
    });
    const b = computeAnnotationFingerprint({
      type: 'QUOTE',
      text: 'hola mundo',
      note: 'nota rapida',
    });
    expect(a).toBe(b);
  });
});
