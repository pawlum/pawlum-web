import { DestroyRef, Injectable, effect, inject } from '@angular/core';
import { Book } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { I18nService } from '@core/i18n/i18n.service';
import { MetadataAutoSyncFrequency } from '@core/models/app-preferences.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { NetworkStatusService } from '@core/services/network-status.service';
import { formatTaskTemplate } from '@core/utils/background-task-format.utils';
import { BookMetadataService } from '../../books/services/book-metadata.service';
import { ImageOptimizerService } from '../../books/services/image-optimizer.service';
import {
  BookEnrichmentDeps,
  evaluateIntegralBookEnrichment,
} from '../utils/cover-enrichment-merge.utils';
import { CoverEnrichmentService } from './cover-enrichment.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const AUTO_SYNC_INTERVAL_MS: Record<Exclude<MetadataAutoSyncFrequency, 'off'>, number> = {
  daily: DAY_MS,
  weekly: 7 * DAY_MS,
  monthly: 30 * DAY_MS,
};

export const DEFAULT_METADATA_AUTO_SYNC_BATCH_SIZE = 10;
const BACKGROUND_REQUEST_PACING_MS = 400;
const IDLE_CALLBACK_TIMEOUT_MS = 5000;
const IDLE_FALLBACK_DELAY_MS = 2500;

/**
 * Pure helper determining whether a periodic metadata auto-sync is due for the
 * configured frequency and last completion timestamp.
 */
export function isMetadataAutoSyncDue(
  frequency: MetadataAutoSyncFrequency,
  lastRunAt: string | null,
  nowMs: number = Date.now()
): boolean {
  if (frequency === 'off') {
    return false;
  }
  if (!lastRunAt) {
    return true;
  }
  const parsedMs = Date.parse(lastRunAt);
  if (!Number.isFinite(parsedMs)) {
    return true;
  }
  return nowMs - parsedMs >= AUTO_SYNC_INTERVAL_MS[frequency];
}

interface IdleCallbackWindow {
  requestIdleCallback?: (callback: () => void, options?: { timeout?: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
}

@Injectable({
  providedIn: 'root',
})
export class MetadataAutoSyncService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly backgroundTasks = inject(BackgroundTaskService);
  private readonly i18n = inject(I18nService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly booksService = inject(BooksService);
  private readonly bookMetadataService = inject(BookMetadataService);
  private readonly imageOptimizer = inject(ImageOptimizerService);
  private readonly coverEnrichmentService = inject(CoverEnrichmentService);

  private activeAbortController: AbortController | null = null;
  private isRunning = false;
  private idleHandle: number | null = null;
  private fallbackTimerId: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const offline = this.appPreferences.offlineMode() || !this.networkStatus.isOnline();
      if (offline) {
        this.abortActiveRun();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.cancelScheduledIdleCheck();
      this.abortActiveRun();
    });
  }

  /**
   * Defers a quiet auto-sync check to browser idle time (with `setTimeout` fallback).
   */
  scheduleIdleCheck(): void {
    if (typeof window === 'undefined') {
      return;
    }

    this.cancelScheduledIdleCheck();

    const idleWindow = window as unknown as IdleCallbackWindow;
    if (typeof idleWindow.requestIdleCallback === 'function') {
      this.idleHandle = idleWindow.requestIdleCallback(
        () => {
          this.idleHandle = null;
          void this.runIfDue();
        },
        { timeout: IDLE_CALLBACK_TIMEOUT_MS }
      );
      return;
    }

    this.fallbackTimerId = setTimeout(() => {
      this.fallbackTimerId = null;
      void this.runIfDue();
    }, IDLE_FALLBACK_DELAY_MS);
  }

  /**
   * Runs a bounded, rate-limited background metadata backfill if all safety and
   * due-window conditions are satisfied. Returns the number of updated books.
   */
  async runIfDue(options?: { nowMs?: number; maxBatch?: number }): Promise<number> {
    if (this.isRunning) {
      return 0;
    }

    const nowMs = options?.nowMs ?? Date.now();
    const maxBatch = Math.max(1, options?.maxBatch ?? DEFAULT_METADATA_AUTO_SYNC_BATCH_SIZE);
    const frequency = this.appPreferences.metadataAutoSyncFrequency();

    if (
      frequency === 'off' ||
      this.appPreferences.offlineMode() ||
      !this.networkStatus.isOnline() ||
      this.coverEnrichmentService.isBusy()
    ) {
      return 0;
    }

    if (!isMetadataAutoSyncDue(frequency, this.appPreferences.lastMetadataAutoSyncAt(), nowMs)) {
      return 0;
    }

    const targets = this.coverEnrichmentService
      .missingCoverSummary()
      .incompleteBooks.slice(0, maxBatch);
    if (targets.length === 0) {
      return 0;
    }

    const controller = new AbortController();
    this.activeAbortController = controller;
    this.isRunning = true;

    const p = this.i18n.t().backgroundTasks.pipelines;
    const task = this.backgroundTasks.startTask({
      category: 'enrichment',
      title: p.enrichmentAutoTitle,
      subtitle: `0/${targets.length}`,
      progress: 0,
      abortController: controller,
    });

    const enrichmentDeps: BookEnrichmentDeps = {
      lookupByIsbn: (isbn) => this.bookMetadataService.lookupByIsbn(isbn),
      searchByQuery: (query, hints) => this.bookMetadataService.searchByQuery(query, hints),
      verifyStrictTitleAuthorCandidate: (book, candidates) =>
        this.bookMetadataService.verifyStrictTitleAuthorCandidate(book, [...candidates]),
      optimizeRemoteUrl: (url, opts) => this.imageOptimizer.optimizeRemoteUrl(url, opts),
      enrichCandidateOnApply: (candidate) =>
        this.bookMetadataService.enrichCandidateOnApply(candidate),
    };

    const updatedBooks: Book[] = [];
    let processedCount = 0;
    try {
      for (let index = 0; index < targets.length; index++) {
        if (this.shouldAbort(controller.signal)) {
          break;
        }
        if (index > 0) {
          const waited = await this.waitWithAbort(BACKGROUND_REQUEST_PACING_MS, controller.signal);
          if (!waited || this.shouldAbort(controller.signal)) {
            break;
          }
        }

        const outcome = await evaluateIntegralBookEnrichment(targets[index], null, enrichmentDeps);
        if (this.shouldAbort(controller.signal)) {
          break;
        }

        if (outcome.type === 'updated') {
          updatedBooks.push(outcome.updatedBook);
        } else if (outcome.metadataUpdate) {
          updatedBooks.push(outcome.metadataUpdate.updatedBook);
        }
        processedCount = index + 1;
        task.update({
          progress: Math.round((processedCount / targets.length) * 100),
          subtitle: `${processedCount}/${targets.length}`,
        });
      }

      if (updatedBooks.length > 0 && !this.shouldAbort(controller.signal)) {
        await this.booksService.updateMany(updatedBooks);
      }

      if (!this.shouldAbort(controller.signal)) {
        this.appPreferences.setLastMetadataAutoSyncAt(new Date(nowMs).toISOString());
        task.update({ title: p.enrichmentDoneTitle });
        task.complete({
          subtitle: formatTaskTemplate(p.enrichmentAutoSummaryTemplate, {
            updated: updatedBooks.length,
          }),
        });
      } else {
        task.cancel(
          formatTaskTemplate(p.enrichmentCancelledSubtitle, {
            processed: processedCount,
            total: targets.length,
          })
        );
      }

      return updatedBooks.length;
    } catch (error: unknown) {
      const message =
        error instanceof Error && error.message ? error.message : p.enrichmentFailedFallback;
      task.fail(message);
      throw error;
    } finally {
      if (this.activeAbortController === controller) {
        this.activeAbortController = null;
      }
      this.isRunning = false;
    }
  }

  private shouldAbort(signal: AbortSignal): boolean {
    return (
      signal.aborted ||
      this.appPreferences.offlineMode() ||
      !this.networkStatus.isOnline() ||
      this.coverEnrichmentService.isBusy()
    );
  }

  private abortActiveRun(): void {
    if (this.activeAbortController && !this.activeAbortController.signal.aborted) {
      this.activeAbortController.abort();
    }
  }

  private cancelScheduledIdleCheck(): void {
    if (this.idleHandle !== null && typeof window !== 'undefined') {
      const idleWindow = window as unknown as IdleCallbackWindow;
      idleWindow.cancelIdleCallback?.(this.idleHandle);
      this.idleHandle = null;
    }
    if (this.fallbackTimerId !== null) {
      clearTimeout(this.fallbackTimerId);
      this.fallbackTimerId = null;
    }
  }

  private waitWithAbort(ms: number, signal: AbortSignal): Promise<boolean> {
    if (signal.aborted) {
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      const timerId = setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve(true);
      }, ms);

      const onAbort = (): void => {
        clearTimeout(timerId);
        signal.removeEventListener('abort', onAbort);
        resolve(false);
      };

      signal.addEventListener('abort', onAbort, { once: true });
    });
  }
}
