import { WritableSignal } from '@angular/core';
import { Book } from '@domain/books/models/book.model';
import { CoverEnrichmentState } from '../models/cover-enrichment.model';
import {
  appendUpdatedEnrichmentItem,
  createSkippedEnrichmentItem,
  SingleBookEnrichmentOutcome,
} from './cover-enrichment-merge.utils';
import { incrementFieldCounts } from './cover-enrichment-batch.utils';

export async function applyEnrichmentOutcome(
  book: Book,
  outcome: SingleBookEnrichmentOutcome,
  pending: Book[],
  state: WritableSignal<CoverEnrichmentState>,
  syncProgress: () => void,
  flush: (pending: Book[]) => Promise<void>
): Promise<void> {
  const update = outcome.type === 'updated' ? outcome : outcome.metadataUpdate;
  if (update) {
    pending.push(update.updatedBook);
    state.update((current) => ({
      ...current,
      processedCount: current.processedCount + (outcome.type === 'updated' ? 1 : 0),
      downloadedCount:
        current.downloadedCount + (outcome.type === 'updated' && outcome.coverChanged ? 1 : 0),
      metadataUpdatedCount:
        current.metadataUpdatedCount +
        (outcome.type === 'updated' ? (outcome.metadataChanged ? 1 : 0) : 1),
      fieldCounts: incrementFieldCounts(current.fieldCounts, update.updatedFields),
      updatedItems: appendUpdatedEnrichmentItem(
        current.updatedItems,
        update.updatedBook,
        update.updatedFields
      ),
    }));
    if (outcome.type === 'updated') syncProgress();
    if (pending.length >= 5) await flush(pending);
  }
  if (outcome.type !== 'updated') {
    const item = createSkippedEnrichmentItem(book, outcome.reason);
    state.update((current) => ({
      ...current,
      processedCount: current.processedCount + 1,
      skippedItems: [...current.skippedItems, item],
    }));
    syncProgress();
  }
}
