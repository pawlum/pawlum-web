import { I18nService } from '../../../core/i18n/i18n.service';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { normalizeIsbn } from '../../books/utils/isbn.utils';
import {
  extractYearFromIsoPrefix,
  isValidPublicationYear,
  isValidReadingActivityYear,
  suggestCorrectedYear,
} from '../../books/utils/temporal-bounds.utils';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import { DataHealthIssue, DataHealthIssueCategory } from '../models/data-health.model';

export type DataHealthTranslations = ReturnType<I18nService['t']>['settings']['dataHealth'];

export function interpolateHealthTemplate(
  template: string,
  params: Record<string, string | number>
): string {
  let result = template;
  for (const [key, value] of Object.entries(params)) {
    result = result.replaceAll(`{${key}}`, String(value));
  }
  return result;
}

export function replaceIsoYearPrefix(rawDate: string, correctedYear: number): string {
  const paddedYear = String(correctedYear).padStart(4, '0');
  return `${paddedYear}${rawDate.slice(4)}`;
}

export function normalizeBookText(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function scoreBookCompleteness(book: Book): number {
  let score = 0;
  if (book.coverUrl?.trim()) score += 3;
  if (book.totalPages > 1) score += 2;
  if (normalizeIsbn(book.isbn ?? '')) score += 2;
  if (book.publicationYear) score += 1;
  if (book.publisher?.trim()) score += 1;
  if (book.series?.name?.trim()) score += 1;
  score += Math.min(0.99, Math.max(0, book.currentPage) / 10000);
  return score;
}

export function pickCanonicalSagaName(books: Book[], existingMetadataName?: string): string {
  const trimmedMeta = existingMetadataName?.trim();
  if (trimmedMeta) {
    return trimmedMeta;
  }

  const frequency = new Map<string, number>();
  for (const book of books) {
    const trimmed = book.series?.name?.trim();
    if (!trimmed) {
      continue;
    }
    frequency.set(trimmed, (frequency.get(trimmed) ?? 0) + 1);
  }

  let bestName = '';
  let bestCount = -1;
  for (const [name, count] of frequency.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestName = name;
    }
  }
  return bestName;
}

export function computeHealthScore(issues: DataHealthIssue[]): number {
  if (issues.length === 0) {
    return 100;
  }

  let penalty = 0;
  for (const issue of issues) {
    switch (issue.severity) {
      case 'high':
        penalty += 15;
        break;
      case 'medium':
        penalty += 8;
        break;
      case 'low':
        penalty += 4;
        break;
    }
  }

  return Math.max(0, Math.min(99, 100 - penalty));
}

export function collectBookIssues(
  books: Book[],
  t: DataHealthTranslations,
  issuesByCategory: Record<DataHealthIssueCategory, DataHealthIssue[]>
): void {
  const temporal = issuesByCategory['temporal-anomaly'];
  const progress = issuesByCategory['progress-mismatch'];

  for (const book of books) {
    if (typeof book.publicationYear === 'number' && !isValidPublicationYear(book.publicationYear)) {
      const suggestedYear = suggestCorrectedYear(book.publicationYear);
      temporal.push({
        id: `temporal-book-pubyear:${book.id}`,
        category: 'temporal-anomaly',
        severity: 'high',
        title: interpolateHealthTemplate(t.issues.pubYearAnomalyTitle, { title: book.title }),
        description: interpolateHealthTemplate(t.issues.pubYearAnomalyDescription, {
          year: book.publicationYear,
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: `${book.publicationYear} → ${suggestedYear}`,
        canAutoFix: true,
      });
    }

    const startYear = extractYearFromIsoPrefix(book.startDate);
    if (startYear !== null && !isValidReadingActivityYear(startYear)) {
      const suggestedYear = suggestCorrectedYear(startYear);
      temporal.push({
        id: `temporal-book-startdate:${book.id}`,
        category: 'temporal-anomaly',
        severity: 'high',
        title: interpolateHealthTemplate(t.issues.startDateAnomalyTitle, { title: book.title }),
        description: interpolateHealthTemplate(t.issues.startDateAnomalyDescription, {
          date: book.startDate ?? '',
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: `${startYear} → ${suggestedYear}`,
        canAutoFix: true,
      });
    }

    const endYear = extractYearFromIsoPrefix(book.endDate);
    if (endYear !== null && !isValidReadingActivityYear(endYear)) {
      const suggestedYear = suggestCorrectedYear(endYear);
      temporal.push({
        id: `temporal-book-enddate:${book.id}`,
        category: 'temporal-anomaly',
        severity: 'high',
        title: interpolateHealthTemplate(t.issues.endDateAnomalyTitle, { title: book.title }),
        description: interpolateHealthTemplate(t.issues.endDateAnomalyDescription, {
          date: book.endDate ?? '',
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: `${endYear} → ${suggestedYear}`,
        canAutoFix: true,
      });
    }

    if (book.startDate && book.endDate && book.endDate < book.startDate) {
      temporal.push({
        id: `temporal-book-inverted:${book.id}`,
        category: 'temporal-anomaly',
        severity: 'medium',
        title: interpolateHealthTemplate(t.issues.invertedDatesTitle, { title: book.title }),
        description: interpolateHealthTemplate(t.issues.invertedDatesDescription, {
          startDate: book.startDate,
          endDate: book.endDate,
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: `${book.startDate} ↔ ${book.endDate}`,
        canAutoFix: true,
      });
    }

    if (book.status === 'completed' && book.totalPages <= 1) {
      progress.push({
        id: `progress-completed-placeholder:${book.id}`,
        category: 'progress-mismatch',
        severity: 'low',
        title: interpolateHealthTemplate(t.issues.completedPlaceholderPagesTitle, {
          title: book.title,
        }),
        description: interpolateHealthTemplate(t.issues.completedPlaceholderPagesDescription, {
          totalPages: book.totalPages,
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: t.issues.manualFixHint,
        canAutoFix: false,
      });
    } else if (book.status === 'completed' && book.currentPage < book.totalPages) {
      progress.push({
        id: `progress-completed-pages:${book.id}`,
        category: 'progress-mismatch',
        severity: 'medium',
        title: interpolateHealthTemplate(t.issues.completedPagesMismatchTitle, {
          title: book.title,
        }),
        description: interpolateHealthTemplate(t.issues.completedPagesMismatchDescription, {
          currentPage: book.currentPage,
          totalPages: book.totalPages,
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: `${book.currentPage} → ${book.totalPages} p.`,
        canAutoFix: true,
      });
    }

    if (book.status === 'pending' && book.currentPage > 0) {
      progress.push({
        id: `progress-pending-progress:${book.id}`,
        category: 'progress-mismatch',
        severity: 'medium',
        title: interpolateHealthTemplate(t.issues.pendingWithProgressTitle, { title: book.title }),
        description: interpolateHealthTemplate(t.issues.pendingWithProgressDescription, {
          currentPage: book.currentPage,
        }),
        affectedBookIds: [book.id],
        suggestedValueLabel: 'pending → reading',
        canAutoFix: true,
      });
    }
  }
}

export function collectReadingLogIssues(
  logs: ReadingLog[],
  booksById: Map<string, Book>,
  t: DataHealthTranslations,
  temporalIssues: DataHealthIssue[]
): void {
  for (const log of logs) {
    const year = extractYearFromIsoPrefix(log.date);
    if (year !== null && !isValidReadingActivityYear(year)) {
      const suggestedYear = suggestCorrectedYear(year);
      const bookTitle = booksById.get(log.bookId)?.title ?? log.bookId;
      temporalIssues.push({
        id: `temporal-log-date:${log.id}`,
        category: 'temporal-anomaly',
        severity: 'high',
        title: interpolateHealthTemplate(t.issues.logDateAnomalyTitle, { title: bookTitle }),
        description: interpolateHealthTemplate(t.issues.logDateAnomalyDescription, {
          date: log.date,
        }),
        affectedBookIds: [log.bookId],
        affectedLogIds: [log.id],
        suggestedValueLabel: `${year} → ${suggestedYear}`,
        canAutoFix: true,
      });
    }
  }
}

export function collectDuplicateBookIssues(
  books: Book[],
  t: DataHealthTranslations,
  duplicateIssues: DataHealthIssue[]
): void {
  const byIsbn = new Map<string, Book[]>();
  const groupedBookIds = new Set<string>();

  for (const book of books) {
    const normalized = normalizeIsbn(book.isbn ?? '');
    if (!normalized) {
      continue;
    }
    const group = byIsbn.get(normalized);
    if (group) {
      group.push(book);
    } else {
      byIsbn.set(normalized, [book]);
    }
  }

  for (const [isbnKey, group] of byIsbn.entries()) {
    if (group.length < 2) {
      continue;
    }
    const sorted = [...group].sort((a, b) => scoreBookCompleteness(b) - scoreBookCompleteness(a));
    for (const b of sorted) {
      groupedBookIds.add(b.id);
    }
    duplicateIssues.push({
      id: `duplicate-book:isbn:${isbnKey}`,
      category: 'duplicate-book',
      severity: 'medium',
      title: interpolateHealthTemplate(t.issues.duplicateBookTitle, { title: sorted[0].title }),
      description: interpolateHealthTemplate(t.issues.duplicateBookDescription, {
        count: sorted.length,
        reason: `ISBN ${isbnKey}`,
      }),
      affectedBookIds: sorted.map((b) => b.id),
      suggestedValueLabel: sorted[0].title,
      canAutoFix: false,
    });
  }

  const byTitleAuthor = new Map<string, Book[]>();
  for (const book of books) {
    if (groupedBookIds.has(book.id)) {
      continue;
    }
    const titleKey = normalizeBookText(book.title);
    const authorKey = normalizeBookText(book.author);
    if (!titleKey) {
      continue;
    }
    const compositeKey = `${titleKey}::${authorKey}`;
    const group = byTitleAuthor.get(compositeKey);
    if (group) {
      group.push(book);
    } else {
      byTitleAuthor.set(compositeKey, [book]);
    }
  }

  for (const [compositeKey, group] of byTitleAuthor.entries()) {
    if (group.length < 2) {
      continue;
    }
    const sorted = [...group].sort((a, b) => scoreBookCompleteness(b) - scoreBookCompleteness(a));
    duplicateIssues.push({
      id: `duplicate-book:title:${compositeKey}`,
      category: 'duplicate-book',
      severity: 'medium',
      title: interpolateHealthTemplate(t.issues.duplicateBookTitle, { title: sorted[0].title }),
      description: interpolateHealthTemplate(t.issues.duplicateBookDescription, {
        count: sorted.length,
        reason: sorted[0].author || sorted[0].title,
      }),
      affectedBookIds: sorted.map((b) => b.id),
      suggestedValueLabel: sorted[0].title,
      canAutoFix: false,
    });
  }
}

export function collectFragmentedSagaIssues(
  books: Book[],
  metadataByKey: Map<string, { name: string }>,
  t: DataHealthTranslations,
  sagaIssues: DataHealthIssue[]
): void {
  const groupedBySaga = new Map<string, Book[]>();

  for (const book of books) {
    const rawName = book.series?.name?.trim();
    if (!rawName) {
      continue;
    }
    const key = normalizeSeriesKey(rawName);
    if (!key) {
      continue;
    }
    const group = groupedBySaga.get(key);
    if (group) {
      group.push(book);
    } else {
      groupedBySaga.set(key, [book]);
    }
  }

  for (const [normalizedKey, groupBooks] of groupedBySaga.entries()) {
    const distinctRawNames = new Set(groupBooks.map((b) => b.series?.name ?? ''));
    const canonicalName = pickCanonicalSagaName(groupBooks, metadataByKey.get(normalizedKey)?.name);

    if (distinctRawNames.size > 1 && canonicalName) {
      sagaIssues.push({
        id: `saga-fragmented-name:${normalizedKey}`,
        category: 'fragmented-saga',
        severity: 'low',
        title: interpolateHealthTemplate(t.issues.fragmentedSagaNameTitle, {
          saga: canonicalName,
        }),
        description: interpolateHealthTemplate(t.issues.fragmentedSagaNameDescription, {
          count: groupBooks.length,
        }),
        affectedBookIds: groupBooks.map((b) => b.id),
        suggestedValueLabel: canonicalName,
        canAutoFix: true,
      });
    }

    const missingVolumeBooks = groupBooks.filter(
      (b) =>
        typeof b.series?.volumeNumber !== 'number' ||
        !Number.isInteger(b.series.volumeNumber) ||
        b.series.volumeNumber <= 0
    );

    if (missingVolumeBooks.length > 0 && canonicalName) {
      sagaIssues.push({
        id: `saga-missing-volume:${normalizedKey}`,
        category: 'fragmented-saga',
        severity: 'low',
        title: interpolateHealthTemplate(t.issues.missingSagaVolumeTitle, {
          saga: canonicalName,
        }),
        description: interpolateHealthTemplate(t.issues.missingSagaVolumeDescription, {
          count: missingVolumeBooks.length,
        }),
        affectedBookIds: missingVolumeBooks.map((b) => b.id),
        suggestedValueLabel: t.issues.manualFixHint,
        canAutoFix: false,
      });
    }
  }
}

export interface OrphanAssetEntry {
  bookId: string;
  sizeBytes: number;
}

export interface OrphanAssetsSnapshot {
  ebookFiles: OrphanAssetEntry[];
  ebookMetadata: OrphanAssetEntry[];
  audiobookFiles?: OrphanAssetEntry[];
  audiobookMetadata?: OrphanAssetEntry[];
  bookCovers: OrphanAssetEntry[];
  tintCacheKeys: string[];
}

export const EMPTY_ORPHAN_ASSETS_SNAPSHOT: OrphanAssetsSnapshot = {
  ebookFiles: [],
  ebookMetadata: [],
  audiobookFiles: [],
  audiobookMetadata: [],
  bookCovers: [],
  tintCacheKeys: [],
};

const TINT_ENTRY_ESTIMATED_BYTES = 64;

export function formatHealthBytesLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function extractBookIdFromTintCacheKey(cacheKey: string): string {
  const separatorIdx = cacheKey.indexOf(':');
  return separatorIdx >= 0 ? cacheKey.slice(0, separatorIdx) : cacheKey;
}

export function collectOrphanAssetIssues(
  snapshot: OrphanAssetsSnapshot,
  validBookIds: ReadonlySet<string>,
  t: DataHealthTranslations,
  orphanIssues: DataHealthIssue[]
): void {
  const orphanEbookFiles = snapshot.ebookFiles.filter((entry) => !validBookIds.has(entry.bookId));
  const orphanEbookMetadata = snapshot.ebookMetadata.filter(
    (entry) => !validBookIds.has(entry.bookId)
  );
  const orphanAudiobookFiles = (snapshot.audiobookFiles ?? []).filter(
    (entry) => !validBookIds.has(entry.bookId)
  );
  const orphanAudiobookMetadata = (snapshot.audiobookMetadata ?? []).filter(
    (entry) => !validBookIds.has(entry.bookId)
  );
  const orphanCovers = snapshot.bookCovers.filter((entry) => !validBookIds.has(entry.bookId));
  const staleTintKeys = snapshot.tintCacheKeys.filter(
    (key) => !validBookIds.has(extractBookIdFromTintCacheKey(key))
  );

  const orphanAudiobookCount = orphanAudiobookFiles.length + orphanAudiobookMetadata.length;
  const totalOrphans =
    orphanEbookFiles.length +
    orphanEbookMetadata.length +
    orphanAudiobookCount +
    orphanCovers.length +
    staleTintKeys.length;
  if (totalOrphans === 0) {
    return;
  }

  const ebookBytesByBookId = new Map<string, number>();
  for (const entry of orphanEbookMetadata) {
    ebookBytesByBookId.set(entry.bookId, Math.max(0, entry.sizeBytes));
  }
  for (const entry of orphanEbookFiles) {
    const existing = ebookBytesByBookId.get(entry.bookId) ?? 0;
    ebookBytesByBookId.set(entry.bookId, Math.max(existing, Math.max(0, entry.sizeBytes)));
  }

  const audiobookTrackBytesByBookId = new Map<string, number>();
  for (const entry of orphanAudiobookFiles) {
    audiobookTrackBytesByBookId.set(
      entry.bookId,
      (audiobookTrackBytesByBookId.get(entry.bookId) ?? 0) + Math.max(0, entry.sizeBytes)
    );
  }
  const audiobookBytesByBookId = new Map<string, number>();
  for (const entry of orphanAudiobookMetadata) {
    audiobookBytesByBookId.set(entry.bookId, Math.max(0, entry.sizeBytes));
  }
  for (const [bookId, trackBytes] of audiobookTrackBytesByBookId.entries()) {
    const existing = audiobookBytesByBookId.get(bookId) ?? 0;
    audiobookBytesByBookId.set(bookId, Math.max(existing, trackBytes));
  }

  let reclaimedBytes = 0;
  for (const bytes of ebookBytesByBookId.values()) {
    reclaimedBytes += bytes;
  }
  for (const bytes of audiobookBytesByBookId.values()) {
    reclaimedBytes += bytes;
  }
  for (const entry of orphanCovers) {
    reclaimedBytes += Math.max(0, entry.sizeBytes);
  }
  reclaimedBytes += staleTintKeys.length * TINT_ENTRY_ESTIMATED_BYTES;

  const affectedBookIds = Array.from(
    new Set<string>([
      ...orphanEbookFiles.map((e) => e.bookId),
      ...orphanEbookMetadata.map((e) => e.bookId),
      ...orphanAudiobookFiles.map((e) => e.bookId),
      ...orphanAudiobookMetadata.map((e) => e.bookId),
      ...orphanCovers.map((e) => e.bookId),
      ...staleTintKeys.map((key) => extractBookIdFromTintCacheKey(key)),
    ])
  );

  const formattedSize = formatHealthBytesLabel(reclaimedBytes);

  orphanIssues.push({
    id: 'orphan-assets-cleanup',
    category: 'orphan-asset',
    severity: reclaimedBytes >= 1024 * 1024 ? 'medium' : 'low',
    title: interpolateHealthTemplate(t.issues.orphanAssetsTitle, { count: totalOrphans }),
    description: interpolateHealthTemplate(t.issues.orphanAssetsDescription, {
      ebooks: orphanEbookFiles.length,
      metadata: orphanEbookMetadata.length,
      audiobooks: orphanAudiobookCount,
      covers: orphanCovers.length,
      tints: staleTintKeys.length,
      size: formattedSize,
    }),
    affectedBookIds,
    suggestedValueLabel: interpolateHealthTemplate(t.issues.orphanAssetsSuggestedAction, {
      size: formattedSize,
    }),
    reclaimedBytes,
    canAutoFix: true,
  });
}

export function collectOrphanAnnotationIssues(
  annotations: readonly ReadingAnnotation[],
  validBookIds: ReadonlySet<string>,
  t: DataHealthTranslations,
  orphanIssues: DataHealthIssue[]
): void {
  const orphans = annotations.filter((item) => !validBookIds.has(item.bookId));
  if (orphans.length === 0) {
    return;
  }

  const reclaimedBytes = new TextEncoder().encode(JSON.stringify(orphans)).byteLength;
  const formattedSize = formatHealthBytesLabel(reclaimedBytes);
  const affectedBookIds = Array.from(new Set(orphans.map((item) => item.bookId)));

  orphanIssues.push({
    id: 'orphan-annotations-cleanup',
    category: 'orphan-asset',
    severity: 'low',
    title: interpolateHealthTemplate(t.issues.orphanAnnotationsTitle, { count: orphans.length }),
    description: interpolateHealthTemplate(t.issues.orphanAnnotationsDescription, {
      count: orphans.length,
      size: formattedSize,
    }),
    affectedBookIds,
    suggestedValueLabel: interpolateHealthTemplate(t.issues.orphanAnnotationsSuggestedAction, {
      count: orphans.length,
    }),
    reclaimedBytes,
    canAutoFix: true,
  });
}
