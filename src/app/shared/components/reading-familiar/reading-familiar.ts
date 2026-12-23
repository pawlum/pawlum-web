import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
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
import {
  FAMILIAR_DRAG_THRESHOLD_PX,
  FamiliarPosition,
  clampFamiliarPosition,
  clearFamiliarPosition,
  readFamiliarPosition,
  writeFamiliarPosition,
} from './reading-familiar-drag.utils';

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
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);

  private readonly desktopContainer = viewChild<ElementRef<HTMLElement>>('desktopContainer');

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
  protected readonly customPosition = signal<FamiliarPosition | null>(this.loadInitialPosition());
  protected readonly isDragging = signal(false);

  private dragPointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOriginX = 0;
  private dragOriginY = 0;
  private dragElementWidth = 0;
  private dragElementHeight = 0;
  private dragMovedBeyondThreshold = false;
  private suppressNextClick = false;
  private dragListenersBound = false;

  private readonly onWindowPointerMove = (event: PointerEvent): void => {
    this.handlePointerMove(event);
  };
  private readonly onWindowPointerEnd = (event: PointerEvent): void => {
    this.handlePointerEnd(event);
  };
  private readonly onWindowResize = (): void => {
    this.reclampCustomPosition();
  };

  constructor() {
    const win = this.document.defaultView;
    if (win) {
      win.addEventListener('resize', this.onWindowResize, { passive: true });
      this.destroyRef.onDestroy(() => {
        win.removeEventListener('resize', this.onWindowResize);
        this.detachDragListeners();
      });
    } else {
      this.destroyRef.onDestroy(() => {
        this.detachDragListeners();
      });
    }
  }

  protected readonly mood = computed<FamiliarMoodState>(() => resolveFamiliarMood(this.snapshot()));

  protected readonly activeBookTitle = computed<string | null>(() => {
    const title = this.snapshot().activeBookTitle?.trim();
    return title ? title : null;
  });

  protected readonly hasTodayActivity = computed<boolean>(() => {
    const data = this.snapshot();
    return data.todayMinutes > 0 || data.todayPages > 0;
  });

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

  protected readonly desktopAnchorClass = computed<string>(() => {
    if (this.customPosition() !== null) {
      return '';
    }
    const bottom = this.hasOverlayAbove()
      ? this.dockPosition() === 'bottom'
        ? 'bottom-[10.5rem]'
        : 'bottom-[6.25rem]'
      : this.dockPosition() === 'bottom'
        ? 'bottom-24'
        : 'bottom-5';
    const right =
      this.dockPosition() === 'right'
        ? 'right-[calc(var(--sidebar-width,240px)+1.25rem)]'
        : 'right-5';
    return `${bottom} ${right}`;
  });

  protected readonly desktopHostClasses = computed<string>(() => {
    const base = 'familiar-desktop-host fixed z-30 hidden md:block';
    const transition =
      this.isDragging() || this.customPosition() !== null
        ? ''
        : 'transition-[bottom,right] duration-200';
    const anchor = this.desktopAnchorClass();
    return [base, transition, anchor].filter(Boolean).join(' ');
  });

  protected collapseDesktop(): void {
    this.appPreferences.updatePreferences({ readingFamiliarCollapsed: true });
  }

  protected expandDesktop(event?: Event): void {
    if (this.consumeSuppressedClick()) {
      event?.preventDefault();
      event?.stopPropagation();
      return;
    }
    this.appPreferences.updatePreferences({ readingFamiliarCollapsed: false });
  }

  protected toggleMobileExpanded(): void {
    this.isMobileExpanded.update((current) => !current);
  }

  protected closeMobilePopover(): void {
    this.isMobileExpanded.set(false);
  }

  protected onPrimaryAction(event?: Event): void {
    if (this.consumeSuppressedClick()) {
      event?.preventDefault();
      event?.stopPropagation();
      return;
    }
    this.actionRequested.emit();
  }

  protected onDesktopPointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    const win = this.document.defaultView;
    const hostEl = this.desktopContainer()?.nativeElement;
    if (!win || !hostEl) {
      return;
    }

    const rect = hostEl.getBoundingClientRect();
    this.dragPointerId = event.pointerId;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.dragOriginX = this.customPosition()?.x ?? rect.left;
    this.dragOriginY = this.customPosition()?.y ?? rect.top;
    this.dragElementWidth = rect.width > 0 ? rect.width : this.isDesktopCollapsed() ? 44 : 300;
    this.dragElementHeight = rect.height > 0 ? rect.height : 44;
    this.dragMovedBeyondThreshold = false;
    this.suppressNextClick = false;

    this.attachDragListeners();
  }

  protected resetDesktopPosition(event?: Event): void {
    event?.stopPropagation();
    this.customPosition.set(null);
    clearFamiliarPosition(this.getLocalStorage());
  }

  private handlePointerMove(event: PointerEvent): void {
    if (this.dragPointerId === null || event.pointerId !== this.dragPointerId) {
      return;
    }
    const dx = event.clientX - this.dragStartX;
    const dy = event.clientY - this.dragStartY;

    if (!this.dragMovedBeyondThreshold) {
      if (Math.hypot(dx, dy) < FAMILIAR_DRAG_THRESHOLD_PX) {
        return;
      }
      this.dragMovedBeyondThreshold = true;
      this.isDragging.set(true);
    }

    const viewport = this.getViewportSize();
    const clamped = clampFamiliarPosition(
      { x: this.dragOriginX + dx, y: this.dragOriginY + dy },
      { width: this.dragElementWidth, height: this.dragElementHeight },
      viewport
    );
    this.customPosition.set(clamped);
  }

  private handlePointerEnd(event: PointerEvent): void {
    if (this.dragPointerId === null || event.pointerId !== this.dragPointerId) {
      return;
    }
    const didDrag = this.dragMovedBeyondThreshold;
    const currentPos = this.customPosition();

    this.dragPointerId = null;
    this.dragMovedBeyondThreshold = false;
    this.isDragging.set(false);
    this.detachDragListeners();

    if (didDrag) {
      if (event.type === 'pointerup' && currentPos) {
        writeFamiliarPosition(currentPos, this.getLocalStorage());
      }
      this.suppressNextClick = true;
      queueMicrotask(() => {
        this.suppressNextClick = false;
      });
    }
  }

  private consumeSuppressedClick(): boolean {
    if (!this.suppressNextClick) {
      return false;
    }
    this.suppressNextClick = false;
    return true;
  }

  private attachDragListeners(): void {
    const win = this.document.defaultView;
    if (!win || this.dragListenersBound) {
      return;
    }
    this.dragListenersBound = true;
    win.addEventListener('pointermove', this.onWindowPointerMove);
    win.addEventListener('pointerup', this.onWindowPointerEnd);
    win.addEventListener('pointercancel', this.onWindowPointerEnd);
  }

  private detachDragListeners(): void {
    const win = this.document.defaultView;
    if (!win || !this.dragListenersBound) {
      return;
    }
    this.dragListenersBound = false;
    win.removeEventListener('pointermove', this.onWindowPointerMove);
    win.removeEventListener('pointerup', this.onWindowPointerEnd);
    win.removeEventListener('pointercancel', this.onWindowPointerEnd);
  }

  private reclampCustomPosition(): void {
    const current = this.customPosition();
    if (!current) {
      return;
    }
    const hostEl = this.desktopContainer()?.nativeElement;
    const rect = hostEl?.getBoundingClientRect();
    const elementSize = {
      width: rect && rect.width > 0 ? rect.width : this.isDesktopCollapsed() ? 44 : 300,
      height: rect && rect.height > 0 ? rect.height : 44,
    };
    const clamped = clampFamiliarPosition(current, elementSize, this.getViewportSize());
    if (clamped.x !== current.x || clamped.y !== current.y) {
      this.customPosition.set(clamped);
    }
  }

  private loadInitialPosition(): FamiliarPosition | null {
    const stored = readFamiliarPosition(this.getLocalStorage());
    if (!stored) {
      return null;
    }
    const viewport = this.getViewportSize();
    if (viewport.width <= 0 || viewport.height <= 0) {
      return stored;
    }
    const approxSize = this.appPreferences.readingFamiliarCollapsed()
      ? { width: 44, height: 44 }
      : { width: 300, height: 72 };
    return clampFamiliarPosition(stored, approxSize, viewport);
  }

  private getViewportSize(): { width: number; height: number } {
    const win = this.document.defaultView;
    return {
      width: win?.innerWidth ?? 0,
      height: win?.innerHeight ?? 0,
    };
  }

  private getLocalStorage(): Storage | null {
    try {
      return this.document.defaultView?.localStorage ?? null;
    } catch {
      return null;
    }
  }
}
