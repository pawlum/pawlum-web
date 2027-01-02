import { WritableSignal } from '@angular/core';
import { Book } from '@domain/books/models/book.model';
import { BookMetadataCandidate } from '../../books/models/book-metadata.model';
import { isValidIsbn, normalizeIsbn } from '../../books/utils/isbn.utils';
import {
  CoverEnrichmentMode,
  CoverEnrichmentState,
  IntegralEnrichmentOptions,
  MissingCoverSummary,
} from '../models/cover-enrichment.model';
import {
  BookEnrichmentDeps,
  SingleBookEnrichmentOutcome,
  evaluateIntegralBookEnrichment,
  evaluateIsbnBookEnrichment,
  evaluateStrictTitleAuthorEnrichment,
  filterBooksMissingFields,
} from './cover-enrichment-merge.utils';

const ISBN_BATCH_SIZE = 20;
const REQUEST_PACING_MS = 250;

export interface EnrichmentRunnerContext {
  appPreferences: { offlineMode: () => boolean };
  booksService: { books: () => readonly Book[] };
  missingCoverSummary: () => MissingCoverSummary;
  state: WritableSignal<CoverEnrichmentState>;
  readonly enrichmentDeps: BookEnrichmentDeps;
  readonly cancelRequested: boolean;
  isQueueActive: () => boolean;
  beginQueue: (mode: CoverEnrichmentMode, total: number) => void;
  waitIfPausedOrCancelled: (pending: Book[]) => Promise<boolean>;
  lookupIsbnBatchSafe: (chunk: readonly Book[]) => Promise<Map<string, BookMetadataCandidate>>;
  processChunkWithConcurrency: <T>(
    items: readonly T[],
    worker: (item: T) => Promise<void>
  ) => Promise<void>;
  applyEnrichmentOutcome: (
    book: Book,
    outcome: SingleBookEnrichmentOutcome,
    pending: Book[]
  ) => Promise<void>;
  delay: (ms: number) => Promise<void>;
  failActiveTask: (error: unknown, retry: () => void | Promise<void>) => void;
  flushPendingUpdates: (pending: Book[]) => Promise<void>;
  finishQueue: () => void;
  runStrictIsbnEnrichment: () => Promise<void>;
  runStrictTitleAuthorEnrichment: () => Promise<void>;
  runIntegralEnrichment: (options?: readonly Book[] | IntegralEnrichmentOptions) => Promise<void>;
}

export async function runStrictIsbnEnrichment(ctx: EnrichmentRunnerContext): Promise<void> {
  if (ctx.appPreferences.offlineMode() || ctx.isQueueActive()) return;

  const targets = ctx.missingCoverSummary().booksWithIsbn;
  ctx.beginQueue('isbn-strict', targets.length);
  if (targets.length === 0) {
    ctx.state.update((current) => ({ ...current, status: 'completed' }));
    return;
  }

  const pendingUpdates: Book[] = [];
  try {
    for (let offset = 0; offset < targets.length; offset += ISBN_BATCH_SIZE) {
      if (!(await ctx.waitIfPausedOrCancelled(pendingUpdates))) break;

      const chunk = targets.slice(offset, offset + ISBN_BATCH_SIZE);
      const batchCandidates = await ctx.lookupIsbnBatchSafe(chunk);

      await ctx.processChunkWithConcurrency(chunk, async (book) => {
        if (!(await ctx.waitIfPausedOrCancelled(pendingUpdates))) return;
        const canonicalIsbn = normalizeIsbn(book.isbn ?? '') ?? '';
        const batchCandidate = canonicalIsbn ? (batchCandidates.get(canonicalIsbn) ?? null) : null;
        const outcome = await evaluateIsbnBookEnrichment(book, batchCandidate, ctx.enrichmentDeps);
        await ctx.applyEnrichmentOutcome(book, outcome, pendingUpdates);
      });

      if (offset + ISBN_BATCH_SIZE < targets.length && !ctx.cancelRequested) {
        await ctx.delay(REQUEST_PACING_MS);
      }
    }
  } catch (error: unknown) {
    ctx.failActiveTask(error, () => ctx.runStrictIsbnEnrichment());
    throw error;
  } finally {
    await ctx.flushPendingUpdates(pendingUpdates);
    ctx.finishQueue();
  }
}

export async function runStrictTitleAuthorEnrichment(ctx: EnrichmentRunnerContext): Promise<void> {
  if (ctx.appPreferences.offlineMode() || ctx.isQueueActive()) return;

  const targets = ctx.booksService.books().filter((book) => !book.coverUrl?.trim());
  ctx.beginQueue('title-author-strict', targets.length);
  if (targets.length === 0) {
    ctx.state.update((current) => ({ ...current, status: 'completed' }));
    return;
  }

  const pendingUpdates: Book[] = [];
  try {
    for (let index = 0; index < targets.length; index++) {
      if (index > 0) await ctx.delay(REQUEST_PACING_MS);
      if (!(await ctx.waitIfPausedOrCancelled(pendingUpdates))) break;
      const outcome = await evaluateStrictTitleAuthorEnrichment(targets[index], ctx.enrichmentDeps);
      await ctx.applyEnrichmentOutcome(targets[index], outcome, pendingUpdates);
    }
  } catch (error: unknown) {
    ctx.failActiveTask(error, () => ctx.runStrictTitleAuthorEnrichment());
    throw error;
  } finally {
    await ctx.flushPendingUpdates(pendingUpdates);
    ctx.finishQueue();
  }
}

export async function runIntegralEnrichment(
  ctx: EnrichmentRunnerContext,
  targetBooksOrOptions?: readonly Book[] | IntegralEnrichmentOptions
): Promise<void> {
  if (ctx.appPreferences.offlineMode() || ctx.isQueueActive()) return;

  const options: IntegralEnrichmentOptions = Array.isArray(targetBooksOrOptions)
    ? { targetBooks: targetBooksOrOptions }
    : ((targetBooksOrOptions as IntegralEnrichmentOptions | undefined) ?? {});

  const targets = options.targetFields?.length
    ? filterBooksMissingFields(
        options.targetBooks ?? ctx.booksService.books(),
        options.targetFields
      )
    : options.targetBooks
      ? [...options.targetBooks]
      : ctx.missingCoverSummary().incompleteBooks;
  ctx.beginQueue('integral-auto', targets.length);
  if (targets.length === 0) {
    ctx.state.update((current) => ({ ...current, status: 'completed' }));
    return;
  }

  const pendingUpdates: Book[] = [];
  try {
    for (let offset = 0; offset < targets.length; offset += ISBN_BATCH_SIZE) {
      if (!(await ctx.waitIfPausedOrCancelled(pendingUpdates))) break;

      const chunk = targets.slice(offset, offset + ISBN_BATCH_SIZE);
      const booksWithValidIsbn = chunk.filter((book) =>
        Boolean(book.isbn && isValidIsbn(book.isbn))
      );
      const batchCandidates =
        booksWithValidIsbn.length > 0
          ? await ctx.lookupIsbnBatchSafe(booksWithValidIsbn)
          : new Map<string, BookMetadataCandidate>();

      await ctx.processChunkWithConcurrency(chunk, async (book) => {
        if (!(await ctx.waitIfPausedOrCancelled(pendingUpdates))) return;
        const canonicalIsbn =
          book.isbn && isValidIsbn(book.isbn) ? (normalizeIsbn(book.isbn) ?? '') : '';
        const batchCandidate = canonicalIsbn ? (batchCandidates.get(canonicalIsbn) ?? null) : null;
        const outcome = await evaluateIntegralBookEnrichment(
          book,
          batchCandidate,
          ctx.enrichmentDeps
        );
        await ctx.applyEnrichmentOutcome(book, outcome, pendingUpdates);
      });

      if (offset + ISBN_BATCH_SIZE < targets.length && !ctx.cancelRequested) {
        await ctx.delay(REQUEST_PACING_MS);
      }
    }
  } catch (error: unknown) {
    ctx.failActiveTask(error, () => ctx.runIntegralEnrichment(targetBooksOrOptions));
    throw error;
  } finally {
    await ctx.flushPendingUpdates(pendingUpdates);
    ctx.finishQueue();
  }
}
