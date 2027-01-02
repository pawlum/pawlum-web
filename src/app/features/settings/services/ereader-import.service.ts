import { Injectable, inject } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { BackgroundTaskHandle } from '@core/models/background-task.model';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { formatTaskTemplate } from '@core/utils/background-task-format.utils';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import {
  EreaderImportAction,
  EreaderImportedBook,
  EreaderImportError,
  EreaderImportPreview,
  EreaderSourceKind,
} from '../models/ereader-import.model';
import { buildEreaderImportPreview } from '../utils/ereader-matching.utils';
import { commitEreaderImport } from '../utils/ereader-import-commit.utils';
export { computeProgressUpdate } from '../utils/ereader-import-commit.utils';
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
    return commitEreaderImport(
      this.booksService,
      this.annotationsService,
      this.backgroundTasks,
      this.i18n,
      preview,
      overrides,
      options
    );
  }
}
