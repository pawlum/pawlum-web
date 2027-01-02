import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideActivity,
  LucideAlertTriangle,
  LucideArrowLeftRight,
  LucideBan,
  LucideBookOpen,
  LucideCheckCircle2,
  LucideDatabase,
  LucideDynamicIcon,
  LucideFolderSync,
  LucideHeadphones,
  LucideLoader2,
  LucideRotateCcw,
  LucideSparkles,
  LucideTrash2,
  LucideUpload,
  LucideX,
  type LucideIconData,
} from '@core/icons/lucide-icons';
import type {
  BackgroundTaskCategory,
  BackgroundTaskItem,
  BackgroundTaskStatus,
} from '@core/models/background-task.model';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { ThemeService } from '@core/services/theme.service';
import { UiStateService } from '@core/services/ui-state.service';
import type { DockPosition } from '@core/utils/dock-snap.utils';

@Component({
  selector: 'app-background-tasks-panel',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './background-tasks-panel.html',
  styleUrl: './background-tasks-panel.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'contents',
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class BackgroundTasksPanelComponent {
  protected readonly backgroundTasks = inject(BackgroundTaskService);
  protected readonly i18n = inject(I18nService);
  private readonly themeService = inject(ThemeService);
  private readonly uiState = inject(UiStateService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly closeBtn = viewChild<ElementRef<HTMLButtonElement>>('closeBtn');

  readonly anchoredToHeader = input<boolean>(false);
  readonly desktopDockPosition = input<DockPosition>('left');
  readonly mobileDockPosition = input<'bottom' | 'top'>('bottom');
  readonly hasMiniPlayer = input<boolean>(false);
  readonly isImmersiveRoute = input<boolean>(false);

  protected readonly CloseIcon = LucideX;
  protected readonly TrashIcon = LucideTrash2;
  protected readonly RetryIcon = LucideRotateCcw;
  protected readonly LoaderIcon = LucideLoader2;
  protected readonly AlertIcon = LucideAlertTriangle;
  protected readonly CheckIcon = LucideCheckCircle2;
  protected readonly BanIcon = LucideBan;

  protected readonly isFelineTheme = computed(() => this.themeService.themePack() === 'feline');
  protected readonly canClearFinished = computed(
    () => this.backgroundTasks.completedTasks().length > 0
  );

  protected readonly panelPositionClasses = computed(() => {
    const mobileSheet =
      'fixed inset-x-0 bottom-0 z-50 flex max-h-[75dvh] w-full flex-col rounded-t-3xl border border-subtle bg-surface pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl';

    if (this.anchoredToHeader()) {
      const desktopTop =
        this.desktopDockPosition() === 'top' ? 'md:top-[9.25rem]' : 'md:top-[4.25rem]';
      return `${mobileSheet} md:inset-x-auto md:right-6 md:bottom-auto md:max-h-[min(32rem,calc(100dvh-7rem))] md:w-[min(26rem,calc(100vw-2rem))] md:rounded-2xl md:pb-0 ${desktopTop}`;
    }

    const immersive = this.isImmersiveRoute();
    const miniPlayer = this.hasMiniPlayer();
    const desktopHorizontal =
      !immersive && this.desktopDockPosition() === 'right'
        ? 'md:left-5 md:right-auto'
        : 'md:right-5 md:left-auto';
    const desktopBottom = immersive
      ? 'md:bottom-[4.5rem]'
      : this.desktopDockPosition() === 'bottom'
        ? miniPlayer
          ? 'md:bottom-[14rem]'
          : 'md:bottom-[9.5rem]'
        : miniPlayer
          ? 'md:bottom-[9.75rem]'
          : 'md:bottom-[4.5rem]';

    return `${mobileSheet} md:inset-x-auto md:max-h-[min(32rem,calc(100dvh-7rem))] md:w-[min(26rem,calc(100vw-2rem))] md:rounded-2xl md:pb-0 ${desktopHorizontal} ${desktopBottom}`;
  });

  private isScrollLocked = false;

  constructor() {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 767px)').matches
    ) {
      this.uiState.acquireScrollLock();
      this.isScrollLocked = true;
    }

    afterNextRender(() => {
      this.closeBtn()?.nativeElement.focus();
    });

    this.destroyRef.onDestroy(() => {
      if (this.isScrollLocked) {
        this.uiState.releaseScrollLock();
        this.isScrollLocked = false;
      }
    });
  }

  protected onEscape(): void {
    this.backgroundTasks.closePanel();
  }

  protected onBackdropClick(): void {
    this.backgroundTasks.closePanel();
  }

  protected close(): void {
    this.backgroundTasks.closePanel();
  }

  protected clearFinished(): void {
    this.backgroundTasks.clearFinished();
  }

  protected cancelTask(id: string): void {
    this.backgroundTasks.cancelTask(id);
  }

  protected retryTask(id: string): void {
    this.backgroundTasks.retryTask(id);
  }

  protected dismissTask(id: string): void {
    this.backgroundTasks.dismissTask(id);
  }

  protected runAction(taskId: string, actionId: string): void {
    void this.backgroundTasks.runAction(taskId, actionId);
  }

  protected categoryIcon(category: BackgroundTaskCategory): LucideIconData {
    switch (category) {
      case 'backup':
        return LucideDatabase;
      case 'import':
        return LucideUpload;
      case 'folder-sync':
        return LucideFolderSync;
      case 'enrichment':
        return LucideSparkles;
      case 'converter':
        return LucideArrowLeftRight;
      case 'audiobook':
        return LucideHeadphones;
      case 'ereader':
        return LucideBookOpen;
      case 'other':
        return LucideActivity;
    }
  }

  protected statusLabel(status: BackgroundTaskStatus): string {
    const copy = this.i18n.t().backgroundTasks;
    switch (status) {
      case 'running':
        return copy.statusRunning;
      case 'completed':
        return copy.statusCompleted;
      case 'failed':
        return copy.statusFailed;
      case 'cancelled':
        return copy.statusCancelled;
    }
  }

  protected statusBadgeClass(status: BackgroundTaskStatus): string {
    switch (status) {
      case 'running':
        return 'bg-accent-soft text-accent-soft-text border-accent-border';
      case 'completed':
        return 'bg-emerald-500/12 text-emerald-800 border-emerald-500/30 dark:bg-emerald-400/15 dark:text-emerald-200 dark:border-emerald-400/30';
      case 'failed':
        return 'bg-amber-500/15 text-amber-800 border-amber-500/35 dark:bg-amber-400/15 dark:text-amber-200 dark:border-amber-400/35';
      case 'cancelled':
        return 'bg-surface-subtle text-ink-muted border-subtle';
    }
  }

  protected statusIcon(status: BackgroundTaskStatus): LucideIconData {
    switch (status) {
      case 'running':
        return this.LoaderIcon;
      case 'completed':
        return this.CheckIcon;
      case 'failed':
        return this.AlertIcon;
      case 'cancelled':
        return this.BanIcon;
    }
  }

  protected progressAriaLabel(task: BackgroundTaskItem): string {
    if (task.progress === null) {
      return `${task.title}: ${this.i18n.t().backgroundTasks.indeterminateProgress}`;
    }
    return `${task.title}: ${task.progress}%`;
  }
}
