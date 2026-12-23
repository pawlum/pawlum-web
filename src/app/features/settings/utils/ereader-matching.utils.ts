import { Book } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { normalizeIsbn } from '../../books/utils/isbn.utils';
import {
  EreaderBookMatchCandidate,
  EreaderImportedAnnotation,
  EreaderImportedBook,
  EreaderImportPreview,
  EreaderImportPreviewItem,
  EreaderSourceKind,
} from '../models/ereader-import.model';
import { EreaderImportPreviewSchema } from '../schemas/ereader-import.schema';

const TITLE_AUTHOR_MATCH_THRESHOLD = 0.85;

/**
 * Normalizes free text for fuzzy comparison (lowercase, strip diacritics, remove punctuation).
 */
export function normalizeMatchText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Computes token-based similarity between two normalized strings in `[0, 1]`.
 */
export function computeTokenSimilarity(a: string, b: string): number {
  const normA = normalizeMatchText(a);
  const normB = normalizeMatchText(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const tokensA = new Set(normA.split(' ').filter((token) => token.length > 0));
  const tokensB = new Set(normB.split(' ').filter((token) => token.length > 0));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let overlap = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) {
      overlap++;
    }
  }

  const dice = (2 * overlap) / (tokensA.size + tokensB.size);
  return Math.min(1, Math.max(0, dice));
}

/**
 * Matches an imported eReader book against the local library.
 * Priority: (1) normalized ISBN-10/13 exact match, (2) title + author similarity >= 0.85.
 */
export function matchImportedBookToLibrary(
  imported: EreaderImportedBook,
  library: readonly Book[]
): EreaderBookMatchCandidate | null {
  const importedIsbn = imported.isbn ? normalizeIsbn(imported.isbn) : null;
  if (importedIsbn) {
    for (const book of library) {
      if (!book.isbn) continue;
      if (normalizeIsbn(book.isbn) === importedIsbn) {
        return {
          bookId: book.id,
          title: book.title,
          author: book.author,
          reason: 'isbn',
          score: 1,
        };
      }
    }
  }

  let best: EreaderBookMatchCandidate | null = null;
  for (const book of library) {
    const titleScore = computeTokenSimilarity(imported.title, book.title);
    if (titleScore === 0) continue;

    let combinedScore: number;
    if (imported.author.trim() && book.author.trim()) {
      const authorScore = computeTokenSimilarity(imported.author, book.author);
      combinedScore = titleScore * 0.65 + authorScore * 0.35;
    } else {
      combinedScore = titleScore;
    }

    if (combinedScore >= TITLE_AUTHOR_MATCH_THRESHOLD && (!best || combinedScore > best.score)) {
      best = {
        bookId: book.id,
        title: book.title,
        author: book.author,
        reason: 'title-author',
        score: Number(combinedScore.toFixed(4)),
      };
    }
  }

  return best;
}

/**
 * Builds a deterministic normalized fingerprint for deduplicating annotations
 * across re-imports of the same eReader file.
 */
export function computeAnnotationFingerprint(annotation: {
  type: string;
  text: string;
  note?: string;
}): string {
  const type = annotation.type.trim().toLowerCase();
  const text = normalizeMatchText(annotation.text);
  const note = normalizeMatchText(annotation.note ?? '');
  return `${type}|${text}|${note}`;
}

/**
 * Builds a Zod-validated dry-run `EreaderImportPreview` from parsed books,
 * matching against the user's library and filtering duplicate annotations.
 */
export function buildEreaderImportPreview(
  sourceKind: EreaderSourceKind,
  fileName: string,
  importedBooks: readonly EreaderImportedBook[],
  libraryBooks: readonly Book[],
  existingAnnotations: readonly ReadingAnnotation[],
  warnings: readonly string[] = []
): EreaderImportPreview {
  const existingFingerprintsByBook = new Map<string, Set<string>>();
  for (const annotation of existingAnnotations) {
    const fp = computeAnnotationFingerprint({
      type: annotation.type,
      text: annotation.content,
      note: annotation.commentary,
    });
    const set = existingFingerprintsByBook.get(annotation.bookId);
    if (set) {
      set.add(fp);
    } else {
      existingFingerprintsByBook.set(annotation.bookId, new Set([fp]));
    }
  }

  let totalAnnotations = 0;
  let totalDuplicates = 0;
  let matchedCount = 0;
  let unmatchedCount = 0;

  const items: EreaderImportPreviewItem[] = importedBooks.map((imported, index) => {
    const match = matchImportedBookToLibrary(imported, libraryBooks);
    if (match) {
      matchedCount++;
    } else {
      unmatchedCount++;
    }

    const seen = new Set<string>(match ? (existingFingerprintsByBook.get(match.bookId) ?? []) : []);
    const newAnnotations: EreaderImportedAnnotation[] = [];
    let duplicateAnnotationCount = 0;

    for (const annotation of imported.annotations) {
      const fp = computeAnnotationFingerprint(annotation);
      if (seen.has(fp)) {
        duplicateAnnotationCount++;
        continue;
      }
      seen.add(fp);
      newAnnotations.push(annotation);
    }

    totalAnnotations += imported.annotations.length;
    totalDuplicates += duplicateAnnotationCount;

    return {
      id: `${sourceKind}-${index + 1}`,
      imported,
      match,
      action: match ? 'link' : 'create',
      newAnnotations,
      duplicateAnnotationCount,
    };
  });

  return EreaderImportPreviewSchema.parse({
    sourceKind,
    fileName,
    items,
    totalAnnotations,
    totalDuplicates,
    matchedCount,
    unmatchedCount,
    warnings: [...warnings],
  });
}
