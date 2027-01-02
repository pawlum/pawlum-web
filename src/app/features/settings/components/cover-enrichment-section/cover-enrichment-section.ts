import { CoverEnrichmentResultsPanelComponent } from './cover-enrichment-results-panel';
import { CoverEnrichmentAssistantPanelComponent } from './cover-enrichment-assistant-panel';
import { CoverEnrichmentActionsPanelComponent } from './cover-enrichment-actions-panel';
import { CoverEnrichmentAuditPanelComponent } from './cover-enrichment-audit-panel';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BooksService } from '@domain/books/services/books.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { MetadataAutoSyncFrequency } from '../../../../core/models/app-preferences.model';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import { UiStateService } from '../../../../core/services/ui-state.service';
import { formatLocalizedDate } from '../../../../core/utils/date-formatter';
import {
  BookMetadataCandidate,
  MetadataProviderSource,
} from '../../../books/models/book-metadata.model';
import {
  CoverEnrichmentFailureReason,
  CoverEnrichmentUpdatedField,
} from '../../models/cover-enrichment.model';
import { CoverEnrichmentService } from '../../services/cover-enrichment.service';
import {
  buildMissingFieldAuditItems,
  detectLegacyNotesCandidates,
} from '../../utils/metadata-audit.utils';
import { UiSelectOption } from '@shared/components/ui-select/ui-select';

@Component({
  selector: 'app-cover-enrichment-section',
  standalone: true,
  imports: [
    RouterLink,
    CoverEnrichmentAuditPanelComponent,
    CoverEnrichmentActionsPanelComponent,
    CoverEnrichmentAssistantPanelComponent,
    CoverEnrichmentResultsPanelComponent,
  ],
  templateUrl: './cover-enrichment-section.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
    id: 'cover-enrichment-section',
  },
})
export class CoverEnrichmentSectionComponent {
  protected readonly appPreferences = inject(AppPreferencesService);
  protected readonly networkStatus = inject(NetworkStatusService);
  protected readonly coverEnrichmentService = inject(CoverEnrichmentService);
  private readonly booksService = inject(BooksService);
  private readonly uiState = inject(UiStateService);
  readonly i18n = inject(I18nService);

  readonly offlineMode = this.appPreferences.offlineMode;
  readonly isBrowserOffline = this.networkStatus.isOffline;
  readonly metadataAutoSyncFrequency = this.appPreferences.metadataAutoSyncFrequency;
  readonly lastMetadataAutoSyncAtLabel = computed(() => {
    const iso = this.appPreferences.lastMetadataAutoSyncAt();
    if (!iso) {
      return this.i18n.t().settings.coverEnrichment.autoSyncNeverRun;
    }
    return formatLocalizedDate(iso, true, this.i18n.intlLocale());
  });

  readonly showStrictTitleWarning = signal<boolean>(false);
  readonly reportExpanded = signal<boolean>(false);
  readonly legacyNotesModalOpen = signal<boolean>(false);

  readonly summary = this.coverEnrichmentService.missingCoverSummary;
  readonly missingFieldAuditItems = computed(() => buildMissingFieldAuditItems(this.summary()));
  readonly legacyNotesCandidates = computed(() =>
    detectLegacyNotesCandidates(this.booksService.books())
  );
  readonly state = this.coverEnrichmentService.state;
  readonly assistantActive = this.coverEnrichmentService.assistantActive;
  readonly assistantQueue = this.coverEnrichmentService.assistantQueue;
  readonly assistantCurrentIndex = this.coverEnrichmentService.assistantCurrentIndex;
  readonly assistantCurrentBook = this.coverEnrichmentService.assistantCurrentBook;
  readonly assistantNotFoundBooks = this.coverEnrichmentService.assistantNotFoundBooks;
  readonly assistantLoading = this.coverEnrichmentService.assistantLoading;

  readonly isBusy = computed(() => {
    const status = this.state().status;
    return status === 'running' || status === 'paused';
  });

  readonly progressPercent = computed(() => {
    const { processedCount, totalCount } = this.state();
    if (totalCount <= 0) {
      return 0;
    }
    return Math.min(100, Math.round((processedCount / totalCount) * 100));
  });

  readonly assistantCandidates = computed(() =>
    this.coverEnrichmentService.assistantCandidates().slice(0, 3)
  );

  readonly hasReportItems = computed(() => {
    const current = this.state();
    return current.updatedItems.length > 0 || current.skippedItems.length > 0;
  });

  readonly showResultSummary = computed(() => {
    const current = this.state();
    return (
      current.status === 'completed' || current.status === 'cancelled' || this.hasReportItems()
    );
  });

  async startIsbnEnrichment(): Promise<void> {
    this.showStrictTitleWarning.set(false);
    this.coverEnrichmentService.closeVisualAssistant();
    await this.coverEnrichmentService.runIntegralEnrichment();
  }

  async startFieldEnrichment(field: CoverEnrichmentUpdatedField): Promise<void> {
    this.showStrictTitleWarning.set(false);
    this.coverEnrichmentService.closeVisualAssistant();
    await this.coverEnrichmentService.runIntegralEnrichment({ targetFields: [field] });
  }

  openLegacyNotesModal(): void {
    this.legacyNotesModalOpen.set(true);
  }

  closeLegacyNotesModal(): void {
    this.legacyNotesModalOpen.set(false);
  }

  getMissingFieldLabel(field: CoverEnrichmentUpdatedField): string {
    const t = this.i18n.t().settings.coverEnrichment;
    switch (field) {
      case 'synopsis':
        return t.missingSynopsisLabel;
      case 'cover':
        return t.missingCoverLabel;
      case 'genre':
        return t.missingGenreLabel;
      case 'isbn':
        return t.missingIsbnLabel;
      case 'publisher':
        return t.missingPublisherLabel;
      case 'publicationYear':
        return t.missingYearLabel;
      case 'totalPages':
        return t.missingPagesLabel;
      default:
        return this.getUpdatedFieldLabel(field);
    }
  }

  getAuditChipAriaLabel(field: CoverEnrichmentUpdatedField, count: number): string {
    return this.i18n
      .t()
      .settings.coverEnrichment.auditFieldAction.replace('{count}', String(count))
      .replace('{field}', this.getUpdatedFieldLabel(field).toLowerCase());
  }

  readonly autoSyncFrequencyOptions = computed<readonly UiSelectOption[]>(() => {
    const opts = this.i18n.t().settings.coverEnrichment.autoSyncOptions;
    return [
      { value: 'off', label: opts.off },
      { value: 'daily', label: opts.daily },
      { value: 'weekly', label: opts.weekly },
      { value: 'monthly', label: opts.monthly },
    ];
  });

  onMetadataAutoSyncFrequencyChange(value: string): void {
    if (value === 'off' || value === 'daily' || value === 'weekly' || value === 'monthly') {
      this.appPreferences.setMetadataAutoSyncFrequency(value as MetadataAutoSyncFrequency);
    }
  }

  togglePauseResume(): void {
    if (this.state().status === 'running') {
      this.coverEnrichmentService.pause();
    } else if (this.state().status === 'paused') {
      this.coverEnrichmentService.resume();
    }
  }

  cancelEnrichment(): void {
    this.coverEnrichmentService.cancel();
  }

  async startVisualAssistant(): Promise<void> {
    this.showStrictTitleWarning.set(false);
    await this.coverEnrichmentService.startVisualAssistant();
  }

  async selectAssistantCover(candidate: BookMetadataCandidate): Promise<void> {
    const applied = await this.coverEnrichmentService.selectAssistantCover(candidate);
    if (!applied) {
      this.uiState.showToast(this.i18n.t().settings.coverEnrichment.visualAssistantApplyError);
    }
  }

  async skipAssistantBook(): Promise<void> {
    await this.coverEnrichmentService.skipAssistantBook();
  }

  closeVisualAssistant(): void {
    this.coverEnrichmentService.closeVisualAssistant();
  }

  toggleStrictTitleWarning(): void {
    this.showStrictTitleWarning.update((open) => !open);
  }

  closeStrictTitleWarning(): void {
    this.showStrictTitleWarning.set(false);
  }

  async confirmStrictTitleSearch(): Promise<void> {
    this.showStrictTitleWarning.set(false);
    this.coverEnrichmentService.closeVisualAssistant();
    await this.coverEnrichmentService.runStrictTitleAuthorEnrichment();
  }

  toggleReportExpanded(): void {
    this.reportExpanded.update((expanded) => !expanded);
  }

  getSourceLabel(source: MetadataProviderSource): string {
    return this.i18n.t().bookForm.lookup.sources[source];
  }

  getUpdatedFieldLabel(field: CoverEnrichmentUpdatedField): string {
    const texts = this.i18n.t().settings.coverEnrichment;
    switch (field) {
      case 'cover':
        return texts.updatedFieldCover;
      case 'totalPages':
        return texts.updatedFieldPages;
      case 'publicationYear':
        return texts.updatedFieldYear;
      case 'publisher':
        return texts.updatedFieldPublisher;
      case 'isbn':
        return texts.updatedFieldIsbn;
      case 'series':
        return texts.updatedFieldSeries;
      case 'synopsis':
        return texts.updatedFieldSynopsis;
      case 'genre':
        return texts.updatedFieldGenre;
    }
  }

  getReasonLabel(reason: CoverEnrichmentFailureReason): string {
    const texts = this.i18n.t().settings.coverEnrichment;
    switch (reason) {
      case 'missing_isbn':
        return texts.reasonMissingIsbn;
      case 'no_metadata_found':
        return texts.reasonNoMetadata;
      case 'no_cover_in_provider':
        return texts.reasonNoCover;
      case 'mismatch_verification':
        return texts.reasonMismatch;
      case 'invalid_cover_dimensions':
        return texts.reasonInvalidImage;
      case 'network_error':
        return texts.reasonNetworkError;
    }
  }
}
