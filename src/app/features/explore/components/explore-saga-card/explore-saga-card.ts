import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { LucideCheck, LucideDynamicIcon, LucideLayers } from '@core/icons/lucide-icons';
import { ResolveCoverPipe } from '@shared/pipes/resolve-cover.pipe';
import type { ExploreSagaItem } from '../../models/explore-saga.model';

@Component({
  selector: 'app-explore-saga-card',
  standalone: true,
  imports: [LucideDynamicIcon, ResolveCoverPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './explore-saga-card.html',
})
export class ExploreSagaCard {
  protected readonly i18n = inject(I18nService);

  readonly saga = input.required<ExploreSagaItem>();
  readonly ownedCount = input<number>(0);

  readonly selectSaga = output<ExploreSagaItem>();

  protected readonly LayersIcon = LucideLayers;
  protected readonly CheckIcon = LucideCheck;

  private readonly failedCovers = signal<ReadonlySet<string>>(new Set());

  protected readonly visibleCovers = computed<readonly string[]>(() => {
    const failed = this.failedCovers();
    const s = this.saga();
    const candidates = [
      ...s.coverUrls,
      ...s.volumes.map((v) => v.coverUrl).filter((url): url is string => Boolean(url)),
    ];
    return Array.from(new Set(candidates))
      .filter((url) => !failed.has(url))
      .slice(0, 3);
  });

  protected readonly totalVolumes = computed<number>(() => {
    const s = this.saga();
    return Math.max(s.expectedVolumes ?? 0, s.volumes.length);
  });

  protected readonly volumeCountLabel = computed<string>(() => {
    const count = this.totalVolumes();
    const labels = this.i18n.t().explore.sagaCard;
    if (count === 1) return labels.singleVolume;
    return labels.volumeCount.replace('{count}', String(count));
  });

  protected readonly primaryAuthor = computed<string>(() => this.saga().authors[0] ?? '');

  protected readonly publicationStatusLabel = computed<string | null>(() => {
    const status = this.saga().publicationStatus;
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

  protected readonly reasonLabel = computed<string | null>(() => {
    const reason = this.saga().reason;
    if (!reason) return null;
    const copy = this.i18n.t().explore.sections.sagas;
    switch (reason.kind) {
      case 'author':
        return copy.reasonAuthor.replace('{seed}', reason.seed);
      case 'genre':
        return copy.reasonGenre.replace('{seed}', reason.seed);
      case 'curated':
        return copy.reasonCurated;
    }
  });

  protected readonly isOwnedComplete = computed<boolean>(
    () => this.totalVolumes() > 0 && this.ownedCount() >= this.totalVolumes()
  );

  protected readonly ownershipLabel = computed<string | null>(() => {
    const owned = this.ownedCount();
    const total = this.totalVolumes();
    if (owned <= 0 || total <= 0) return null;
    const labels = this.i18n.t().explore.sagaCard;
    if (owned >= total) return labels.ownedComplete;
    return labels.ownershipProgress
      .replace('{owned}', String(owned))
      .replace('{total}', String(total));
  });

  protected readonly cardAriaLabel = computed<string>(() =>
    this.i18n.t().explore.sagaCard.viewSagaAria.replace('{title}', this.saga().title)
  );

  protected readonly monogram = computed<string>(() => {
    const words = this.saga()
      .title.trim()
      .split(/\s+/)
      .filter((w) => w.length > 0);
    if (words.length === 0) return 'S';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
  });

  protected onCoverError(url: string): void {
    this.failedCovers.update((current) => {
      const next = new Set(current);
      next.add(url);
      return next;
    });
  }

  protected onOpen(): void {
    this.selectSaga.emit(this.saga());
  }
}
