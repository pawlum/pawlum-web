import { I18nService } from '@core/i18n/i18n.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { formatTaskTemplate } from '@core/utils/background-task-format.utils';
import { Book } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { BookSchema } from '@domain/books/schemas/book.schema';
import { ReadingAnnotationSchema } from '@domain/books/schemas/reading-annotation.schema';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import {
  EreaderImportAction,
  EreaderImportedAnnotation,
  EreaderImportPreview,
} from '../models/ereader-import.model';
import type {
  EreaderImportCommitResult,
  EreaderRowOverride,
} from '../services/ereader-import.service';
import { computeAnnotationFingerprint } from './ereader-matching.utils';
import { computeProgressUpdate } from './ereader-import-progress.utils';
export { computeProgressUpdate } from './ereader-import-progress.utils';

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function toReadingAnnotation(
  bookId: string,
  source: EreaderImportedAnnotation,
  fallbackNow: string
): ReadingAnnotation | null {
  const hasContent = source.text.trim().length > 0;
  const content = hasContent
    ? source.text.trim()
    : (source.note?.trim() ?? source.chapter?.trim() ?? 'Annotation');
  const commentary = hasContent && source.note?.trim() ? source.note.trim() : undefined;

  let createdAt = fallbackNow;
  if (source.createdAt) {
    const parsed = Date.parse(source.createdAt);
    if (!Number.isNaN(parsed)) {
      createdAt = new Date(parsed).toISOString();
    }
  }

  const candidate = {
    id: generateId('ann'),
    bookId,
    type: source.type,
    content: content.slice(0, 20_000),
    ...(commentary ? { commentary: commentary.slice(0, 10_000) } : {}),
    ...(source.chapter ? { chapter: source.chapter.slice(0, 500) } : {}),
    ...(source.pageNumber ? { pageNumber: source.pageNumber } : {}),
    ...(source.progressFraction !== undefined ? { progressFraction: source.progressFraction } : {}),
    createdAt,
    updatedAt: createdAt,
  };

  const result = ReadingAnnotationSchema.safeParse(candidate);
  return result.success ? result.data : null;
}

export async function commitEreaderImport(
  booksService: BooksService,
  annotationsService: ReadingAnnotationsService,
  backgroundTasks: BackgroundTaskService,
  i18n: I18nService,

  preview: EreaderImportPreview,
  overrides: ReadonlyMap<string, EreaderRowOverride>,
  options: { nonRegressiveProgress: boolean }
): Promise<EreaderImportCommitResult> {
  const p = i18n.t().backgroundTasks.pipelines;
  const task = backgroundTasks.startTask({
    category: 'ereader',
    title: p.ereaderCommitTitle,
    subtitle: preview.fileName,
    progress: null,
  });

  try {
    const [libraryBooks, existingAnnotations] = await Promise.all([
      booksService.getAll(),
      annotationsService.getAll(),
    ]);

    const libraryById = new Map<string, Book>(libraryBooks.map((book) => [book.id, book]));
    const stagedUpdatesById = new Map<string, Book>();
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

    const now = new Date().toISOString();
    const booksToCreate: Book[] = [];
    const annotationsToInsert: ReadingAnnotation[] = [];
    let duplicatesSkipped = 0;

    for (const item of preview.items) {
      const override = overrides.get(item.id);
      const action: EreaderImportAction = override?.action ?? item.action;

      if (action === 'skip') {
        continue;
      }

      if (action === 'create') {
        const newBookId = generateId('book');
        const rawTotalPages = item.imported.totalPages ?? 0;
        const rawCurrentPage = item.imported.currentPage ?? 0;
        const totalPages = Math.max(1, rawTotalPages, rawCurrentPage);
        const currentPage =
          item.imported.currentPage !== undefined
            ? Math.min(totalPages, Math.max(0, item.imported.currentPage))
            : item.imported.percentFinished !== undefined
              ? Math.round(totalPages * item.imported.percentFinished)
              : 0;
        const status: Book['status'] =
          item.imported.readStatus ?? (currentPage > 0 ? 'reading' : 'pending');

        const newBookCandidate: Book = {
          id: newBookId,
          title: item.imported.title.trim() || 'Untitled',
          author: item.imported.author.trim() || 'Unknown Author',
          ...(item.imported.isbn ? { isbn: item.imported.isbn } : {}),
          totalPages,
          currentPage,
          status,
          format: 'ebook',
          createdAt: now,
          updatedAt: now,
        };
        const validatedBook = BookSchema.parse(newBookCandidate);
        booksToCreate.push(validatedBook);

        const seen = new Set<string>();
        for (const annotation of item.imported.annotations) {
          const fp = computeAnnotationFingerprint(annotation);
          if (seen.has(fp)) {
            duplicatesSkipped++;
            continue;
          }
          seen.add(fp);
          const mapped = toReadingAnnotation(newBookId, annotation, now);
          if (mapped) {
            annotationsToInsert.push(mapped);
          }
        }
        continue;
      }

      // action === 'link'
      const targetBookId = override?.targetBookId ?? item.match?.bookId;
      if (!targetBookId) {
        continue;
      }
      const baseBook = stagedUpdatesById.get(targetBookId) ?? libraryById.get(targetBookId);
      if (!baseBook) {
        continue;
      }

      const progressPatch = computeProgressUpdate(
        baseBook,
        item.imported,
        options.nonRegressiveProgress
      );
      if (progressPatch) {
        stagedUpdatesById.set(targetBookId, { ...baseBook, ...progressPatch });
      }

      let seen = existingFingerprintsByBook.get(targetBookId);
      if (!seen) {
        seen = new Set<string>();
        existingFingerprintsByBook.set(targetBookId, seen);
      }

      for (const annotation of item.imported.annotations) {
        const fp = computeAnnotationFingerprint(annotation);
        if (seen.has(fp)) {
          duplicatesSkipped++;
          continue;
        }
        seen.add(fp);
        const mapped = toReadingAnnotation(targetBookId, annotation, now);
        if (mapped) {
          annotationsToInsert.push(mapped);
        }
      }
    }

    const booksToUpdate = Array.from(stagedUpdatesById.values());

    if (booksToCreate.length > 0) {
      await booksService.addMany(booksToCreate);
    }
    if (booksToUpdate.length > 0) {
      const updated = await booksService.updateMany(booksToUpdate);
      if (!updated) {
        throw new Error('Failed to persist updated books during eReader import.');
      }
    }
    if (annotationsToInsert.length > 0) {
      await annotationsService.restoreMany(annotationsToInsert);
    }

    const result: EreaderImportCommitResult = {
      booksCreated: booksToCreate.length,
      booksUpdated: booksToUpdate.length,
      annotationsImported: annotationsToInsert.length,
      duplicatesSkipped,
    };
    task.update({ title: p.ereaderCommitDoneTitle });
    task.complete({
      subtitle: formatTaskTemplate(p.ereaderSummaryTemplate, {
        books: result.booksCreated + result.booksUpdated,
        annotations: result.annotationsImported,
      }),
    });
    return result;
  } catch (error: unknown) {
    const message =
      error instanceof Error && error.message ? error.message : p.ereaderFailedFallback;
    task.fail(message);
    throw error;
  }
}
