import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import {
  LucideAlertCircle,
  LucideAlertTriangle,
  LucideCheckCircle2,
  LucideDynamicIcon,
  LucideInfo,
  LucideX,
} from '@core/icons/lucide-icons';
import { UiStateService } from '@core/services/ui-state.service';
import type { DockPosition } from '@core/utils/dock-snap.utils';

@Component({
  selector: 'app-global-toast',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './global-toast.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'contents',
  },
})
export class GlobalToastComponent {
  protected readonly uiState = inject(UiStateService);
  protected readonly i18n = inject(I18nService);

  readonly desktopDockPosition = input<DockPosition>('left');
  readonly mobileDockPosition = input<'top' | 'bottom'>('bottom');
  readonly sidebarCollapsed = input<boolean>(false);
  readonly hasMiniPlayer = input<boolean>(false);
  readonly hasFloatingTasksPill = input<boolean>(false);
  readonly isImmersiveRoute = input<boolean>(false);

  protected readonly CheckIcon = LucideCheckCircle2;
  protected readonly InfoIcon = LucideInfo;
  protected readonly WarningIcon = LucideAlertTriangle;
  protected readonly ErrorIcon = LucideAlertCircle;
  protected readonly CloseIcon = LucideX;

  protected readonly sidebarWidth = computed(() => (this.sidebarCollapsed() ? '68px' : '240px'));

  protected readonly toneIcon = computed(() => {
    switch (this.uiState.toastTone()) {
      case 'info':
        return this.InfoIcon;
      case 'warning':
        return this.WarningIcon;
      case 'error':
        return this.ErrorIcon;
      case 'success':
      case 'default':
        return this.CheckIcon;
    }
  });

  protected readonly cardToneClasses = computed(() => {
    switch (this.uiState.toastTone()) {
      case 'success':
        return 'border-emerald-500/35 ring-emerald-500/15 dark:border-emerald-400/35 dark:ring-emerald-400/15';
      case 'warning':
        return 'border-amber-500/40 ring-amber-500/15 dark:border-amber-400/40 dark:ring-amber-400/15';
      case 'error':
        return 'border-rose-500/40 ring-rose-500/15 dark:border-rose-400/40 dark:ring-rose-400/15';
      case 'info':
      case 'default':
        return 'border-accent-border/70 ring-accent-border/20';
    }
  });

  protected readonly badgeToneClasses = computed(() => {
    switch (this.uiState.toastTone()) {
      case 'success':
        return 'bg-emerald-500/14 text-emerald-700 dark:bg-emerald-400/16 dark:text-emerald-300';
      case 'warning':
        return 'bg-amber-500/15 text-amber-700 dark:bg-amber-400/16 dark:text-amber-300';
      case 'error':
        return 'bg-rose-500/15 text-rose-700 dark:bg-rose-400/16 dark:text-rose-300';
      case 'info':
      case 'default':
        return 'bg-accent-soft text-accent-soft-text';
    }
  });

  protected readonly wrapperPositionClasses = computed(() => {
    const immersive = this.isImmersiveRoute();
    const miniPlayer = this.hasMiniPlayer();
    const floatingPill = this.hasFloatingTasksPill();

    let mobileBottom: string;
    if (immersive) {
      mobileBottom = floatingPill
        ? 'bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+4rem))]'
        : 'bottom-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))]';
    } else if (this.mobileDockPosition() === 'bottom') {
      if (miniPlayer && floatingPill) {
        mobileBottom = 'bottom-[max(14rem,calc(env(safe-area-inset-bottom)+13.25rem))]';
      } else if (miniPlayer) {
        mobileBottom = 'bottom-[max(10.75rem,calc(env(safe-area-inset-bottom)+10rem))]';
      } else if (floatingPill) {
        mobileBottom = 'bottom-[max(9.25rem,calc(env(safe-area-inset-bottom)+8.5rem))]';
      } else {
        mobileBottom = 'bottom-[max(5.75rem,calc(env(safe-area-inset-bottom)+5rem))]';
      }
    } else if (miniPlayer && floatingPill) {
      mobileBottom = 'bottom-[max(10rem,calc(env(safe-area-inset-bottom)+9.25rem))]';
    } else if (miniPlayer) {
      mobileBottom = 'bottom-[max(6.5rem,calc(env(safe-area-inset-bottom)+5.75rem))]';
    } else if (floatingPill) {
      mobileBottom = 'bottom-[max(5rem,calc(env(safe-area-inset-bottom)+4.25rem))]';
    } else {
      mobileBottom = 'bottom-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))]';
    }

    let desktopBottom: string;
    if (immersive) {
      desktopBottom = 'md:bottom-6';
    } else if (this.desktopDockPosition() === 'bottom') {
      desktopBottom = miniPlayer ? 'md:bottom-[10.75rem]' : 'md:bottom-24';
    } else {
      desktopBottom = miniPlayer ? 'md:bottom-[6.5rem]' : 'md:bottom-6';
    }

    let desktopHorizontal = 'md:ml-0 md:mr-0';
    if (!immersive) {
      if (this.desktopDockPosition() === 'left') {
        desktopHorizontal = 'md:ml-[var(--sidebar-width)] md:mr-0';
      } else if (this.desktopDockPosition() === 'right') {
        desktopHorizontal = 'md:mr-[var(--sidebar-width)] md:ml-0';
      }
    }

    return `${mobileBottom} ${desktopBottom} ${desktopHorizontal}`;
  });
}
