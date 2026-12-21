import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import {
  LucideArrowDown,
  LucideArrowUp,
  LucideBarChart2,
  LucideBook,
  LucideCompass,
  LucideDynamicIcon,
  LucideGitBranch,
  LucideGripHorizontal,
  LucideHome,
  LucideInfo,
  LucideLayers,
  LucideMoon,
  LucidePlus,
  LucideRedo2,
  LucideSettings,
  LucideSun,
  LucideUndo2,
} from '../../icons/lucide-icons';
import { I18nService } from '../../i18n/i18n.service';
import { DockPositionService } from '../../services/dock-position.service';
import { ThemeService } from '../../services/theme.service';
import { UiStateService } from '../../services/ui-state.service';
import { UndoHistoryService } from '../../services/undo-history.service';
import { detectSnapEdge } from '../../utils/dock-snap.utils';
import { BrandLogoComponent } from '../brand-logo/brand-logo';

@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, LucideDynamicIcon, BrandLogoComponent],
  templateUrl: './bottom-nav.html',
  styleUrl: './bottom-nav.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closeMenu()',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class BottomNavComponent implements OnDestroy {
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18nService);
  protected readonly uiState = inject(UiStateService);
  protected readonly themeService = inject(ThemeService);
  protected readonly dockPosition = inject(DockPositionService);
  protected readonly undoHistory = inject(UndoHistoryService);

  protected readonly Home = LucideHome;
  protected readonly Book = LucideBook;
  protected readonly Stats = LucideBarChart2;
  protected readonly Explore = LucideCompass;
  protected readonly Settings = LucideSettings;
  protected readonly About = LucideInfo;
  protected readonly Series = LucideLayers;
  protected readonly Plus = LucidePlus;
  protected readonly Sun = LucideSun;
  protected readonly Moon = LucideMoon;
  protected readonly Github = LucideGitBranch;
  protected readonly ArrowUp = LucideArrowUp;
  protected readonly ArrowDown = LucideArrowDown;
  protected readonly GripHorizontal = LucideGripHorizontal;
  protected readonly UndoIcon = LucideUndo2;
  protected readonly RedoIcon = LucideRedo2;

  protected readonly isMenuOpen = signal(false);
  protected readonly position = this.dockPosition.mobilePosition;
  protected readonly showUndoRedo = computed(
    () => this.undoHistory.canUndo() || this.undoHistory.canRedo()
  );
  protected readonly undoAriaLabel = computed(() => {
    const label = this.undoHistory.lastUndoLabel();
    const copy = this.i18n.t().undo;
    return label ? copy.undoWithActionAria.replace('{action}', label) : copy.undoAria;
  });
  protected readonly redoAriaLabel = computed(() => {
    const label = this.undoHistory.lastRedoLabel();
    const copy = this.i18n.t().undo;
    return label ? copy.redoWithActionAria.replace('{action}', label) : copy.redoAria;
  });

  protected readonly popoverAnimationClass = computed(() =>
    this.position() === 'top' ? 'dock-popover-top' : 'dock-popover-bottom'
  );

  private activePointerMove: ((event: PointerEvent) => void) | null = null;
  private activePointerUp: ((event: PointerEvent) => void) | null = null;

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationStart => event instanceof NavigationStart),
        takeUntilDestroyed()
      )
      .subscribe(() => {
        this.closeMenu();
      });
  }

  ngOnDestroy(): void {
    this.cleanupDragListeners();
    if (this.dockPosition.isDragging()) {
      this.dockPosition.endDrag(null, true);
    }
  }

  protected openCreate(): void {
    this.closeMenu();
    this.uiState.openCreateModal();
  }

  protected toggleMenu(event: Event): void {
    event.stopPropagation();
    this.isMenuOpen.update((open) => !open);
  }

  protected closeMenu(): void {
    this.isMenuOpen.set(false);
  }

  protected toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  protected toggleMobileEdge(): void {
    this.dockPosition.toggleMobilePosition();
    this.isMenuOpen.set(false);
  }

  protected openGitHub(): void {
    this.isMenuOpen.set(false);
    window.open('https://github.com/pawlum/pawlum-web', '_blank', 'noopener,noreferrer');
  }

  protected onDocumentClick(event: Event): void {
    if (!this.isMenuOpen()) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Element) || !target.closest('[data-mobile-menu-root]')) {
      this.isMenuOpen.set(false);
    }
  }

  protected onDragStart(event: PointerEvent): void {
    if (event.button !== 0 && event.pointerType === 'mouse') {
      return;
    }
    event.preventDefault();
    this.isMenuOpen.set(false);
    this.dockPosition.startDrag(this.position());

    this.activePointerMove = (moveEvent: PointerEvent) => {
      const edge = detectSnapEdge(
        moveEvent.clientX,
        moveEvent.clientY,
        Math.min(window.innerWidth, 767),
        window.innerHeight,
        48
      );
      if (edge === 'top' || edge === 'bottom') {
        this.dockPosition.updateDragPreview(edge);
      }
    };

    this.activePointerUp = (upEvent: PointerEvent) => {
      const edge =
        detectSnapEdge(
          upEvent.clientX,
          upEvent.clientY,
          Math.min(window.innerWidth, 767),
          window.innerHeight,
          48
        ) ?? this.dockPosition.snapPreviewPosition();
      this.dockPosition.endDrag(edge, true);
      this.cleanupDragListeners();
    };

    window.addEventListener('pointermove', this.activePointerMove);
    window.addEventListener('pointerup', this.activePointerUp);
    window.addEventListener('pointercancel', this.activePointerUp);
  }

  private cleanupDragListeners(): void {
    if (this.activePointerMove) {
      window.removeEventListener('pointermove', this.activePointerMove);
      this.activePointerMove = null;
    }
    if (this.activePointerUp) {
      window.removeEventListener('pointerup', this.activePointerUp);
      this.activePointerUp = null;
    }
  }
}
