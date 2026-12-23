import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { LucideDynamicIcon, LucideMinus, LucideX } from '@core/icons/lucide-icons';
import { I18nService } from '@core/i18n/i18n.service';
import {
  DEFAULT_READING_FAMILIAR_SNAPSHOT,
  FamiliarMoodState,
  FamiliarSpeciesId,
  ReadingFamiliarSnapshot,
  resolveFamiliarMood,
} from '@core/models/reading-familiar.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { DockPosition } from '@core/utils/dock-snap.utils';

@Component({
  selector: 'app-reading-familiar',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './reading-familiar.html',
  styleUrl: './reading-familiar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'contents',
  },
})
export class ReadingFamiliarComponent {
  protected readonly i18n = inject(I18nService);
  private readonly appPreferences = inject(AppPreferencesService);

  readonly snapshot = input<ReadingFamiliarSnapshot>(DEFAULT_READING_FAMILIAR_SNAPSHOT);
  readonly species = input<FamiliarSpeciesId>('orange-cat');
  readonly dockPosition = input<DockPosition>('left');
  readonly hasOverlayAbove = input<boolean>(false);
  readonly actionRequested = output<void>();

  protected readonly MinusIcon = LucideMinus;
  protected readonly CloseIcon = LucideX;

  protected readonly isDesktopCollapsed = computed(() =>
    this.appPreferences.readingFamiliarCollapsed()
  );
  protected readonly isMobileExpanded = signal(false);

  protected readonly mood = computed<FamiliarMoodState>(() => resolveFamiliarMood(this.snapshot()));

  protected readonly moodLabel = computed<string>(() => {
    const copy = this.i18n.t().readingFamiliar;
    switch (this.mood()) {
      case 'sleeping':
        return copy.moodSleeping;
      case 'celebrating':
        return copy.moodCelebrating;
      case 'reading':
        return copy.moodReading;
    }
  });

  protected readonly statusMessage = computed<string>(() => {
    const copy = this.i18n.t().readingFamiliar;
    const data = this.snapshot();

    if (data.todayMinutes > 0 && data.todayPages > 0) {
      return copy.todaySummary
        .replace('{minutes}', String(data.todayMinutes))
        .replace('{pages}', String(data.todayPages));
    }
    if (data.todayMinutes > 0) {
      return copy.todayMinutesOnly.replace('{minutes}', String(data.todayMinutes));
    }
    if (data.todayPages > 0) {
      return copy.todayPagesOnly.replace('{pages}', String(data.todayPages));
    }
    if (data.activeBookTitle) {
      return copy.continuingBook.replace('{title}', data.activeBookTitle);
    }
    return copy.emptyPrompt;
  });

  protected readonly desktopPositionClass = computed<string>(() => {
    if (this.hasOverlayAbove()) {
      return this.dockPosition() === 'bottom' ? 'bottom-[10.5rem]' : 'bottom-[6.25rem]';
    }
    return this.dockPosition() === 'bottom' ? 'bottom-24' : 'bottom-5';
  });

  protected readonly desktopRightClass = computed<string>(() =>
    this.dockPosition() === 'right' ? 'right-[calc(var(--sidebar-width,240px)+1.25rem)]' : 'right-5'
  );

  protected collapseDesktop(): void {
    this.appPreferences.updatePreferences({ readingFamiliarCollapsed: true });
  }

  protected expandDesktop(): void {
    this.appPreferences.updatePreferences({ readingFamiliarCollapsed: false });
  }

  protected toggleMobileExpanded(): void {
    this.isMobileExpanded.update((current) => !current);
  }

  protected closeMobilePopover(): void {
    this.isMobileExpanded.set(false);
  }

  protected onPrimaryAction(): void {
    this.actionRequested.emit();
  }
}
