import { getMetadataVolumeUpdates } from './saga-detail-modal.utils';
import { DestroyRef, effect, inject, signal, Signal } from '@angular/core';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { BooksService } from '@domain/books/services/books.service';
import { SagaAggregation, SeriesPublicationStatus } from '@domain/series/models/series.model';
import { SeriesService } from '@domain/series/services/series.service';
import {
  SagaMetadataCandidate,
  SagaMetadataLookupStatus,
} from '../../models/series-metadata-lookup.model';
import { SeriesMetadataLookupService } from '../../services/series-metadata-lookup.service';

export class SagaDetailMetadataController {
  private readonly seriesService = inject(SeriesService);
  private readonly booksService = inject(BooksService);
  private readonly seriesMetadataLookup = inject(SeriesMetadataLookupService);
  private readonly appPreferences = inject(AppPreferencesService);
  private lastSyncedKey: string | null = null;
  private lookupAbortController: AbortController | null = null;
  readonly showMetadataEditor = signal<boolean>(false);
  readonly isSavingMetadata = signal<boolean>(false);
  readonly editName = signal<string>('');
  readonly editExpectedVolumes = signal<string | number | null>('');
  readonly editPublicationStatus = signal<SeriesPublicationStatus | ''>('');
  readonly editDescription = signal<string>('');
  readonly editNotes = signal<string>('');
  readonly isLookingUpMetadata = signal<boolean>(false);
  readonly lookupStatus = signal<SagaMetadataLookupStatus>('idle');
  readonly lookupCandidates = signal<SagaMetadataCandidate[]>([]);
  readonly lookupAppliedFeedback = signal<boolean>(false);

  constructor(private readonly saga: Signal<SagaAggregation>) {
    inject(DestroyRef).onDestroy(() => this.lookupAbortController?.abort());
    effect(() => {
      const currentSaga = this.saga();
      const syncSignature = `${currentSaga.id}|${currentSaga.name}|${currentSaga.expectedVolumes ?? ''}|${currentSaga.metadata?.publicationStatus ?? ''}|${currentSaga.metadata?.description ?? ''}|${currentSaga.metadata?.notes ?? ''}`;
      if (this.lastSyncedKey !== syncSignature) {
        this.lastSyncedKey = syncSignature;
        this.editName.set(currentSaga.name);
        this.editExpectedVolumes.set(
          currentSaga.expectedVolumes !== undefined ? String(currentSaga.expectedVolumes) : ''
        );
        this.editPublicationStatus.set(currentSaga.metadata?.publicationStatus ?? '');
        this.editDescription.set(currentSaga.metadata?.description ?? '');
        this.editNotes.set(currentSaga.metadata?.notes ?? '');
      }
    });
  }
  toggleMetadataEditor(): void {
    this.showMetadataEditor.update((v) => !v);
  }

  async saveMetadata(): Promise<void> {
    const trimmedName = this.editName().trim();
    if (!trimmedName || this.isSavingMetadata()) {
      return;
    }

    const rawExpected = String(this.editExpectedVolumes() ?? '').trim();
    const parsedExpected = rawExpected ? Number(rawExpected) : null;
    const expectedVolumes =
      parsedExpected !== null && Number.isInteger(parsedExpected) && parsedExpected > 0
        ? parsedExpected
        : null;

    const statusVal = this.editPublicationStatus();
    const publicationStatus = statusVal ? statusVal : null;
    const descriptionVal = this.editDescription().trim();
    const notesVal = this.editNotes().trim();

    this.isSavingMetadata.set(true);
    try {
      const current = this.saga();
      await this.seriesService.upsertSeriesMetadata({
        id: current.id,
        normalizedKey: current.normalizedKey,
        name: trimmedName,
        expectedVolumes,
        publicationStatus,
        description: descriptionVal || null,
        notes: notesVal || null,
      });
      this.showMetadataEditor.set(false);
    } finally {
      this.isSavingMetadata.set(false);
    }
  }

  async searchSagaMetadata(): Promise<void> {
    if (this.appPreferences.offlineMode()) {
      this.lookupStatus.set('offline');
      this.lookupCandidates.set([]);
      return;
    }

    this.lookupAbortController?.abort();
    const controller = new AbortController();
    this.lookupAbortController = controller;

    this.isLookingUpMetadata.set(true);
    this.lookupAppliedFeedback.set(false);

    try {
      const current = this.saga();
      const result = await this.seriesMetadataLookup.lookupSeries(
        current.name,
        current.authors[0],
        controller.signal
      );

      if (controller.signal.aborted) {
        return;
      }

      this.lookupStatus.set(result.status);
      this.lookupCandidates.set(result.candidates);
    } finally {
      if (this.lookupAbortController === controller) {
        this.lookupAbortController = null;
        this.isLookingUpMetadata.set(false);
      }
    }
  }

  applyMetadataCandidate(candidate: SagaMetadataCandidate): void {
    if (!this.editDescription().trim() && candidate.description) {
      this.editDescription.set(candidate.description);
    }

    if (!String(this.editExpectedVolumes() ?? '').trim() && candidate.expectedVolumes) {
      this.editExpectedVolumes.set(String(candidate.expectedVolumes));
    }

    if (!this.editPublicationStatus() && candidate.publicationStatus) {
      this.editPublicationStatus.set(candidate.publicationStatus);
    }

    const booksToUpdate = getMetadataVolumeUpdates(
      this.saga(),
      candidate,
      new Date().toISOString()
    );
    if (booksToUpdate.length > 0) {
      void this.booksService.updateMany(booksToUpdate);
    }

    this.showMetadataEditor.set(true);
    this.lookupAppliedFeedback.set(true);
  }

  dismissLookupResults(): void {
    this.lookupStatus.set('idle');
    this.lookupCandidates.set([]);
    this.lookupAppliedFeedback.set(false);
  }
}
