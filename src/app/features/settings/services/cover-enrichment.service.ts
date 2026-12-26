import { Injectable, computed, inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { BackgroundTaskHandle } from '@core/models/background-task.model';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { formatTaskTemplate } from '@core/utils/background-task-format.utils';
import { AppPreferencesService } from '../../../core/services/app-preferences.service';
import { Book } from '@domain/books/models/book.model';
import { BookMetadataCandidate } from '../../books/models/book-metadata.model';
import { BookMetadataService } from '../../books/services/book-metadata.service';
import { BooksService } from '@domain/books/services/books.service';
import { ImageOptimizerService } from '../../books/services/image-optimizer.service';
import { isValidIsbn, normalizeIsbn } from '../../books/utils/isbn.utils';
import {
  CoverEnrichmentFailureReason,
  CoverEnrichmentMode,
  CoverEnrichmentState,
  CoverEnrichmentUpdatedField,
  IntegralEnrichmentOptions,
  MissingCoverSummary,
} from '../models/cover-enrichment.model';
import {
  appendUpdatedEnrichmentItem,
  BookEnrichmentDeps,
  computeMissingCoverSummary,
  createInitialEnrichmentState,
  createSkippedEnrichmentItem,
  evaluateIntegralBookEnrichment,
  evaluateIsbnBookEnrichment,
  evaluateStrictTitleAuthorEnrichment,
  filterBooksMissingFields,
  SingleBookEnrichmentOutcome,
} from '../utils/cover-enrichment-merge.utils';
import {
  applyAssistantCandidateToBook,
  createAssistantQueue,
  resolveAssistantQueueStep,
} from '../utils/cover-visual-assistant.utils';

export { bookNeedsMoreFields, mergeCandidateIntoBook } from '../utils/cover-enrichment-merge.utils';

const ISBN_BATCH_SIZE = 20;
const DOWNLOAD_CONCURRENCY = 2;
const PERSISTENCE_BATCH_SIZE = 5;
const REQUEST_PACING_MS = 250;

@Injectable({
  providedIn: 'root',
})
export class CoverEnrichmentService {
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly backgroundTasks = inject(BackgroundTaskService);
  private readonly i18n = inject(I18nService);
  private readonly booksService = inject(BooksService);
  private readonly bookMetadataService = inject(BookMetadataService);
  private readonly imageOptimizer = inject(ImageOptimizerService);

  private pauseResolvers: Array<() => void> = [];
  private cancelRequested = false;
  private activeTaskHandle: BackgroundTaskHandle | null = null;

  readonly missingCoverSummary = computed<MissingCoverSummary>(() =>
    computeMissingCoverSummary(this.booksService.books())
  );

  readonly state = signal<CoverEnrichmentState>(createInitialEnrichmentState());
  readonly isBusy = computed(
    () => this.state().status === 'running' || this.state().status === 'paused'
  );

  readonly assistantActive = signal<boolean>(false);
  readonly assistantQueue = signal<Book[]>([]);
  readonly assistantCurrentIndex = signal<number>(0);
  readonly assistantCandidates = signal<BookMetadataCandidate[]>([]);
  readonly assistantNotFoundBooks = signal<Book[]>([]);
  readonly assistantLoading = signal<boolean>(false);
  readonly assistantCurrentBook = computed<Book | null>(
    () => this.assistantQueue()[this.assistantCurrentIndex()] ?? null
  );

  private get optimizeRemoteUrlDetailedFn():
    BookEnrichmentDeps['optimizeRemoteUrlDetailed'] | undefined {
    return typeof this.imageOptimizer.optimizeRemoteUrlDetailed === 'function'
      ? (url, opts) => this.imageOptimizer.optimizeRemoteUrlDetailed(url, opts)
      : undefined;
  }

  private get enrichmentDeps(): BookEnrichmentDeps {
    return {
      lookupByIsbn: (isbn) => this.bookMetadataService.lookupByIsbn(isbn),
      searchByQuery: (query, hints) => this.bookMetadataService.searchByQuery(query, hints),
      verifyStrictTitleAuthorCandidate: (book, candidates) =>
        this.bookMetadataService.verifyStrictTitleAuthorCandidate(book, [...candidates]),
      optimizeRemoteUrl: (url, opts) => this.imageOptimizer.optimizeRemoteUrl(url, opts),
      optimizeRemoteUrlDetailed: this.optimizeRemoteUrlDetailedFn,
      enrichCandidateOnApply: (candidate) =>
        this.bookMetadataService.enrichCandidateOnApply(candidate),
    };
  }

  async runStrictIsbnEnrichment(): Promise<void> {
    if (this.appPreferences.offlineMode() || this.isQueueActive()) return;

    const targets = this.missingCoverSummary().booksWithIsbn;
    this.beginQueue('isbn-strict', targets.length);
    if (targets.length === 0) {
      this.state.update((current) => ({ ...current, status: 'completed' }));
      return;
    }

    const pendingUpdates: Book[] = [];
    try {
      for (let offset = 0; offset < targets.length; offset += ISBN_BATCH_SIZE) {
        if (!(await this.waitIfPausedOrCancelled(pendingUpdates))) break;

        const chunk = targets.slice(offset, offset + ISBN_BATCH_SIZE);
        const batchCandidates = await this.lookupIsbnBatchSafe(chunk);

        await this.processChunkWithConcurrency(chunk, async (book) => {
          if (!(await this.waitIfPausedOrCancelled(pendingUpdates))) return;
          const canonicalIsbn = normalizeIsbn(book.isbn ?? '') ?? '';
          const batchCandidate = canonicalIsbn
            ? (batchCandidates.get(canonicalIsbn) ?? null)
            : null;
          const outcome = await evaluateIsbnBookEnrichment(
            book,
            batchCandidate,
            this.enrichmentDeps
          );
          await this.applyEnrichmentOutcome(book, outcome, pendingUpdates);
        });

        if (offset + ISBN_BATCH_SIZE < targets.length && !this.cancelRequested) {
          await this.delay(REQUEST_PACING_MS);
        }
      }
    } catch (error: unknown) {
      this.failActiveTask(error, () => this.runStrictIsbnEnrichment());
      throw error;
    } finally {
      await this.flushPendingUpdates(pendingUpdates);
      this.finishQueue();
    }
  }

  async runStrictTitleAuthorEnrichment(): Promise<void> {
    if (this.appPreferences.offlineMode() || this.isQueueActive()) return;

    const targets = this.booksService.books().filter((book) => !book.coverUrl?.trim());
    this.beginQueue('title-author-strict', targets.length);
    if (targets.length === 0) {
      this.state.update((current) => ({ ...current, status: 'completed' }));
      return;
    }

    const pendingUpdates: Book[] = [];
    try {
      for (let index = 0; index < targets.length; index++) {
        if (index > 0) await this.delay(REQUEST_PACING_MS);
        if (!(await this.waitIfPausedOrCancelled(pendingUpdates))) break;
        const outcome = await evaluateStrictTitleAuthorEnrichment(
          targets[index],
          this.enrichmentDeps
        );
        await this.applyEnrichmentOutcome(targets[index], outcome, pendingUpdates);
      }
    } catch (error: unknown) {
      this.failActiveTask(error, () => this.runStrictTitleAuthorEnrichment());
      throw error;
    } finally {
      await this.flushPendingUpdates(pendingUpdates);
      this.finishQueue();
    }
  }

  async runIntegralEnrichment(
    targetBooksOrOptions?: readonly Book[] | IntegralEnrichmentOptions
  ): Promise<void> {
    if (this.appPreferences.offlineMode() || this.isQueueActive()) return;

    const options: IntegralEnrichmentOptions = Array.isArray(targetBooksOrOptions)
      ? { targetBooks: targetBooksOrOptions }
      : ((targetBooksOrOptions as IntegralEnrichmentOptions | undefined) ?? {});

    const targets = options.targetFields?.length
      ? filterBooksMissingFields(
          options.targetBooks ?? this.booksService.books(),
          options.targetFields
        )
      : options.targetBooks
        ? [...options.targetBooks]
        : this.missingCoverSummary().incompleteBooks;
    this.beginQueue('integral-auto', targets.length);
    if (targets.length === 0) {
      this.state.update((current) => ({ ...current, status: 'completed' }));
      return;
    }

    const pendingUpdates: Book[] = [];
    try {
      for (let offset = 0; offset < targets.length; offset += ISBN_BATCH_SIZE) {
        if (!(await this.waitIfPausedOrCancelled(pendingUpdates))) break;

        const chunk = targets.slice(offset, offset + ISBN_BATCH_SIZE);
        const booksWithValidIsbn = chunk.filter((book) =>
          Boolean(book.isbn && isValidIsbn(book.isbn))
        );
        const batchCandidates =
          booksWithValidIsbn.length > 0
            ? await this.lookupIsbnBatchSafe(booksWithValidIsbn)
            : new Map<string, BookMetadataCandidate>();

        await this.processChunkWithConcurrency(chunk, async (book) => {
          if (!(await this.waitIfPausedOrCancelled(pendingUpdates))) return;
          const canonicalIsbn =
            book.isbn && isValidIsbn(book.isbn) ? (normalizeIsbn(book.isbn) ?? '') : '';
          const batchCandidate = canonicalIsbn
            ? (batchCandidates.get(canonicalIsbn) ?? null)
            : null;
          const outcome = await evaluateIntegralBookEnrichment(
            book,
            batchCandidate,
            this.enrichmentDeps
          );
          await this.applyEnrichmentOutcome(book, outcome, pendingUpdates);
        });

        if (offset + ISBN_BATCH_SIZE < targets.length && !this.cancelRequested) {
          await this.delay(REQUEST_PACING_MS);
        }
      }
    } catch (error: unknown) {
      this.failActiveTask(error, () => this.runIntegralEnrichment(targetBooksOrOptions));
      throw error;
    } finally {
      await this.flushPendingUpdates(pendingUpdates);
      this.finishQueue();
    }
  }

  pause(): void {
    if (this.state().status !== 'running') return;
    this.state.update((current) => ({ ...current, status: 'paused' }));
  }

  resume(): void {
    if (this.state().status !== 'paused') return;
    this.state.update((current) => ({ ...current, status: 'running' }));
    this.resolvePauseGate();
  }

  cancel(): void {
    const status = this.state().status;
    if (status !== 'running' && status !== 'paused') return;
    this.cancelRequested = true;
    this.state.update((current) => ({ ...current, status: 'cancelled' }));
    this.resolvePauseGate();
    this.cancelActiveTask();
  }

  resetReport(): void {
    if (this.isQueueActive()) this.cancel();
    this.state.set(createInitialEnrichmentState());
  }

  async startVisualAssistant(books?: readonly Book[]): Promise<void> {
    if (this.appPreferences.offlineMode()) return;
    const queue = createAssistantQueue(books ?? this.booksService.books());
    this.assistantQueue.set(queue);
    this.assistantCurrentIndex.set(0);
    this.assistantCandidates.set([]);
    this.assistantNotFoundBooks.set([]);
    this.assistantActive.set(true);

    if (queue.length === 0) {
      this.assistantLoading.set(false);
      return;
    }

    await this.loadAssistantCandidatesForCurrentBook();
  }

  async selectAssistantCover(candidate: BookMetadataCandidate): Promise<boolean> {
    const currentBook = this.assistantCurrentBook();
    if (!currentBook || !candidate.coverUrl?.trim()) return false;

    this.assistantLoading.set(true);
    try {
      const applied = await applyAssistantCandidateToBook(currentBook, candidate, {
        optimizeRemoteUrl: (url, opts) => this.imageOptimizer.optimizeRemoteUrl(url, opts),
        optimizeRemoteUrlDetailed: this.optimizeRemoteUrlDetailedFn,
        updateBook: async (bookId, updatedBook) => {
          await this.booksService.update(bookId, updatedBook);
        },
      });
      if (!applied) return false;
      await this.advanceAssistantQueue();
      return true;
    } finally {
      if (this.assistantActive()) this.assistantLoading.set(false);
    }
  }

  async skipAssistantBook(): Promise<void> {
    await this.advanceAssistantQueue();
  }

  closeVisualAssistant(): void {
    this.assistantActive.set(false);
    this.assistantQueue.set([]);
    this.assistantCurrentIndex.set(0);
    this.assistantCandidates.set([]);
    this.assistantNotFoundBooks.set([]);
    this.assistantLoading.set(false);
  }

  private async applyEnrichmentOutcome(
    book: Book,
    outcome: SingleBookEnrichmentOutcome,
    pendingUpdates: Book[]
  ): Promise<void> {
    if (outcome.type === 'updated') {
      await this.stageUpdatedBook(
        outcome.updatedBook,
        outcome.coverChanged,
        outcome.metadataChanged,
        outcome.updatedFields,
        pendingUpdates
      );
      return;
    }
    if (outcome.metadataUpdate) {
      await this.stageMetadataOnlyUpdate(
        outcome.metadataUpdate.updatedBook,
        outcome.metadataUpdate.updatedFields,
        pendingUpdates
      );
    }
    this.recordSkipped(book, outcome.reason);
  }

  private isQueueActive(): boolean {
    const status = this.state().status;
    return status === 'running' || status === 'paused';
  }

  private beginQueue(mode: CoverEnrichmentMode, totalCount: number): void {
    this.cancelRequested = false;
    this.resolvePauseGate();
    this.state.set({ ...createInitialEnrichmentState(), status: 'running', mode, totalCount });
    this.activeTaskHandle = null;
    if (totalCount > 0) {
      const p = this.i18n.t().backgroundTasks.pipelines;
      const title =
        mode === 'isbn-strict'
          ? p.enrichmentIsbnTitle
          : mode === 'title-author-strict'
            ? p.enrichmentStrictTitle
            : p.enrichmentIntegralTitle;
      this.activeTaskHandle = this.backgroundTasks.startTask({
        category: 'enrichment',
        title,
        subtitle: `0/${totalCount}`,
        progress: 0,
        onCancel: () => this.cancel(),
      });
    }
  }

  private finishQueue(): void {
    this.resolvePauseGate();
    const finalStatus = this.cancelRequested ? 'cancelled' : 'completed';
    this.state.update((current) => ({ ...current, status: finalStatus }));
    if (this.cancelRequested) {
      this.cancelActiveTask();
      return;
    }
    const handle = this.activeTaskHandle;
    if (!handle) return;
    this.activeTaskHandle = null;
    const s = this.state();
    const p = this.i18n.t().backgroundTasks.pipelines;
    handle.update({ title: p.enrichmentDoneTitle });
    handle.complete({
      subtitle: formatTaskTemplate(p.enrichmentSummaryTemplate, {
        updated: s.updatedItems.length,
        processed: s.processedCount,
        total: s.totalCount,
      }),
    });
  }

  private cancelActiveTask(): void {
    const handle = this.activeTaskHandle;
    if (!handle) return;
    this.activeTaskHandle = null;
    const s = this.state();
    const p = this.i18n.t().backgroundTasks.pipelines;
    handle.cancel(
      formatTaskTemplate(p.enrichmentCancelledSubtitle, {
        processed: s.processedCount,
        total: s.totalCount,
      })
    );
  }

  private failActiveTask(error: unknown, onRetry: () => void | Promise<void>): void {
    const handle = this.activeTaskHandle;
    if (!handle) return;
    this.activeTaskHandle = null;
    const p = this.i18n.t().backgroundTasks.pipelines;
    const message =
      error instanceof Error && error.message ? error.message : p.enrichmentFailedFallback;
    handle.fail(message, { onRetry });
  }

  private syncTaskProgress(): void {
    const handle = this.activeTaskHandle;
    if (!handle) return;
    const s = this.state();
    const progress = s.totalCount > 0 ? Math.round((s.processedCount / s.totalCount) * 100) : null;
    handle.update({ progress, subtitle: `${s.processedCount}/${s.totalCount}` });
  }

  private resolvePauseGate(): void {
    const resolvers = this.pauseResolvers.splice(0, this.pauseResolvers.length);
    for (const resolve of resolvers) resolve();
  }

  private async waitIfPausedOrCancelled(pendingUpdates: Book[]): Promise<boolean> {
    if (this.cancelRequested) return false;
    if (this.state().status === 'paused') {
      await this.flushPendingUpdates(pendingUpdates);
      await new Promise<void>((resolve) => {
        this.pauseResolvers.push(resolve);
      });
    }
    return !this.cancelRequested;
  }

  private async lookupIsbnBatchSafe(
    chunk: readonly Book[]
  ): Promise<Map<string, BookMetadataCandidate>> {
    const rawIsbns = chunk.map((book) => book.isbn ?? '').filter((isbn) => Boolean(isbn.trim()));
    try {
      return await this.bookMetadataService.lookupBatchByIsbns(rawIsbns);
    } catch {
      return new Map<string, BookMetadataCandidate>();
    }
  }

  private async processChunkWithConcurrency<T>(
    items: readonly T[],
    worker: (item: T) => Promise<void>
  ): Promise<void> {
    let cursor = 0;
    const workerCount = Math.min(DOWNLOAD_CONCURRENCY, items.length);
    const workers = Array.from({ length: workerCount }, async () => {
      while (cursor < items.length && !this.cancelRequested) {
        await worker(items[cursor++]);
      }
    });
    await Promise.all(workers);
  }

  private incrementFieldCounts(
    currentCounts: Partial<Record<CoverEnrichmentUpdatedField, number>> | undefined,
    updatedFields: readonly CoverEnrichmentUpdatedField[]
  ): Partial<Record<CoverEnrichmentUpdatedField, number>> {
    const nextCounts: Partial<Record<CoverEnrichmentUpdatedField, number>> = {
      ...(currentCounts ?? {}),
    };
    for (const field of updatedFields) {
      nextCounts[field] = (nextCounts[field] ?? 0) + 1;
    }
    return nextCounts;
  }

  private async stageMetadataOnlyUpdate(
    updatedBook: Book,
    updatedFields: CoverEnrichmentUpdatedField[],
    pendingUpdates: Book[]
  ): Promise<void> {
    pendingUpdates.push(updatedBook);
    this.state.update((current) => ({
      ...current,
      metadataUpdatedCount: current.metadataUpdatedCount + 1,
      fieldCounts: this.incrementFieldCounts(current.fieldCounts, updatedFields),
      updatedItems: appendUpdatedEnrichmentItem(current.updatedItems, updatedBook, updatedFields),
    }));
    if (pendingUpdates.length >= PERSISTENCE_BATCH_SIZE)
      await this.flushPendingUpdates(pendingUpdates);
  }

  private async stageUpdatedBook(
    updatedBook: Book,
    coverChanged: boolean,
    metadataChanged: boolean,
    updatedFields: CoverEnrichmentUpdatedField[],
    pendingUpdates: Book[]
  ): Promise<void> {
    pendingUpdates.push(updatedBook);
    this.state.update((current) => ({
      ...current,
      processedCount: current.processedCount + 1,
      downloadedCount: current.downloadedCount + (coverChanged ? 1 : 0),
      metadataUpdatedCount: current.metadataUpdatedCount + (metadataChanged ? 1 : 0),
      fieldCounts: this.incrementFieldCounts(current.fieldCounts, updatedFields),
      updatedItems: appendUpdatedEnrichmentItem(current.updatedItems, updatedBook, updatedFields),
    }));
    this.syncTaskProgress();
    if (pendingUpdates.length >= PERSISTENCE_BATCH_SIZE)
      await this.flushPendingUpdates(pendingUpdates);
  }

  private recordSkipped(book: Book, reason: CoverEnrichmentFailureReason): void {
    const item = createSkippedEnrichmentItem(book, reason);
    this.state.update((current) => ({
      ...current,
      processedCount: current.processedCount + 1,
      skippedItems: [...current.skippedItems, item],
    }));
    this.syncTaskProgress();
  }

  private async flushPendingUpdates(pendingUpdates: Book[]): Promise<void> {
    if (pendingUpdates.length === 0) return;
    await this.booksService.updateMany(pendingUpdates.splice(0, pendingUpdates.length));
  }

  private async loadAssistantCandidatesForCurrentBook(): Promise<void> {
    this.assistantLoading.set(true);
    try {
      const outcome = await resolveAssistantQueueStep(
        () => this.assistantCurrentBook(),
        () => this.assistantActive(),
        (book) => this.assistantNotFoundBooks.update((list) => [...list, book]),
        () => this.assistantCurrentIndex.set(this.assistantCurrentIndex() + 1),
        {
          optimizeRemoteUrl: (url, opts) => this.imageOptimizer.optimizeRemoteUrl(url, opts),
          optimizeRemoteUrlDetailed: this.optimizeRemoteUrlDetailedFn,
          searchByQuery: (q, hints) => this.bookMetadataService.searchByQuery(q, hints),
          updateBook: async (bookId, updatedBook) => {
            await this.booksService.update(bookId, updatedBook);
          },
        }
      );

      if (outcome.type === 'exhausted') {
        this.assistantCandidates.set([]);
        if (this.assistantNotFoundBooks().length === 0) this.closeVisualAssistant();
      } else if (outcome.type === 'candidates') {
        this.assistantCandidates.set(outcome.candidates);
      }
    } finally {
      if (this.assistantActive()) this.assistantLoading.set(false);
    }
  }

  private async advanceAssistantQueue(): Promise<void> {
    const nextIndex = this.assistantCurrentIndex() + 1;
    this.assistantCurrentIndex.set(nextIndex);
    if (nextIndex >= this.assistantQueue().length) {
      this.assistantCandidates.set([]);
      if (this.assistantNotFoundBooks().length === 0) this.closeVisualAssistant();
      return;
    }
    await this.loadAssistantCandidatesForCurrentBook();
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
