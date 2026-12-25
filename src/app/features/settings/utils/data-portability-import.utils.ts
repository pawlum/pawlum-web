import { Book, ReadingLog } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { SeriesMetadata } from '@domain/series/models/series.model';
import {
  ImportConflictMode,
  ImportExecutionResult,
  ImportPreviewSummary,
} from '../models/data-portability.model';
import {
  buildMergedCollections,
  computePostImportCoverageStats,
  isEntityShareSnapshotPreset,
  mergeReadingAnnotations,
  mergeSeriesMetadata,
  mergeSnapshotBooksNonDestructive,
  mergeSnapshotSeriesMetadataNonDestructive,
} from './backup-merge.utils';
import { DataSnapshot } from './data-portability-stores.utils';

export function assertBackupSizeWithinLimit(
  byteLength: number,
  maxBytes: number,
  label: string
): void {
  if (byteLength > maxBytes) {
    throw new Error(`${label} exceeds maximum allowed size (${maxBytes} bytes).`);
  }
}

export interface ResolvedImportCollections {
  effectiveMode: ImportConflictMode;
  idRemap: Map<string, string>;
  nextBooks: Book[];
  nextLogs: ReadingLog[];
  nextAnnotations: ReadingAnnotation[];
  nextSeriesMetadata: SeriesMetadata[];
}

export function resolveImportedCollections(
  preview: ImportPreviewSummary,
  snapshot: DataSnapshot,
  mode: ImportConflictMode
): ResolvedImportCollections {
  const stagedEbooks = preview.stagedEbooks ?? [];
  const isShareSnapshot = isEntityShareSnapshotPreset(preview.detectedSourcePreset);
  const effectiveMode: ImportConflictMode = isShareSnapshot ? 'merge' : mode;

  if (effectiveMode === 'overwrite') {
    const stagedBookIds = new Set(stagedEbooks.map((item) => item.bookId));
    const nextBooks = preview.validBooks.map((book) => {
      if (!book.ebook || stagedBookIds.has(book.id)) {
        return book;
      }
      const { ebook: _dangling, ...withoutEbook } = book;
      return withoutEbook;
    });
    const validBookIdSet = new Set(nextBooks.map((book) => book.id));
    return {
      effectiveMode,
      idRemap: new Map<string, string>(),
      nextBooks,
      nextLogs: preview.validReadingLogs,
      nextAnnotations: (preview.validAnnotations ?? []).filter((ann) =>
        validBookIdSet.has(ann.bookId)
      ),
      nextSeriesMetadata: preview.validSeriesMetadata,
    };
  }

  if (isShareSnapshot) {
    return {
      effectiveMode,
      idRemap: new Map<string, string>(),
      nextBooks: mergeSnapshotBooksNonDestructive(snapshot.books, preview.validBooks),
      nextLogs: snapshot.readingLogs,
      nextAnnotations: snapshot.annotations,
      nextSeriesMetadata: mergeSnapshotSeriesMetadataNonDestructive(
        snapshot.seriesMetadata,
        preview.validSeriesMetadata
      ),
    };
  }

  const merged = buildMergedCollections(
    snapshot.books,
    snapshot.readingLogs,
    preview.validBooks,
    preview.validReadingLogs
  );
  const validBookIdSet = new Set(merged.mergedBooks.map((book) => book.id));
  return {
    effectiveMode,
    idRemap: merged.idRemap,
    nextBooks: merged.mergedBooks,
    nextLogs: merged.mergedLogs,
    nextAnnotations: mergeReadingAnnotations(
      snapshot.annotations,
      preview.validAnnotations ?? [],
      validBookIdSet,
      merged.idRemap
    ),
    nextSeriesMetadata: mergeSeriesMetadata(snapshot.seriesMetadata, preview.validSeriesMetadata),
  };
}

export function buildImportExecutionResult(
  preview: ImportPreviewSummary,
  effectiveMode: ImportConflictMode,
  currentBooks: readonly Book[],
  meta: {
    goalsRestored: boolean;
    preferencesRestored: boolean;
    ebooksImported: number;
    audiobookMetadataImported?: number;
    audiobooksImported?: number;
  }
): ImportExecutionResult {
  const coverageStats = computePostImportCoverageStats(currentBooks);
  return {
    mode: effectiveMode,
    format: preview.format,
    booksImported: preview.validBooks.length,
    logsImported: preview.validReadingLogs.length,
    annotationsImported: (preview.validAnnotations ?? []).length,
    seriesMetadataImported: preview.validSeriesMetadata.length,
    audiobookMetadataImported: meta.audiobookMetadataImported ?? 0,
    skippedRecords:
      preview.invalidBooksCount +
      preview.invalidLogsCount +
      (preview.invalidAnnotationsCount ?? 0) +
      preview.invalidSeriesMetadataCount +
      (preview.invalidAudiobookMetadataCount ?? 0),
    goalsRestored: meta.goalsRestored,
    preferencesRestored: meta.preferencesRestored,
    ...coverageStats,
    ebooksImported: meta.ebooksImported,
    audiobooksImported: meta.audiobooksImported ?? 0,
  };
}
