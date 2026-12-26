import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideAlertCircle,
  LucideCheck,
  LucideDynamicIcon,
  LucideLayers,
  LucideLoader2,
  LucideWifiOff,
  LucideX,
} from '@core/icons/lucide-icons';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { NetworkStatusService } from '@core/services/network-status.service';
import { UiStateService } from '@core/services/ui-state.service';
import { createSheetCloseController } from '@core/utils/sheet-close.utils';
import type { BookStatus } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import type {
  ExploreSagaImportResult,
  ExploreSagaItem,
  ExploreSagaVolumeMatch,
} from '../../models/explore-saga.model';
import { ExploreSagaService } from '../../services/explore-saga.service';
import { matchSagaVolumesWithLibrary } from '../../utils/explore-saga-providers.utils';

@Component({
  selector: 'app-explore-saga-preview-modal',
  standalone: true,
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './explore-saga-preview-modal.html',
})
export class ExploreSagaPreviewModal implements OnDestroy {
  readonly saga = input.required<ExploreSagaItem>();
  readonly closed = output<void>();
  readonly imported = output<ExploreSagaImportResult>();

  protected readonly i18n = inject(I18nService);
  private readonly exploreSagaService = inject(ExploreSagaService);
  private readonly booksService = inject(BooksService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly uiState = inject(UiStateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  protected readonly CloseIcon = LucideX;
  protected readonly LayersIcon = LucideLayers;
  protected readonly Loader = LucideLoader2;
  protected readonly CheckIcon = LucideCheck;
  protected readonly WifiOff = LucideWifiOff;
  protected readonly AlertCircle = LucideAlertCircle;

  protected readonly activeSaga = signal<ExploreSagaItem | null>(null);
  protected readonly isHydrating = signal(false);
  protected readonly isImporting = signal(false);
  protected readonly importError = signal<string | null>(null);
  protected readonly initialStatus = signal<'pending' | 'completed'>('pending');
  protected readonly selectedVolumeIds = signal<ReadonlySet<string>>(new Set());
  protected readonly failedCovers = signal<ReadonlySet<string>>(new Set());

  private hydrateAbortController: AbortController | null = null;

  protected readonly isOfflineEffective = computed(
    () => this.appPreferences.offlineMode() || this.networkStatus.isOffline()
  );

  protected readonly currentSaga = computed<ExploreSagaItem>(
    () => this.activeSaga() ?? this.saga()
  );

  protected readonly volumeMatches = computed<readonly ExploreSagaVolumeMatch[]>(() =>
    matchSagaVolumesWithLibrary(this.currentSaga(), this.booksService.books())
  );

  protected readonly actionableMatches = computed<readonly ExploreSagaVolumeMatch[]>(() =>
    this.volumeMatches().filter((m) => !m.alreadyLinkedToSaga)
  );

  protected readonly selectedActionableStats = computed(() => {
    const selected = this.selectedVolumeIds();
    let newCount = 0;
    let linkCount = 0;
    for (const m of this.actionableMatches()) {
      if (!selected.has(m.volume.id)) continue;
      if (m.existingBook) {
        linkCount++;
      } else {
        newCount++;
      }
    }
    return { newCount, linkCount, total: newCount + linkCount };
  });

  protected readonly allActionableSelected = computed<boolean>(() => {
    const actionable = this.actionableMatches();
    if (actionable.length === 0) return false;
    const selected = this.selectedVolumeIds();
    return actionable.every((m) => selected.has(m.volume.id));
  });

  protected readonly publicationStatusLabel = computed<string | null>(() => {
    const status = this.currentSaga().publicationStatus;
    const labels = this.i18n.t().explore.sagaCard;
    switch (status) {
      case 'ongoing':
        return labels.statusOngoing;
      case 'completed':
        return labels.statusCompleted;
      case 'hiatus':
        return labels.statusHiatus;
      default:
        return null;
    }
  });

  protected readonly volumesHeading = computed<string>(() =>
    this.i18n
      .t()
      .explore.sagaModal.volumesHeading.replace('{count}', String(this.volumeMatches().length))
  );

  protected readonly primaryCtaLabel = computed<string>(() => {
    const copy = this.i18n.t().explore.sagaModal;
    if (this.isImporting()) return copy.importing;
    const stats = this.selectedActionableStats();
    if (stats.newCount === 0 && stats.linkCount > 0) {
      return copy.linkOnlyCta.replace('{count}', String(stats.linkCount));
    }
    if (stats.total === 1) {
      return copy.importSingleCta;
    }
    return copy.importCta.replace('{count}', String(stats.total));
  });

  protected readonly previewCovers = computed<readonly string[]>(() => {
    const failed = this.failedCovers();
    const s = this.currentSaga();
    return Array.from(
      new Set([
        ...s.coverUrls,
        ...s.volumes.map((v) => v.coverUrl).filter((url): url is string => Boolean(url)),
      ])
    )
      .filter((url) => !failed.has(url))
      .slice(0, 3);
  });

  constructor() {
    this.uiState.acquireScrollLock();

    afterNextRender(() => {
      this.closeButton()?.nativeElement.focus();
    });

    effect(() => {
      const incoming = this.saga();
      this.hydrateAbortController?.abort();
      this.hydrateAbortController = null;

      this.activeSaga.set(incoming);
      this.failedCovers.set(new Set());
      this.importError.set(null);
      this.initialStatus.set('pending');

      const initialMatches = matchSagaVolumesWithLibrary(incoming, this.booksService.books());
      const defaultSelected = new Set<string>();
      for (const m of initialMatches) {
        if (!m.alreadyLinkedToSaga) {
          defaultSelected.add(m.volume.id);
        }
      }
      this.selectedVolumeIds.set(defaultSelected);

      if (incoming.volumes.length > 0 && !this.isOfflineEffective()) {
        void this.hydrateVolumes(incoming);
      } else {
        this.isHydrating.set(false);
      }
    });

    this.destroyRef.onDestroy(() => {
      this.hydrateAbortController?.abort();
      this.hydrateAbortController = null;
    });
  }

  ngOnDestroy(): void {
    this.uiState.releaseScrollLock();
  }

  protected isVolumeSelected(volumeId: string): boolean {
    return this.selectedVolumeIds().has(volumeId);
  }

  protected hasCoverError(url: string): boolean {
    return this.failedCovers().has(url);
  }

  protected onCoverError(url: string): void {
    this.failedCovers.update((current) => {
      const next = new Set(current);
      next.add(url);
      return next;
    });
  }

  protected onEscape(): void {
    if (this.isImporting()) return;
    this.close();
  }

  protected onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget && !this.isImporting()) {
      this.close();
    }
  }

  protected close(): void {
    this.closeController.close(() => {
      this.closed.emit();
    });
  }

  protected onToggleVolume(volumeId: string, alreadyLinked: boolean): void {
    if (alreadyLinked || this.isImporting()) return;
    this.selectedVolumeIds.update((current) => {
      const next = new Set(current);
      if (next.has(volumeId)) {
        next.delete(volumeId);
      } else {
        next.add(volumeId);
      }
      return next;
    });
  }

  protected onToggleSelectAll(): void {
    if (this.isImporting()) return;
    const actionable = this.actionableMatches();
    if (this.allActionableSelected()) {
      this.selectedVolumeIds.set(new Set());
    } else {
      this.selectedVolumeIds.set(new Set(actionable.map((m) => m.volume.id)));
    }
  }

  protected onSetInitialStatus(status: 'pending' | 'completed'): void {
    if (this.isImporting()) return;
    this.initialStatus.set(status);
  }

  protected async onImport(): Promise<void> {
    if (this.isImporting() || this.selectedActionableStats().total === 0) return;

    this.isImporting.set(true);
    this.importError.set(null);

    try {
      const saga = this.currentSaga();
      const selectedIds = Array.from(this.selectedVolumeIds());
      const status: BookStatus = this.initialStatus();
      const result = await this.exploreSagaService.importSagaToLibrary(saga, selectedIds, {
        initialStatus: status,
      });

      const copy = this.i18n.t().explore.sagaModal;
      let toastMessage: string;
      if (result.addedCount > 0 && result.linkedCount > 0) {
        toastMessage = copy.addedAndLinkedToast
          .replace('{title}', result.seriesName)
          .replace('{added}', String(result.addedCount))
          .replace('{linked}', String(result.linkedCount));
      } else if (result.addedCount === 0 && result.linkedCount > 0) {
        toastMessage = copy.linkedToast
          .replace('{title}', result.seriesName)
          .replace('{linked}', String(result.linkedCount));
      } else {
        toastMessage = copy.addedToast
          .replace('{title}', result.seriesName)
          .replace('{added}', String(result.addedCount));
      }

      this.uiState.showToast(toastMessage, {
        actionLabel: copy.viewSeriesAction,
        onAction: () => {
          void this.router.navigate(['/series']);
        },
        durationMs: 6000,
      });

      this.imported.emit(result);
      this.closed.emit();
    } catch {
      this.importError.set(this.i18n.t().explore.sagaModal.importError);
    } finally {
      this.isImporting.set(false);
    }
  }

  private async hydrateVolumes(saga: ExploreSagaItem): Promise<void> {
    const controller = new AbortController();
    this.hydrateAbortController = controller;
    this.isHydrating.set(true);

    try {
      const hydrated = await this.exploreSagaService.hydrateSagaVolumes(saga, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        this.activeSaga.set(hydrated);
      }
    } catch {
      // Hydration is progressive enrichment; keep the initial saga payload on failure.
    } finally {
      if (!controller.signal.aborted) {
        this.isHydrating.set(false);
      }
    }
  }
}
