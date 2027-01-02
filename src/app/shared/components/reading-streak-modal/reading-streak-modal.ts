import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import { LucideDynamicIcon, LucideX } from '@core/icons/lucide-icons';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { UiStateService } from '@core/services/ui-state.service';
import { createSheetCloseController } from '@core/utils/sheet-close.utils';
import { StreakInfo } from '@domain/books/models/book.model';
import { StreakFlameIconComponent } from '@shared/components/streak-flame-icon/streak-flame-icon';
import { resolveStreakTier } from '@shared/utils/streak-tier.utils';

@Component({
  selector: 'app-reading-streak-modal',
  standalone: true,
  imports: [RouterLink, LucideDynamicIcon, StreakFlameIconComponent],
  templateUrl: './reading-streak-modal.html',
  styleUrl: './reading-streak-modal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape($event)',
  },
})
export class ReadingStreakModalComponent {
  protected readonly i18n = inject(I18nService);
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly uiState = inject(UiStateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly closeController = createSheetCloseController();
  protected readonly isClosing = this.closeController.isClosing;

  readonly streakInfo = input.required<StreakInfo>();
  readonly closed = output<void>();

  protected readonly CloseIcon = LucideX;

  private readonly closeBtnRef = viewChild<ElementRef<HTMLButtonElement>>('closeBtn');
  private scrollLocked = false;
  private backdropPointerDown = false;

  protected readonly streakTier = computed(() =>
    resolveStreakTier(this.streakInfo().currentStreak)
  );
  protected readonly isMotionReduced = computed(
    () => this.appPreferences.reducedMotion() === 'reduce'
  );
  protected readonly tierCopy = computed(
    () => this.i18n.t().dashboard.streakTiers[this.streakTier().id]
  );

  constructor() {
    this.uiState.acquireScrollLock();
    this.scrollLocked = true;

    queueMicrotask(() => {
      this.closeBtnRef()?.nativeElement.focus();
    });

    this.destroyRef.onDestroy(() => {
      this.releaseLock();
    });
  }

  protected getDayLetter(key: StreakInfo['weeklyActivity'][number]['dayKey']): string {
    return this.i18n.t().dashboard.weekDays[key];
  }

  protected getDayTitle(day: StreakInfo['weeklyActivity'][number]): string {
    return day.active ? `${day.date} (${this.i18n.t().topHeader.streakReadTag})` : day.date;
  }

  protected close(): void {
    this.closeController.close(() => {
      this.releaseLock();
      this.closed.emit();
    });
  }

  protected handleEscape(event: Event): void {
    event.preventDefault();
    this.close();
  }

  protected onBackdropPointerDown(event: PointerEvent): void {
    this.backdropPointerDown = event.target === event.currentTarget;
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (this.backdropPointerDown && event.target === event.currentTarget) {
      this.close();
    }
    this.backdropPointerDown = false;
  }

  private releaseLock(): void {
    if (this.scrollLocked) {
      this.uiState.releaseScrollLock();
      this.scrollLocked = false;
    }
  }
}
