import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrandLogoComponent } from '@core/components/brand-logo/brand-logo';
import { I18nService } from '@core/i18n/i18n.service';
import { LucideDynamicIcon, LucidePlus, LucideSearch } from '@core/icons/lucide-icons';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { DockPositionService } from '@core/services/dock-position.service';
import { BackgroundTasksPillComponent } from '@shared/components/background-tasks-pill/background-tasks-pill';
import { StreakFlameIconComponent } from '@shared/components/streak-flame-icon/streak-flame-icon';
import { resolveStreakTier } from '@shared/utils/streak-tier.utils';
export { isPrimaryHeaderRoute } from '@core/utils/header-route.utils';

@Component({
  selector: 'app-top-header',
  standalone: true,
  imports: [
    RouterLink,
    BrandLogoComponent,
    LucideDynamicIcon,
    StreakFlameIconComponent,
    BackgroundTasksPillComponent,
  ],
  templateUrl: './top-header.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class TopHeaderComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly dockPosition = inject(DockPositionService);
  protected readonly backgroundTasks = inject(BackgroundTaskService);

  readonly currentStreak = input<number>(0);
  readonly hasReadToday = input<boolean>(false);

  readonly openSearch = output<void>();
  readonly openAddBook = output<void>();
  readonly openStreakModal = output<void>();

  protected readonly SearchIcon = LucideSearch;
  protected readonly PlusIcon = LucidePlus;

  protected readonly normalizedStreak = computed(() =>
    Number.isFinite(this.currentStreak()) ? Math.max(0, Math.floor(this.currentStreak())) : 0
  );

  protected readonly streakTier = computed(() => resolveStreakTier(this.normalizedStreak()));

  protected readonly showDesktopLogo = computed(
    () => this.dockPosition.desktopPosition() === 'bottom'
  );

  protected readonly isTopDock = computed(() => this.dockPosition.desktopPosition() === 'top');

  protected readonly streakAriaLabel = computed(() => {
    const days = this.normalizedStreak();
    const copy = this.i18n.t().topHeader;
    if (days >= 1) {
      return copy.streakAria.replace('{days}', String(days));
    }
    return copy.streakStartAria;
  });

  protected readonly streakLabel = computed(() => {
    const days = this.normalizedStreak();
    const copy = this.i18n.t().topHeader;
    if (days >= 1) {
      return copy.streakDays.replace('{days}', String(days));
    }
    return copy.streakStartHint;
  });

  protected readonly headerClasses = computed(() => {
    const mobileTop = this.dockPosition.mobilePosition() === 'top' ? 'top-20 mt-0' : 'top-0 -mt-4';
    const desktopTop =
      this.dockPosition.desktopPosition() === 'top' ? 'md:top-20 md:mt-0' : 'md:top-0 md:-mt-4';
    return `${mobileTop} ${desktopTop}`;
  });
}
