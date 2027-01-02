import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideAlertTriangle,
  LucideCheckCircle2,
  LucideDynamicIcon,
  LucideLoader2,
} from '@core/icons/lucide-icons';
import { BackgroundTaskService } from '@core/services/background-task.service';
import type { DockPosition } from '@core/utils/dock-snap.utils';

@Component({
  selector: 'app-background-tasks-pill',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './background-tasks-pill.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'contents',
  },
})
export class BackgroundTasksPillComponent {
  protected readonly backgroundTasks = inject(BackgroundTaskService);
  protected readonly i18n = inject(I18nService);

  readonly variant = input<'header' | 'floating'>('header');
  readonly desktopDockPosition = input<DockPosition>('left');
  readonly mobileDockPosition = input<'bottom' | 'top'>('bottom');
  readonly hasMiniPlayer = input<boolean>(false);
  readonly isImmersiveRoute = input<boolean>(false);

  protected readonly LoaderIcon = LucideLoader2;
  protected readonly AlertIcon = LucideAlertTriangle;
  protected readonly CheckIcon = LucideCheckCircle2;

  protected readonly activeCount = computed(() => this.backgroundTasks.activeCount());
  protected readonly failedCount = computed(() => this.backgroundTasks.failedTasks().length);
  protected readonly aggregateProgress = computed(() => this.backgroundTasks.aggregateProgress());

  protected readonly visualState = computed<'running' | 'failed' | 'completed'>(() => {
    if (this.activeCount() > 0) {
      return 'running';
    }
    if (this.failedCount() > 0) {
      return 'failed';
    }
    return 'completed';
  });

  protected readonly activeIcon = computed(() => {
    switch (this.visualState()) {
      case 'running':
        return this.LoaderIcon;
      case 'failed':
        return this.AlertIcon;
      case 'completed':
        return this.CheckIcon;
    }
  });

  protected readonly testId = computed(() =>
    this.variant() === 'floating'
      ? 'background-tasks-pill-floating'
      : 'background-tasks-pill-header'
  );

  protected readonly ariaLabel = computed(() => {
    const copy = this.i18n.t().backgroundTasks;
    const count = this.activeCount();
    if (count > 0) {
      return copy.pillAriaActive.replace('{count}', String(count));
    }
    return copy.pillAriaIdle;
  });

  protected readonly compactLabel = computed(() => {
    if (this.visualState() === 'running') {
      return String(this.activeCount());
    }
    if (this.visualState() === 'failed') {
      return String(this.failedCount());
    }
    return String(this.backgroundTasks.completedTasks().length);
  });

  protected readonly fullLabel = computed(() => {
    const copy = this.i18n.t().backgroundTasks;
    const state = this.visualState();
    if (state === 'running') {
      const progress = this.aggregateProgress();
      if (progress !== null) {
        return `${this.activeCount()} · ${progress}%`;
      }
      return copy.pillCountLabel.replace('{count}', String(this.activeCount()));
    }
    if (state === 'failed') {
      return copy.pillFailedLabel.replace('{count}', String(this.failedCount()));
    }
    return copy.pillDoneLabel;
  });

  protected readonly stateClasses = computed(() => {
    switch (this.visualState()) {
      case 'running':
        return 'border-accent-border bg-accent-soft text-accent-soft-text hover:bg-accent-soft/80';
      case 'failed':
        return 'border-amber-500/40 bg-amber-500/15 text-amber-800 hover:bg-amber-500/20 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-200 dark:hover:bg-amber-400/20';
      case 'completed':
        return 'border-emerald-500/35 bg-emerald-500/12 text-emerald-800 hover:bg-emerald-500/20 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-200 dark:hover:bg-emerald-400/20';
    }
  });

  protected readonly floatingPositionClasses = computed(() => {
    if (this.variant() !== 'floating') {
      return '';
    }

    const immersive = this.isImmersiveRoute();
    const miniPlayer = this.hasMiniPlayer();
    const mobileBottom = immersive
      ? 'bottom-[max(1rem,env(safe-area-inset-bottom))]'
      : this.mobileDockPosition() === 'bottom'
        ? miniPlayer
          ? 'bottom-[max(10.25rem,calc(env(safe-area-inset-bottom)+9.5rem))]'
          : 'bottom-[max(5.25rem,calc(env(safe-area-inset-bottom)+4.5rem))]'
        : miniPlayer
          ? 'bottom-[max(6rem,calc(env(safe-area-inset-bottom)+5.25rem))]'
          : 'bottom-[max(1.25rem,env(safe-area-inset-bottom))]';

    const desktopHorizontal =
      !immersive && this.desktopDockPosition() === 'right'
        ? 'md:left-5 md:right-auto'
        : 'md:right-5 md:left-auto';

    const desktopBottom = immersive
      ? 'md:bottom-5'
      : this.desktopDockPosition() === 'bottom'
        ? miniPlayer
          ? 'md:bottom-[10.5rem]'
          : 'md:bottom-24'
        : miniPlayer
          ? 'md:bottom-[6.25rem]'
          : 'md:bottom-5';

    return `fixed right-3 z-40 shadow-lg backdrop-blur-md ${mobileBottom} ${desktopHorizontal} ${desktopBottom}`;
  });

  protected onToggle(): void {
    this.backgroundTasks.togglePanel();
  }
}
