import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import {
  LucideBookOpen,
  LucideCheckCircle2,
  LucideDynamicIcon,
  LucideLibrary,
  LucidePlay,
} from '../../../../../../core/icons/lucide-icons';
import { I18nService } from '../../../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../../../core/services/app-preferences.service';
import { CoverColorService } from '../../../../../../core/services/cover-color.service';
import { Book } from '@domain/books/models/book.model';
import { SagaAggregation } from '@domain/series/models/series.model';
import { ResolveCoverPipe } from '@shared/pipes/resolve-cover.pipe';
import { getBookProgressPercent } from '../../saga-detail-modal.utils';

interface HeroFannedCover {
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

const HERO_FAN_LAYOUTS: Readonly<Record<number, readonly FanOffset[]>> = {
  1: [{ x: 0, y: 0, rot: 0, hx: 0, hy: -4, hrot: 0, z: 4 }],
  2: [
    { x: -24, y: 2, rot: -5, hx: -32, hy: -3, hrot: -8, z: 4 },
    { x: 24, y: 4, rot: 5, hx: 32, hy: -1, hrot: 8, z: 3 },
  ],
  3: [
    { x: -38, y: 5, rot: -7, hx: -48, hy: -1, hrot: -10, z: 3 },
    { x: 0, y: 0, rot: 0, hx: 0, hy: -6, hrot: 0, z: 5 },
    { x: 38, y: 5, rot: 7, hx: 48, hy: -1, hrot: 10, z: 2 },
  ],
  4: [
    { x: -48, y: 7, rot: -9, hx: -60, hy: 1, hrot: -11, z: 2 },
    { x: -16, y: 1, rot: -3, hx: -21, hy: -5, hrot: -4, z: 5 },
    { x: 18, y: 2, rot: 3, hx: 23, hy: -4, hrot: 4, z: 4 },
    { x: 48, y: 8, rot: 9, hx: 60, hy: 2, hrot: 11, z: 1 },
  ],
};

@Component({
  selector: 'app-saga-detail-hero',
  standalone: true,
  imports: [LucideDynamicIcon, ResolveCoverPipe],
  templateUrl: './saga-detail-hero.html',
  styleUrl: '../../../../styles/saga-showcase.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SagaDetailHeroComponent {
  readonly saga = input.required<SagaAggregation>();
  readonly isFeline = input.required<boolean>();
  readonly openBook = output<string>();
  readonly authorClicked = output<string>();
  readonly continueBook = output<Book>();
  protected readonly i18n = inject(I18nService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly coverColorService = inject(CoverColorService);
  protected readonly BookOpen = LucideBookOpen;
  protected readonly CheckCircle2 = LucideCheckCircle2;
  protected readonly Library = LucideLibrary;
  protected readonly Play = LucidePlay;
  protected readonly getBookProgressPercent = getBookProgressPercent;
  protected readonly heroCovers = computed<readonly Book[]>(() => this.saga().books.slice(0, 4));

  protected readonly fannedCovers = computed<readonly HeroFannedCover[]>(() => {
    const books = this.heroCovers();
    const layout = HERO_FAN_LAYOUTS[books.length] ?? HERO_FAN_LAYOUTS[4];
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
    Math.max(0, this.saga().ownedCount - this.heroCovers().length)
  );

  protected readonly moreVolumesLabel = computed<string>(() =>
    this.i18n.t().series.card.moreVolumes.replace('{count}', String(this.extraCoversCount()))
  );

  protected readonly sagaTint = computed<string | null>(() => {
    if (!this.appPreferences.adaptiveCoverTint()) {
      return null;
    }
    const firstBook = this.saga().books[0];
    if (firstBook) {
      return this.coverColorService.getTint(firstBook);
    }
    return this.coverColorService.getFallbackTint(this.saga().name, this.saga().authors[0] ?? '');
  });

  protected readonly nextBookCtaLabel = computed<string>(() => {
    const next = this.saga().nextBookToRead;
    if (!next) {
      return this.i18n.t().series.card.upToDate;
    }
    const t = this.i18n.t().series.card;
    const vol = next.series?.volumeNumber;
    const volSuffix = vol != null ? ` · ${t.volumeShort} ${vol}` : '';

    if (next.status === 'reading') {
      const pct = this.getBookProgressPercent(next);
      return pct > 0 ? `${t.continueSaga}${volSuffix} · ${pct}%` : `${t.continueSaga}${volSuffix}`;
    }

    return vol != null ? `${t.startSaga} · ${t.volumeShort} ${vol}` : t.startSaga;
  });
}
