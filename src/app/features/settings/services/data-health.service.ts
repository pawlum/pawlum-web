import { computed, inject, Injectable, signal } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { CoverBlobService } from '../../../core/services/cover-blob.service';
import { CoverColorService } from '../../../core/services/cover-color.service';
import { StorageAdapterService } from '../../../core/services/storage-adapter.service';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { BooksService } from '@domain/books/services/books.service';
import { EbookStorageService } from '@domain/books/services/ebook-storage.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import {
  extractYearFromIsoPrefix,
  suggestCorrectedYear,
} from '../../books/utils/temporal-bounds.utils';
import { SeriesService } from '@domain/series/services/series.service';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';
import {
  DataHealthIssue,
  DataHealthIssueCategory,
  DataHealthReport,
} from '../models/data-health.model';
import {
  collectBookIssues,
  collectDuplicateBookIssues,
  collectFragmentedSagaIssues,
  collectOrphanAnnotationIssues,
  collectOrphanAssetIssues,
  collectReadingLogIssues,
  computeHealthScore,
  EMPTY_ORPHAN_ASSETS_SNAPSHOT,
  interpolateHealthTemplate,
  OrphanAssetsSnapshot,
  replaceIsoYearPrefix,
} from '../utils/data-health-analyzers.utils';

@Injectable({ providedIn: 'root' })
export class DataHealthService {
  private readonly booksService = inject(BooksService);
  private readonly readingLogService = inject(ReadingLogService);
  private readonly readingAnnotationsService = inject(ReadingAnnotationsService);
  private readonly seriesService = inject(SeriesService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly storageAdapter = inject(StorageAdapterService);
  private readonly ebookStorage = inject(EbookStorageService);
  private readonly audiobookStorage = inject(AudiobookStorageService, { optional: true });
  private readonly coverBlobService = inject(CoverBlobService);
  private readonly coverColorService = inject(CoverColorService);
  private readonly i18n = inject(I18nService);

  private readonly orphanAssetsSnapshot = signal<OrphanAssetsSnapshot>(
    EMPTY_ORPHAN_ASSETS_SNAPSHOT
  );
  readonly lastReclaimedBytes = signal<number>(0);

  constructor() {
    void this.refreshOrphanAssets();
  }

  readonly report = computed<DataHealthReport>(() => {
    const books = this.booksService.books();
    const logs = this.readingLogService.readingLogs();
    const annotations = this.readingAnnotationsService.annotations();
    const seriesMetadata = this.seriesService.metadata();
    const t = this.i18n.t().settings.dataHealth;

    const booksById = new Map<string, Book>(books.map((book) => [book.id, book]));
    const metadataByKey = new Map(seriesMetadata.map((item) => [item.normalizedKey, item]));

    const issuesByCategory: Record<DataHealthIssueCategory, DataHealthIssue[]> = {
      'temporal-anomaly': [],
      'progress-mismatch': [],
      'duplicate-book': [],
      'fragmented-saga': [],
      'orphan-asset': [],
    };

    collectBookIssues(books, t, issuesByCategory);
    collectReadingLogIssues(logs, booksById, t, issuesByCategory['temporal-anomaly']);
    collectDuplicateBookIssues(books, t, issuesByCategory['duplicate-book']);
    collectFragmentedSagaIssues(books, metadataByKey, t, issuesByCategory['fragmented-saga']);
    collectOrphanAssetIssues(
      this.orphanAssetsSnapshot(),
      new Set(booksById.keys()),
      t,
      issuesByCategory['orphan-asset']
    );
    collectOrphanAnnotationIssues(
      annotations,
      new Set(booksById.keys()),
      t,
      issuesByCategory['orphan-asset']
    );

    const allIssues: DataHealthIssue[] = [
      ...issuesByCategory['temporal-anomaly'],
      ...issuesByCategory['progress-mismatch'],
      ...issuesByCategory['duplicate-book'],
      ...issuesByCategory['fragmented-saga'],
      ...issuesByCategory['orphan-asset'],
    ];

    const autoFixableCount = allIssues.filter((issue) => issue.canAutoFix).length;

    return {
      totalIssuesCount: allIssues.length,
      autoFixableCount,
      healthScorePercent: computeHealthScore(allIssues),
      issuesByCategory,
      allIssues,
    };
  });

  async refreshOrphanAssets(): Promise<void> {
    const [ebookFiles, ebookMetadata, audiobookFiles, audiobookMetadata, bookCovers] =
      await Promise.all([
        typeof this.storageAdapter.listEbookFileSizes === 'function'
          ? this.storageAdapter.listEbookFileSizes()
          : Promise.resolve([]),
        typeof this.storageAdapter.listEbookFileInfos === 'function'
          ? this.storageAdapter
              .listEbookFileInfos()
              .then((infos) =>
                infos.map((info) => ({ bookId: info.bookId, sizeBytes: info.sizeBytes }))
              )
          : Promise.resolve([]),
        typeof this.storageAdapter.listAudiobookFileSizes === 'function'
          ? this.storageAdapter.listAudiobookFileSizes()
          : Promise.resolve([]),
        typeof this.storageAdapter.listAudiobookMetadata === 'function'
          ? this.storageAdapter
              .listAudiobookMetadata()
              .then((items) =>
                items.map((item) => ({ bookId: item.bookId, sizeBytes: item.totalSizeBytes }))
              )
          : Promise.resolve([]),
        typeof this.storageAdapter.listBookCoverSizes === 'function'
          ? this.storageAdapter.listBookCoverSizes()
          : Promise.resolve([]),
      ]);
    const tintCacheKeys =
      typeof this.coverColorService.getCachedKeys === 'function'
        ? this.coverColorService.getCachedKeys()
        : [];

    this.orphanAssetsSnapshot.set({
      ebookFiles,
      ebookMetadata,
      audiobookFiles,
      audiobookMetadata,
      bookCovers,
      tintCacheKeys,
    });
  }

  async applyIssueFix(issueId: string): Promise<boolean> {
    const issue = this.report().allIssues.find((item) => item.id === issueId);
    if (!issue) {
      return false;
    }

    if (issue.category === 'duplicate-book') {
      return this.confirmAndFixDuplicateIssue(issue);
    }

    if (issue.category === 'orphan-asset') {
      if (issue.id === 'orphan-annotations-cleanup') {
        return this.cleanupOrphanAnnotations(issue.reclaimedBytes ?? 0);
      }
      return this.cleanupOrphanAssets(issue.reclaimedBytes ?? 0);
    }

    if (!issue.canAutoFix) {
      return false;
    }

    this.lastReclaimedBytes.set(0);
    return this.executeIssueFix(issue);
  }

  async applyAllAutoFixes(): Promise<number> {
    const autoFixable = this.report().allIssues.filter((issue) => issue.canAutoFix);
    if (autoFixable.length === 0) {
      return 0;
    }

    const t = this.i18n.t().settings.dataHealth;
    const confirmed = await this.confirmDialogService.confirm({
      title: interpolateHealthTemplate(t.confirmFixAllTitle, { count: autoFixable.length }),
      message: t.confirmFixAllMessage,
      confirmLabel: t.confirmFixAllAction,
      cancelLabel: t.cancelAction,
      severity: 'info',
    });

    if (!confirmed) {
      return 0;
    }

    const repairedBooks = new Map<string, Book>(
      this.booksService.books().map((book) => [book.id, book])
    );
    const repairedLogs = new Map<string, ReadingLog>(
      this.readingLogService.readingLogs().map((log) => [log.id, log])
    );
    const dirtyBookIds = new Set<string>();
    const dirtyLogIds = new Set<string>();
    const now = new Date().toISOString();
    let fixedCount = 0;
    const orphanIssuesToFix: DataHealthIssue[] = [];

    for (const issue of autoFixable) {
      if (issue.category === 'orphan-asset') {
        orphanIssuesToFix.push(issue);
        continue;
      }
      if (this.stageIssueFix(issue, now, repairedBooks, repairedLogs, dirtyBookIds, dirtyLogIds)) {
        fixedCount++;
      }
    }

    const updatedBooks = Array.from(dirtyBookIds)
      .map((id) => repairedBooks.get(id))
      .filter((book): book is Book => Boolean(book));
    const updatedLogs = Array.from(dirtyLogIds)
      .map((id) => repairedLogs.get(id))
      .filter((log): log is ReadingLog => Boolean(log));

    if (updatedBooks.length > 0) {
      const booksPersisted = await this.booksService.updateMany(updatedBooks);
      if (!booksPersisted) {
        return 0;
      }
    }

    if (updatedLogs.length > 0) {
      const logsPersisted = await this.readingLogService.updateMany(updatedLogs);
      if (!logsPersisted) {
        return 0;
      }
    }

    if (orphanIssuesToFix.length > 0) {
      let totalReclaimed = 0;
      for (const orphanIssue of orphanIssuesToFix) {
        const bytes = orphanIssue.reclaimedBytes ?? 0;
        const cleaned =
          orphanIssue.id === 'orphan-annotations-cleanup'
            ? await this.cleanupOrphanAnnotations(bytes)
            : await this.cleanupOrphanAssets(bytes);
        if (cleaned) {
          fixedCount++;
          totalReclaimed += bytes;
        }
      }
      this.lastReclaimedBytes.set(totalReclaimed);
    } else {
      this.lastReclaimedBytes.set(0);
    }

    return fixedCount;
  }

  private async cleanupOrphanAnnotations(expectedReclaimedBytes: number): Promise<boolean> {
    const validBookIds = new Set(this.booksService.books().map((book) => book.id));
    const orphanIds = this.readingAnnotationsService
      .annotations()
      .filter((item) => !validBookIds.has(item.bookId))
      .map((item) => item.id);

    if (orphanIds.length > 0 && typeof this.readingAnnotationsService.deleteMany === 'function') {
      await this.readingAnnotationsService.deleteMany(orphanIds);
    }
    this.lastReclaimedBytes.set(expectedReclaimedBytes);
    return true;
  }

  private async cleanupOrphanAssets(expectedReclaimedBytes: number): Promise<boolean> {
    const validBookIds = new Set(this.booksService.books().map((book) => book.id));
    const snapshot = this.orphanAssetsSnapshot();

    const orphanEbookIds = Array.from(
      new Set<string>([
        ...snapshot.ebookFiles
          .filter((entry) => !validBookIds.has(entry.bookId))
          .map((entry) => entry.bookId),
        ...snapshot.ebookMetadata
          .filter((entry) => !validBookIds.has(entry.bookId))
          .map((entry) => entry.bookId),
      ])
    );

    const orphanAudiobookIds = Array.from(
      new Set<string>([
        ...(snapshot.audiobookFiles ?? [])
          .filter((entry) => !validBookIds.has(entry.bookId))
          .map((entry) => entry.bookId),
        ...(snapshot.audiobookMetadata ?? [])
          .filter((entry) => !validBookIds.has(entry.bookId))
          .map((entry) => entry.bookId),
      ])
    );

    const orphanCoverIds = Array.from(
      new Set<string>(
        snapshot.bookCovers
          .filter((entry) => !validBookIds.has(entry.bookId))
          .map((entry) => entry.bookId)
      )
    );

    if (
      orphanEbookIds.length > 0 &&
      typeof this.storageAdapter.deleteManyEbookFiles === 'function'
    ) {
      await this.storageAdapter.deleteManyEbookFiles(orphanEbookIds);
    }
    if (typeof this.ebookStorage.cleanupOrphans === 'function') {
      await this.ebookStorage.cleanupOrphans(validBookIds);
    }
    if (
      orphanAudiobookIds.length > 0 &&
      typeof this.storageAdapter.deleteManyAudiobooks === 'function'
    ) {
      await this.storageAdapter.deleteManyAudiobooks(orphanAudiobookIds);
    }
    if (typeof this.audiobookStorage?.cleanupOrphans === 'function') {
      await this.audiobookStorage.cleanupOrphans(validBookIds);
    }
    if (orphanCoverIds.length > 0 && typeof this.coverBlobService.deleteManyCovers === 'function') {
      await this.coverBlobService.deleteManyCovers(orphanCoverIds);
    }
    if (typeof this.coverColorService.pruneOrphanKeys === 'function') {
      this.coverColorService.pruneOrphanKeys(validBookIds);
    }

    this.lastReclaimedBytes.set(expectedReclaimedBytes);
    await this.refreshOrphanAssets();
    return true;
  }

  private async confirmAndFixDuplicateIssue(issue: DataHealthIssue): Promise<boolean> {
    if (issue.affectedBookIds.length < 2) {
      return false;
    }

    const keeperId = issue.affectedBookIds[0];
    const duplicateIds = issue.affectedBookIds.slice(1);
    const keeper = this.booksService.books().find((b) => b.id === keeperId);
    if (!keeper) {
      return false;
    }

    const t = this.i18n.t().settings.dataHealth;
    const confirmed = await this.confirmDialogService.confirm({
      title: t.confirmDuplicateTitle,
      message: interpolateHealthTemplate(t.confirmDuplicateMessage, {
        keeper: keeper.title,
        count: duplicateIds.length,
      }),
      confirmLabel: t.confirmDuplicateAction,
      cancelLabel: t.cancelAction,
      severity: 'warning',
    });

    if (!confirmed) {
      return false;
    }

    const duplicateSet = new Set(duplicateIds);
    const migratedLogs = this.readingLogService
      .readingLogs()
      .filter((log) => duplicateSet.has(log.bookId))
      .map((log) => ({ ...log, bookId: keeperId }));

    if (migratedLogs.length > 0) {
      const migrated = await this.readingLogService.updateMany(migratedLogs);
      if (!migrated) {
        return false;
      }
    }

    await this.booksService.removeMany(duplicateIds);

    return true;
  }

  private async executeIssueFix(issue: DataHealthIssue): Promise<boolean> {
    const repairedBooks = new Map<string, Book>(
      this.booksService.books().map((book) => [book.id, book])
    );
    const repairedLogs = new Map<string, ReadingLog>(
      this.readingLogService.readingLogs().map((log) => [log.id, log])
    );
    const dirtyBookIds = new Set<string>();
    const dirtyLogIds = new Set<string>();
    const now = new Date().toISOString();

    if (!this.stageIssueFix(issue, now, repairedBooks, repairedLogs, dirtyBookIds, dirtyLogIds)) {
      return false;
    }

    const updatedBooks = Array.from(dirtyBookIds)
      .map((id) => repairedBooks.get(id))
      .filter((book): book is Book => Boolean(book));
    const updatedLogs = Array.from(dirtyLogIds)
      .map((id) => repairedLogs.get(id))
      .filter((log): log is ReadingLog => Boolean(log));

    if (
      updatedBooks.length > 1 ||
      (updatedBooks.length === 1 && issue.id.startsWith('saga-fragmented-name:'))
    ) {
      return this.booksService.updateMany(updatedBooks);
    }
    if (updatedBooks.length === 1 && updatedLogs.length === 0) {
      await this.booksService.update(updatedBooks[0].id, updatedBooks[0]);
      return true;
    }
    if (updatedLogs.length === 1) {
      await this.readingLogService.update(updatedLogs[0].id, updatedLogs[0]);
      return true;
    }
    if (updatedLogs.length > 1) {
      return this.readingLogService.updateMany(updatedLogs);
    }

    return false;
  }

  private stageIssueFix(
    issue: DataHealthIssue,
    now: string,
    repairedBooks: Map<string, Book>,
    repairedLogs: Map<string, ReadingLog>,
    dirtyBookIds: Set<string>,
    dirtyLogIds: Set<string>
  ): boolean {
    const colonIndex = issue.id.indexOf(':');
    if (colonIndex < 0) {
      return false;
    }

    const prefix = issue.id.slice(0, colonIndex);
    const targetKey = issue.id.slice(colonIndex + 1);

    switch (prefix) {
      case 'temporal-book-pubyear': {
        const book = repairedBooks.get(targetKey);
        if (!book || typeof book.publicationYear !== 'number') {
          return false;
        }
        const correctedYear = suggestCorrectedYear(book.publicationYear);
        repairedBooks.set(book.id, {
          ...book,
          publicationYear: correctedYear,
          updatedAt: now,
        });
        dirtyBookIds.add(book.id);
        return true;
      }

      case 'temporal-book-startdate': {
        const book = repairedBooks.get(targetKey);
        const year = extractYearFromIsoPrefix(book?.startDate);
        if (!book || !book.startDate || year === null) {
          return false;
        }
        const correctedYear = suggestCorrectedYear(year);
        repairedBooks.set(book.id, {
          ...book,
          startDate: replaceIsoYearPrefix(book.startDate, correctedYear),
          updatedAt: now,
        });
        dirtyBookIds.add(book.id);
        return true;
      }

      case 'temporal-book-enddate': {
        const book = repairedBooks.get(targetKey);
        const year = extractYearFromIsoPrefix(book?.endDate);
        if (!book || !book.endDate || year === null) {
          return false;
        }
        const correctedYear = suggestCorrectedYear(year);
        repairedBooks.set(book.id, {
          ...book,
          endDate: replaceIsoYearPrefix(book.endDate, correctedYear),
          updatedAt: now,
        });
        dirtyBookIds.add(book.id);
        return true;
      }

      case 'temporal-book-inverted': {
        const book = repairedBooks.get(targetKey);
        if (!book || !book.startDate || !book.endDate) {
          return false;
        }
        repairedBooks.set(book.id, {
          ...book,
          startDate: book.endDate,
          endDate: book.startDate,
          updatedAt: now,
        });
        dirtyBookIds.add(book.id);
        return true;
      }

      case 'temporal-log-date': {
        const log = repairedLogs.get(targetKey);
        const year = extractYearFromIsoPrefix(log?.date);
        if (!log || year === null) {
          return false;
        }
        const correctedYear = suggestCorrectedYear(year);
        repairedLogs.set(log.id, {
          ...log,
          date: replaceIsoYearPrefix(log.date, correctedYear),
        });
        dirtyLogIds.add(log.id);
        return true;
      }

      case 'progress-completed-pages': {
        const book = repairedBooks.get(targetKey);
        if (!book) {
          return false;
        }
        repairedBooks.set(book.id, {
          ...book,
          currentPage: book.totalPages,
          updatedAt: now,
        });
        dirtyBookIds.add(book.id);
        return true;
      }

      case 'progress-pending-progress': {
        const book = repairedBooks.get(targetKey);
        if (!book) {
          return false;
        }
        repairedBooks.set(book.id, {
          ...book,
          status: 'reading',
          updatedAt: now,
        });
        dirtyBookIds.add(book.id);
        return true;
      }

      case 'saga-fragmented-name': {
        const canonicalName = issue.suggestedValueLabel?.trim();
        if (!canonicalName) {
          return false;
        }
        let changed = false;
        for (const [id, book] of repairedBooks.entries()) {
          if (
            book.series?.name &&
            normalizeSeriesKey(book.series.name) === targetKey &&
            book.series.name !== canonicalName
          ) {
            repairedBooks.set(id, {
              ...book,
              series: {
                ...book.series,
                name: canonicalName,
              },
              updatedAt: now,
            });
            dirtyBookIds.add(id);
            changed = true;
          }
        }
        return changed;
      }

      default:
        return false;
    }
  }
}
