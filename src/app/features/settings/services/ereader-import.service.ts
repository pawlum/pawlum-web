import { Injectable, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { BackgroundTaskHandle } from '@core/models/background-task.model';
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
  EreaderImportedBook,
  EreaderImportError,
  EreaderImportPreview,
  EreaderSourceKind,
} from '../models/ereader-import.model';
import {
  buildEreaderImportPreview,
  computeAnnotationFingerprint,
} from '../utils/ereader-matching.utils';
import { parseKoboHighlights } from '../utils/kobo-highlights-parser.utils';
import { parseKoreaderJson, parseKoreaderLua } from '../utils/koreader-parser.utils';
import { KoboSqliteParserService } from './kobo-sqlite-parser.service';

export interface EreaderRowOverride {
  action: EreaderImportAction;
  targetBookId?: string;
}

export interface EreaderImportCommitResult {
  booksCreated: number;
  booksUpdated: number;
  annotationsImported: number;
  duplicatesSkipped: number;
}

export interface EreaderParseProgress {
  fileName: string;
  isSqlite: boolean;
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function resolveCombinedFileName(files: readonly File[]): string {
  if (files.length === 1) {
    return files[0].name.slice(0, 500);
  }
  const summary = `${files[0].name} (+${files.length - 1})`;
  return summary.slice(0, 500);
}

/**
 * Detects the eReader source format from filename extension and optional JSON text preview.
 */
export function detectEreaderFileKind(
  fileName: string,
  jsonContentPreview?: string
): EreaderSourceKind | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.lua')) {
    return 'koreader-lua';
  }
  if (lower.endsWith('.sqlite') || lower.endsWith('.sqlite3') || lower.endsWith('.db')) {
    return 'kobo-sqlite';
  }
  if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.markdown')) {
    return 'kobo-highlights';
  }
  if (lower.endsWith('.json')) {
    if (jsonContentPreview) {
      try {
        const parsed: unknown = JSON.parse(jsonContentPreview);
        const sample = Array.isArray(parsed) ? parsed[0] : parsed;
        if (sample && typeof sample === 'object' && !Array.isArray(sample)) {
          const rec = sample as Record<string, unknown>;
          if ('entries' in rec || 'doc_props' in rec || 'percent_finished' in rec) {
            return 'koreader-json';
          }
          if ('highlights' in rec || 'Title' in rec || 'Attribution' in rec || 'bookmarks' in rec) {
            return 'kobo-highlights';
          }
        }
      } catch {
        // Defer malformed JSON error handling to the parser
        return 'koreader-json';
      }
    }
    return 'koreader-json';
  }
  return null;
}

/**
 * Computes the next reading progress & status for a linked existing book,
 * honoring the non-regressive guard so stale eReader files never downgrade progress.
 */
export function computeProgressUpdate(
  existing: Book,
  imported: EreaderImportedBook,
  nonRegressive: boolean
): Partial<Book> | null {
  const hasProgressData =
    imported.percentFinished !== undefined ||
    imported.currentPage !== undefined ||
    imported.readStatus !== undefined;

  if (!hasProgressData && (!imported.totalPages || existing.totalPages > 0)) {
    return null;
  }

  const effectiveTotalPages =
    existing.totalPages > 0 ? existing.totalPages : (imported.totalPages ?? 0);

  let nextPage = existing.currentPage;
  if (imported.percentFinished !== undefined && effectiveTotalPages > 0) {
    nextPage = Math.max(
      0,
      Math.min(effectiveTotalPages, Math.round(effectiveTotalPages * imported.percentFinished))
    );
  } else if (imported.currentPage !== undefined) {
    nextPage =
      effectiveTotalPages > 0
        ? Math.max(0, Math.min(effectiveTotalPages, imported.currentPage))
        : Math.max(0, imported.currentPage);
  }

  const currentRatio = existing.totalPages > 0 ? existing.currentPage / existing.totalPages : 0;
  const isPercentHigher =
    imported.percentFinished !== undefined && imported.percentFinished > currentRatio + 0.0001;

  let shouldUpdatePage = nextPage !== existing.currentPage;
  if (nonRegressive && shouldUpdatePage) {
    if (
      nextPage < existing.currentPage ||
      (nextPage === existing.currentPage && !isPercentHigher)
    ) {
      shouldUpdatePage = false;
      nextPage = existing.currentPage;
    }
  }

  let nextStatus = existing.status;
  if (imported.readStatus) {
    const rank: Record<Book['status'], number> = {
      pending: 0,
      discarded: 0,
      reading: 1,
      abandoned: 1,
      completed: 2,
    };
    const candidateStatus: Book['status'] = imported.readStatus;
    if (!nonRegressive || rank[candidateStatus] > rank[existing.status]) {
      nextStatus = candidateStatus;
    }
  } else if (nextPage > 0 && existing.status === 'pending') {
    nextStatus = 'reading';
  }

  const nextTotalPages =
    existing.totalPages === 0 && effectiveTotalPages > 0
      ? effectiveTotalPages
      : existing.totalPages;

  if (
    nextPage === existing.currentPage &&
    nextStatus === existing.status &&
    nextTotalPages === existing.totalPages
  ) {
    return null;
  }

  return {
    totalPages: nextTotalPages,
    currentPage: nextPage,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  };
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

@Injectable({ providedIn: 'root' })
export class EreaderImportService {
  private readonly booksService = inject(BooksService);
  private readonly annotationsService = inject(ReadingAnnotationsService);
  private readonly koboSqliteParser = inject(KoboSqliteParserService);
  private readonly backgroundTasks = inject(BackgroundTaskService);
  private readonly i18n = inject(I18nService);
  private activeParseTask: BackgroundTaskHandle | null = null;
  private parseCancelled = false;

  /**
   * Parses one or more local KOReader/Kobo files and returns a dry-run preview
   * matched against the local library with duplicate annotation detection.
   */
  async parseFiles(
    files: readonly File[],
    onProgress?: (progress: EreaderParseProgress) => void
  ): Promise<EreaderImportPreview> {
    if (files.length === 0) {
      throw new EreaderImportError('malformed-input', 'No files selected for eReader import.');
    }

    const p = this.i18n.t().backgroundTasks.pipelines;
    this.parseCancelled = false;
    const task = this.backgroundTasks.startTask({
      category: 'ereader',
      title: p.ereaderParseTitle,
      subtitle: files[0].name,
      progress: files.length > 1 ? 0 : null,
      onCancel: () => this.cancelActiveParsing(),
    });
    this.activeParseTask = task;

    const parsedBooks: EreaderImportedBook[] = [];
    const warnings: string[] = [];
    let primaryKind: EreaderSourceKind | null = null;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const preKind = detectEreaderFileKind(file.name);
        if (!preKind) {
          throw new EreaderImportError(
            'unsupported-schema',
            `Unsupported eReader file extension: ${file.name}`
          );
        }

        const isSqlite = preKind === 'kobo-sqlite';
        task.update({
          subtitle: isSqlite
            ? formatTaskTemplate(p.ereaderParseSqliteSubtitle, { file: file.name })
            : file.name,
          progress: files.length > 1 ? Math.round((i / files.length) * 100) : null,
        });
        onProgress?.({ fileName: file.name, isSqlite });

        if (isSqlite) {
          const books = await this.koboSqliteParser.parseFile(file);
          parsedBooks.push(...books);
          primaryKind ??= 'kobo-sqlite';
          continue;
        }

        const content = await file.text();
        const detectedKind =
          preKind === 'koreader-json'
            ? (detectEreaderFileKind(file.name, content) ?? preKind)
            : preKind;

        primaryKind ??= detectedKind;

        switch (detectedKind) {
          case 'koreader-lua': {
            parsedBooks.push(parseKoreaderLua(content, file.name));
            break;
          }
          case 'koreader-json': {
            parsedBooks.push(...parseKoreaderJson(content, file.name));
            break;
          }
          case 'kobo-highlights': {
            parsedBooks.push(...parseKoboHighlights(content, file.name));
            break;
          }
          default: {
            throw new EreaderImportError(
              'unsupported-schema',
              `Unsupported eReader file format: ${file.name}`
            );
          }
        }
      }

      const [libraryBooks, existingAnnotations] = await Promise.all([
        this.booksService.getAll(),
        this.annotationsService.getAll(),
      ]);

      const preview = buildEreaderImportPreview(
        primaryKind ?? 'koreader-lua',
        resolveCombinedFileName(files),
        parsedBooks,
        libraryBooks,
        existingAnnotations,
        warnings
      );
      const totalAnnotations = preview.items.reduce(
        (sum, item) => sum + item.imported.annotations.length,
        0
      );
      task.update({ title: p.ereaderParseDoneTitle });
      task.complete({
        subtitle: formatTaskTemplate(p.ereaderSummaryTemplate, {
          books: preview.items.length,
          annotations: totalAnnotations,
        }),
      });
      return preview;
    } catch (error: unknown) {
      if (this.parseCancelled) {
        task.cancel();
      } else {
        const message =
          error instanceof Error && error.message ? error.message : p.ereaderFailedFallback;
        task.fail(message);
      }
      throw error;
    } finally {
      if (this.activeParseTask === task) {
        this.activeParseTask = null;
      }
    }
  }

  /**
   * Immediately terminates any running Kobo SQLite background worker.
   */
  cancelActiveParsing(): void {
    this.parseCancelled = true;
    this.koboSqliteParser.terminateActiveWorker();
    const task = this.activeParseTask;
    if (task) {
      this.activeParseTask = null;
      task.cancel();
    }
  }

  /**
   * Commits the user-reviewed preview using batched IndexedDB mutations
   * (`addMany`, `updateMany`, `restoreMany`) so signals emit once per store.
   */
  async commitImport(
    preview: EreaderImportPreview,
    overrides: ReadonlyMap<string, EreaderRowOverride>,
    options: { nonRegressiveProgress: boolean }
  ): Promise<EreaderImportCommitResult> {
    const p = this.i18n.t().backgroundTasks.pipelines;
    const task = this.backgroundTasks.startTask({
      category: 'ereader',
      title: p.ereaderCommitTitle,
      subtitle: preview.fileName,
      progress: null,
    });

    try {
      const [libraryBooks, existingAnnotations] = await Promise.all([
        this.booksService.getAll(),
        this.annotationsService.getAll(),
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
        await this.booksService.addMany(booksToCreate);
      }
      if (booksToUpdate.length > 0) {
        const updated = await this.booksService.updateMany(booksToUpdate);
        if (!updated) {
          throw new Error('Failed to persist updated books during eReader import.');
        }
      }
      if (annotationsToInsert.length > 0) {
        await this.annotationsService.restoreMany(annotationsToInsert);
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
}
