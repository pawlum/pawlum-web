import { Injectable, computed, inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { AppPreferencesService } from '../../../core/services/app-preferences.service';
import { Book } from '@domain/books/models/book.model';
import { BookMetadataCandidate } from '../../books/models/book-metadata.model';
import { BookMetadataService } from '../../books/services/book-metadata.service';
import { BooksService } from '@domain/books/services/books.service';
import { ImageOptimizerService } from '../../books/services/image-optimizer.service';
import {
  CoverEnrichmentMode,
  CoverEnrichmentState,
  IntegralEnrichmentOptions,
  MissingCoverSummary,
} from '../models/cover-enrichment.model';
import {
  BookEnrichmentDeps,
  computeMissingCoverSummary,
  createInitialEnrichmentState,
} from '../utils/cover-enrichment-merge.utils';
import {
  lookupIsbnBatchSafe,
  processChunkWithConcurrency,
} from '../utils/cover-enrichment-batch.utils';
import { applyEnrichmentOutcome } from '../utils/cover-enrichment-outcome.utils';
import { CoverEnrichmentTaskBridge } from '../utils/cover-enrichment-task-bridge.utils';
import {
  EnrichmentRunnerContext,
  runIntegralEnrichment,
  runStrictIsbnEnrichment,
  runStrictTitleAuthorEnrichment,
} from '../utils/cover-enrichment-runner.utils';
import {
  applyAssistantCandidateToBook,
  createAssistantQueue,
  resolveAssistantQueueStep,
} from '../utils/cover-visual-assistant.utils';

export { bookNeedsMoreFields, mergeCandidateIntoBook } from '../utils/cover-enrichment-merge.utils';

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

  readonly missingCoverSummary = computed<MissingCoverSummary>(() =>
    computeMissingCoverSummary(this.booksService.books())
  );

  readonly state = signal<CoverEnrichmentState>(createInitialEnrichmentState());
  private readonly taskBridge = new CoverEnrichmentTaskBridge(
    this.state,
    this.i18n,
    this.backgroundTasks,
    () => this.cancel()
  );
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
    await runStrictIsbnEnrichment(this.runnerContext());
  }

  async runStrictTitleAuthorEnrichment(): Promise<void> {
    await runStrictTitleAuthorEnrichment(this.runnerContext());
  }

  async runIntegralEnrichment(
    options?: readonly Book[] | IntegralEnrichmentOptions
  ): Promise<void> {
    await runIntegralEnrichment(this.runnerContext(), options);
  }

  private runnerContext(): EnrichmentRunnerContext {
    const getDeps = () => this.enrichmentDeps;
    const isCancelled = () => this.cancelRequested;
    return {
      appPreferences: this.appPreferences,
      booksService: this.booksService,
      missingCoverSummary: this.missingCoverSummary,
      state: this.state,
      get enrichmentDeps() {
        return getDeps();
      },
      get cancelRequested() {
        return isCancelled();
      },
      isQueueActive: () => this.isQueueActive(),
      beginQueue: (mode, total) => this.beginQueue(mode, total),
      waitIfPausedOrCancelled: (pending) => this.waitIfPausedOrCancelled(pending),
      lookupIsbnBatchSafe: (chunk) =>
        lookupIsbnBatchSafe(chunk, (isbns) => this.bookMetadataService.lookupBatchByIsbns(isbns)),
      processChunkWithConcurrency: (items, worker) =>
        processChunkWithConcurrency(items, worker, () => this.cancelRequested),
      applyEnrichmentOutcome: (book, outcome, pending) =>
        applyEnrichmentOutcome(
          book,
          outcome,
          pending,
          this.state,
          () => this.syncTaskProgress(),
          (items) => this.flushPendingUpdates(items)
        ),
      delay: (ms) => this.delay(ms),
      failActiveTask: (error, retry) => this.failActiveTask(error, retry),
      flushPendingUpdates: (pending) => this.flushPendingUpdates(pending),
      finishQueue: () => this.finishQueue(),
      runStrictIsbnEnrichment: () => this.runStrictIsbnEnrichment(),
      runStrictTitleAuthorEnrichment: () => this.runStrictTitleAuthorEnrichment(),
      runIntegralEnrichment: (options) => this.runIntegralEnrichment(options),
    };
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

  private isQueueActive(): boolean {
    const status = this.state().status;
    return status === 'running' || status === 'paused';
  }

  private beginQueue(mode: CoverEnrichmentMode, totalCount: number): void {
    this.cancelRequested = false;
    this.resolvePauseGate();
    this.state.set({ ...createInitialEnrichmentState(), status: 'running', mode, totalCount });
    this.taskBridge.beginQueue(mode, totalCount);
  }

  private finishQueue(): void {
    this.resolvePauseGate();
    const finalStatus = this.cancelRequested ? 'cancelled' : 'completed';
    this.state.update((current) => ({ ...current, status: finalStatus }));
    this.taskBridge.finishQueue(this.cancelRequested);
  }

  private cancelActiveTask(): void {
    this.taskBridge.cancelActiveTask();
  }
  private failActiveTask(error: unknown, retry: () => void | Promise<void>): void {
    this.taskBridge.failActiveTask(error, retry);
  }
  private syncTaskProgress(): void {
    this.taskBridge.syncTaskProgress();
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
