import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import {
  LucideAlertTriangle,
  LucideBookOpen,
  LucideCheckCircle2,
  LucideClock,
  LucideDynamicIcon,
  LucideLibrary,
  LucidePlay,
  LucideStar,
} from '../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { CoverBlobService } from '../../../../core/services/cover-blob.service';
import { CoverColorService } from '../../../../core/services/cover-color.service';
import { ThemeService } from '../../../../core/services/theme.service';
import { extractIdbCoverBookId, isIdbCoverUrl } from '../../../../core/utils/cover-blob.utils';
import { ResolveCoverPipe } from '../../../../shared/pipes/resolve-cover.pipe';
import { Book } from '@domain/books/models/book.model';
import {
  SagaAggregation,
  SagaViewMode,
  SeriesPublicationStatus,
} from '@domain/series/models/series.model';
import { SagaSegmentedProgressComponent } from '../saga-segmented-progress/saga-segmented-progress';

interface FannedCoverItem {
  readonly book: Book;
  readonly zIndex: number;
  readonly fanX: string;
  readonly fanY: string;
  readonly fanRot: string;
  readonly fanHoverX: string;
  readonly fanHoverY: string;
  readonly fanHoverRot: string;
}

interface FanOffset {
  readonly x: number;
  readonly y: number;
  readonly rot: number;
  readonly hx: number;
  readonly hy: number;
  readonly hrot: number;
  readonly z: number;
}

const FAN_LAYOUTS: Readonly<Record<number, readonly FanOffset[]>> = {
  1: [{ x: 0, y: 0, rot: 0, hx: 0, hy: -4, hrot: 0, z: 4 }],
  2: [
    { x: -22, y: 2, rot: -5, hx: -30, hy: -3, hrot: -8, z: 4 },
    { x: 22, y: 4, rot: 5, hx: 30, hy: -1, hrot: 8, z: 3 },
  ],
  3: [
    { x: -36, y: 5, rot: -7, hx: -48, hy: -1, hrot: -10, z: 3 },
    { x: 0, y: 0, rot: 0, hx: 0, hy: -6, hrot: 0, z: 5 },
    { x: 36, y: 5, rot: 7, hx: 48, hy: -1, hrot: 10, z: 2 },
  ],
  4: [
    { x: -50, y: 7, rot: -9, hx: -64, hy: 1, hrot: -12, z: 2 },
    { x: -16, y: 1, rot: -3, hx: -22, hy: -5, hrot: -4, z: 5 },
    { x: 18, y: 2, rot: 3, hx: 24, hy: -4, hrot: 4, z: 4 },
    { x: 52, y: 8, rot: 9, hx: 66, hy: 2, hrot: 12, z: 1 },
  ],
};

@Component({
  selector: 'app-saga-bento-card',
  standalone: true,
  imports: [LucideDynamicIcon, ResolveCoverPipe, SagaSegmentedProgressComponent],
  templateUrl: './saga-bento-card.html',
  styleUrl: '../../styles/saga-showcase.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block h-full min-w-0 saga-card-contain',
  },
})
export class SagaBentoCardComponent {
  protected readonly i18n = inject(I18nService);
  private readonly coverColorService = inject(CoverColorService);
  private readonly coverBlobService = inject(CoverBlobService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly themeService = inject(ThemeService);

  readonly saga = input.required<SagaAggregation>();
  readonly viewMode = input<SagaViewMode>('showcase');

  readonly openSaga = output<SagaAggregation>();
  readonly openBook = output<string>();
  readonly continueBook = output<Book>();
  readonly addMissingVolume = output<{ seriesName: string; volumeNumber: number }>();

  protected readonly BookOpen = LucideBookOpen;
  protected readonly Play = LucidePlay;
  protected readonly CheckCircle2 = LucideCheckCircle2;
  protected readonly AlertTriangle = LucideAlertTriangle;
  protected readonly Star = LucideStar;
  protected readonly Clock = LucideClock;
  protected readonly Library = LucideLibrary;

  protected readonly isFeline = computed<boolean>(() => this.themeService.themePack() === 'feline');

  protected readonly showcaseCovers = computed<readonly Book[]>(() =>
    this.saga().books.slice(0, 4)
  );

  protected readonly compactCovers = computed<readonly Book[]>(() => this.saga().books.slice(0, 2));

  private readonly retainedCoverIds = computed<readonly string[]>(() => {
    const books = this.viewMode() === 'showcase' ? this.showcaseCovers() : this.compactCovers();
    const ids = new Set<string>();
    for (const book of books) {
      if (isIdbCoverUrl(book.coverUrl)) {
        ids.add(extractIdbCoverBookId(book.coverUrl) ?? book.id);
      }
    }
    return Array.from(ids);
  });

  constructor() {
    effect((onCleanup) => {
      const ids = this.retainedCoverIds();
      for (const id of ids) {
        this.coverBlobService.retainCover(id);
      }
      onCleanup(() => {
        for (const id of ids) {
          this.coverBlobService.releaseCover(id);
        }
      });
    });
  }

  protected readonly fannedCovers = computed<readonly FannedCoverItem[]>(() => {
    const books = this.showcaseCovers();
    const layout = FAN_LAYOUTS[books.length] ?? FAN_LAYOUTS[4];
    return books.map((book, index) => {
      const offset = layout[index] ?? layout[layout.length - 1];
      return {
        book,
        zIndex: offset.z,
        fanX: `${offset.x}px`,
        fanY: `${offset.y}px`,
        fanRot: `${offset.rot}deg`,
        fanHoverX: `${offset.hx}px`,
        fanHoverY: `${offset.hy}px`,
        fanHoverRot: `${offset.hrot}deg`,
      };
    });
  });

  protected readonly extraCoversCount = computed<number>(() =>
    Math.max(0, this.saga().ownedCount - this.showcaseCovers().length)
  );

  protected readonly moreVolumesLabel = computed<string>(() =>
    this.i18n.t().series.card.moreVolumes.replace('{count}', String(this.extraCoversCount()))
  );

  protected readonly segmentedProgressAriaLabel = computed<string>(() =>
    this.i18n
      .t()
      .series.card.segmentedProgressAria.replace('{percent}', String(this.saga().progressPercent))
  );

  protected readonly authorLabel = computed<string>(() => {
    const authors = this.saga().authors;
    if (authors.length === 0) {
      return '';
    }
    if (authors.length === 1) {
      return authors[0];
    }
    return `${authors[0]} +${authors.length - 1}`;
  });

  protected readonly volumePillLabel = computed<string>(() => {
    const s = this.saga();
    const t = this.i18n.t().series.card;
    if (s.expectedVolumes && s.expectedVolumes > 0) {
      return `${s.ownedCount} ${t.volumesOf} ${s.expectedVolumes} ${t.ownedVolumes}`;
    }
    return `${s.ownedCount} ${t.ownedVolumes}`;
  });

  protected readonly missingPillLabel = computed<string>(() => {
    const count = this.saga().missingVolumes.length;
    const t = this.i18n.t().series.card;
    return count === 1 ? `1 ${t.missingSingle}` : `${count} ${t.missingPlural}`;
  });

  protected readonly sagaTint = computed<string | null>(() => {
    if (!this.appPreferences.adaptiveCoverTint()) {
      return null;
    }
    const firstBook = this.saga().books[0];
    if (firstBook) {
      return this.coverColorService.getTint(firstBook);
    }
    return this.coverColorService.getFallbackTint(this.saga().name, this.authorLabel());
  });

  protected readonly formattedReadingTime = computed<string>(() => {
    const minutes = this.saga().totalReadingMinutes;
    if (minutes <= 0) {
      return '0m';
    }
    const hours = Math.floor(minutes / 60);
    const rem = minutes % 60;
    if (hours === 0) {
      return `${rem}m`;
    }
    return rem > 0 ? `${hours}h ${rem}m` : `${hours}h`;
  });

  protected readonly nextBookPercent = computed<number>(() => {
    const next = this.saga().nextBookToRead;
    if (!next || next.totalPages <= 0) {
      return 0;
    }
    return Math.min(100, Math.round((Math.max(0, next.currentPage) / next.totalPages) * 100));
  });

  protected readonly nextBookCtaLabel = computed<string>(() => {
    const next = this.saga().nextBookToRead;
    if (!next) {
      return this.i18n.t().series.card.upToDate;
    }
    const t = this.i18n.t().series.card;
    const vol = next.series?.volumeNumber;
    const volSuffix = vol ? ` · ${t.volumeShort} ${vol}` : '';

    if (next.status === 'reading') {
      const pct = this.nextBookPercent();
      return pct > 0 ? `${t.continueSaga}${volSuffix} · ${pct}%` : `${t.continueSaga}${volSuffix}`;
    }

    return vol ? `${t.startSaga} · ${t.volumeShort} ${vol}` : t.startSaga;
  });

  protected getPublicationStatusLabel(status?: SeriesPublicationStatus): string | null {
    if (!status) {
      return null;
    }
    return this.i18n.t().crossFeature.publicationStatus[status];
  }

  protected onCardClick(): void {
    this.openSaga.emit(this.saga());
  }

  protected onCardKeydown(event: KeyboardEvent): void {
    if (event.target !== event.currentTarget) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.openSaga.emit(this.saga());
    }
  }

  protected onBookClick(event: Event, bookId: string): void {
    event.stopPropagation();
    this.openBook.emit(bookId);
  }

  protected onContinueClick(event: Event, book: Book): void {
    event.stopPropagation();
    this.continueBook.emit(book);
  }

  protected onAddMissingClick(event: Event, volumeNumber: number): void {
    event.stopPropagation();
    this.addMissingVolume.emit({
      seriesName: this.saga().name,
      volumeNumber,
    });
  }
}
