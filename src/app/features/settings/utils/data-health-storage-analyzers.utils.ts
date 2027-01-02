import { Book } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import { DataHealthIssue } from '../models/data-health.model';
import {
  interpolateHealthTemplate,
  pickCanonicalSagaName,
  type DataHealthTranslations,
} from './data-health-common.utils';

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
