import { TabSyncService } from '@core/services/tab-sync.service';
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
import { SeriesService } from '@domain/series/services/series.service';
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
} from '../utils/data-health-analyzers.utils';
import {
  confirmAndFixDuplicateIssue,
  cleanupOrphans,
  HealthCleanupRefs,
} from '../utils/data-health-cleanup.utils';
import { persistRepairBatch, stageIssueFix } from '../utils/data-health-autofix.utils';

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
  private readonly tabSync = inject(TabSyncService);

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
      return confirmAndFixDuplicateIssue(
        {
          booksService: this.booksService,
          readingLogService: this.readingLogService,
          confirmDialogService: this.confirmDialogService,
          i18n: this.i18n,
        },
        issue
      );
    }

    if (issue.category === 'orphan-asset') {
      const annotations = issue.id === 'orphan-annotations-cleanup';
      return cleanupOrphans(this.cleanupRefs(), {
        assets: !annotations,
        annotations,
        reclaimedBytes: issue.reclaimedBytes ?? 0,
      });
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
      if (stageIssueFix(issue, now, repairedBooks, repairedLogs, dirtyBookIds, dirtyLogIds)) {
        fixedCount++;
      }
    }

    const updatedBooks = Array.from(dirtyBookIds)
      .map((id) => repairedBooks.get(id))
      .filter((book): book is Book => Boolean(book));
    const updatedLogs = Array.from(dirtyLogIds)
      .map((id) => repairedLogs.get(id))
      .filter((log): log is ReadingLog => Boolean(log));

    if (orphanIssuesToFix.length) {
      const assets = orphanIssuesToFix.some((issue) => issue.id !== 'orphan-annotations-cleanup');
      const annotations = orphanIssuesToFix.some(
        (issue) => issue.id === 'orphan-annotations-cleanup'
      );
      const reclaimedBytes = orphanIssuesToFix.reduce(
        (sum, issue) => sum + (issue.reclaimedBytes ?? 0),
        0
      );
      if (
        !(await cleanupOrphans(this.cleanupRefs(), {
          assets,
          annotations,
          reclaimedBytes,
          books: updatedBooks,
          logs: updatedLogs,
        }))
      )
        return 0;
      fixedCount += orphanIssuesToFix.length;
    } else {
      if (
        !(await persistRepairBatch(
          updatedBooks,
          updatedLogs,
          this.storageAdapter,
          this.booksService,
          this.readingLogService,
          this.tabSync
        ))
      )
        return 0;
      this.lastReclaimedBytes.set(0);
    }

    return fixedCount;
  }

  private cleanupRefs(): HealthCleanupRefs {
    return {
      booksService: this.booksService,
      readingAnnotationsService: this.readingAnnotationsService,
      storageAdapter: this.storageAdapter,
      ebookStorage: this.ebookStorage,
      audiobookStorage: this.audiobookStorage,
      coverBlobService: this.coverBlobService,
      coverColorService: this.coverColorService,
      orphanAssetsSnapshot: this.orphanAssetsSnapshot,
      lastReclaimedBytes: this.lastReclaimedBytes,
      refreshOrphanAssets: () => this.refreshOrphanAssets(),
      readingLogService: this.readingLogService,
      tabSync: this.tabSync,
    };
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

    if (!stageIssueFix(issue, now, repairedBooks, repairedLogs, dirtyBookIds, dirtyLogIds)) {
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
}
