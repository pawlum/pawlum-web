import {
  FamiliarDragController,
  familiarAnchorClass,
  getFamiliarViewportSize,
  getFamiliarLocalStorage,
  estimateExpandedFamiliarSize,
  loadInitialFamiliarPosition,
} from './reading-familiar-position.utils';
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
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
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
  FamiliarHorizontalSide,
  FamiliarPosition,
  FamiliarSafeMargins,
  FamiliarSize,
  FamiliarVerticalSide,
  clampFamiliarPosition,
  clearFamiliarPosition,
  computeToggledFamiliarPosition,
  resolveDockSafeMargins,
  resolveFamiliarHorizontalSide,
  resolveFamiliarVerticalSide,
  writeFamiliarPosition,
} from './reading-familiar-drag.utils';

const COLLAPSED_FAMILIAR_SIZE: FamiliarSize = { width: 44, height: 44 };
const SIDEBAR_EXPANDED_WIDTH_PX = 240;
const SIDEBAR_COLLAPSED_WIDTH_PX = 68;

@Component({
  selector: 'app-reading-familiar',
  standalone: true,
  imports: [NgTemplateOutlet, LucideDynamicIcon],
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
  readonly sidebarCollapsed = input<boolean>(false);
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

  private lastExpandedSize: FamiliarSize | null = null;
  private readonly viewportSize = signal<FamiliarSize>(this.getViewportSize());

  private readonly dragController = new FamiliarDragController({
    document: this.document,
    getElement: () => this.desktopContainer()?.nativeElement,
    customPosition: this.customPosition,
    isDesktopCollapsed: () => this.isDesktopCollapsed(),
    isDragging: this.isDragging,
    getViewportSize: () => this.getViewportSize(),
    getLocalStorage: () => this.getLocalStorage(),
  });

  private readonly onWindowResize = (): void => {
    this.reclampCustomPosition();
  };

  constructor() {
    const win = this.document.defaultView;
    if (win) {
      win.addEventListener('resize', this.onWindowResize, { passive: true });
      this.destroyRef.onDestroy(() => {
        win.removeEventListener('resize', this.onWindowResize);
        this.dragController.destroy();
      });
    } else {
      this.destroyRef.onDestroy(() => {
        this.dragController.destroy();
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

  private readonly safeMargins = computed<FamiliarSafeMargins>(() => {
    const sidebarWidth = this.sidebarCollapsed()
      ? SIDEBAR_COLLAPSED_WIDTH_PX
      : SIDEBAR_EXPANDED_WIDTH_PX;
    return resolveDockSafeMargins(this.dockPosition(), sidebarWidth);
  });

  protected readonly effectiveCustomPosition = computed<FamiliarPosition | null>(() => {
    const pos = this.customPosition();
    if (!pos) {
      return null;
    }
    if (this.isDragging()) {
      return pos;
    }
    const vp = this.viewportSize();
    if (vp.width <= 0 || vp.height <= 0) {
      return pos;
    }
    return clampFamiliarPosition(pos, this.estimatedElementSize(), vp, this.safeMargins());
  });

  protected readonly horizontalSide = computed<FamiliarHorizontalSide>(() => {
    const pos = this.effectiveCustomPosition();
    if (!pos) {
      return 'right';
    }
    const vp = this.viewportSize();
    if (vp.width <= 0) {
      return 'right';
    }
    return resolveFamiliarHorizontalSide(pos, this.estimatedElementSize(), vp);
  });

  protected readonly verticalSide = computed<FamiliarVerticalSide>(() => {
    const pos = this.effectiveCustomPosition();
    if (!pos) {
      return 'bottom';
    }
    const vp = this.viewportSize();
    if (vp.height <= 0) {
      return 'bottom';
    }
    return resolveFamiliarVerticalSide(pos, this.estimatedElementSize(), vp);
  });

  protected readonly expandOrigin = computed<string>(
    () => `${this.horizontalSide()} ${this.verticalSide()}`
  );

  protected readonly desktopAnchorClass = computed(() =>
    familiarAnchorClass(this.customPosition(), this.hasOverlayAbove(), this.dockPosition())
  );

  protected readonly desktopHostClasses = computed<string>(() => {
    const layer = this.isDragging() ? 'z-50' : 'z-30';
    const base = `familiar-desktop-host fixed ${layer} hidden md:block`;
    const transition = this.isDragging() ? '' : 'transition-[left,top,bottom,right] duration-200';
    const anchor = this.desktopAnchorClass();
    return [base, transition, anchor].filter(Boolean).join(' ');
  });

  protected collapseDesktop(): void {
    const currentPos = this.effectiveCustomPosition();
    if (currentPos) {
      const currentSize = this.measureElementSize();
      this.lastExpandedSize = currentSize;
      const vp = this.getViewportSize();
      this.viewportSize.set(vp);
      const hSide = resolveFamiliarHorizontalSide(currentPos, currentSize, vp);
      const vSide = resolveFamiliarVerticalSide(currentPos, currentSize, vp);
      const nextPos = computeToggledFamiliarPosition(
        currentPos,
        currentSize,
        COLLAPSED_FAMILIAR_SIZE,
        vp,
        hSide,
        vSide,
        this.safeMargins()
      );
      this.customPosition.set(nextPos);
      writeFamiliarPosition(nextPos, this.getLocalStorage());
    }
    this.appPreferences.updatePreferences({ readingFamiliarCollapsed: true });
  }

  protected expandDesktop(event?: Event): void {
    if (this.dragController.consumeSuppressedClick()) {
      event?.preventDefault();
      event?.stopPropagation();
      return;
    }
    const currentPos = this.effectiveCustomPosition();
    if (currentPos) {
      const currentSize = this.measureElementSize();
      const vp = this.getViewportSize();
      this.viewportSize.set(vp);
      const targetSize = this.estimatedExpandedSize(vp);
      const hSide = resolveFamiliarHorizontalSide(currentPos, currentSize, vp);
      const vSide = resolveFamiliarVerticalSide(currentPos, currentSize, vp);
      const anchorRight = currentPos.x + currentSize.width;
      const anchorBottom = currentPos.y + currentSize.height;
      const nextPos = computeToggledFamiliarPosition(
        currentPos,
        currentSize,
        targetSize,
        vp,
        hSide,
        vSide,
        this.safeMargins()
      );
      this.customPosition.set(nextPos);
      writeFamiliarPosition(nextPos, this.getLocalStorage());
      this.appPreferences.updatePreferences({ readingFamiliarCollapsed: false });
      this.realignAfterExpand(hSide, vSide, currentPos.x, anchorRight, currentPos.y, anchorBottom);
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
    if (this.dragController.consumeSuppressedClick()) {
      event?.preventDefault();
      event?.stopPropagation();
      return;
    }
    this.actionRequested.emit();
  }

  protected onDesktopPointerDown(event: PointerEvent): void {
    this.dragController.start(event);
  }

  protected resetDesktopPosition(event?: Event): void {
    event?.stopPropagation();
    this.customPosition.set(null);
    clearFamiliarPosition(this.getLocalStorage());
  }

  private reclampCustomPosition(): void {
    const vp = this.getViewportSize();
    this.viewportSize.set(vp);
    const current = this.customPosition();
    if (!current) {
      return;
    }
    const elementSize = this.measureElementSize();
    const clamped = clampFamiliarPosition(current, elementSize, vp);
    if (clamped.x !== current.x || clamped.y !== current.y) {
      this.customPosition.set(clamped);
    }
  }

  private measureElementSize(): FamiliarSize {
    const hostEl = this.desktopContainer()?.nativeElement;
    const rect = hostEl?.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0) {
      return { width: rect.width, height: rect.height };
    }
    return this.estimatedElementSize();
  }

  private estimatedElementSize(): FamiliarSize {
    return this.isDesktopCollapsed()
      ? COLLAPSED_FAMILIAR_SIZE
      : this.estimatedExpandedSize(this.viewportSize());
  }

  private estimatedExpandedSize(vp: FamiliarSize): FamiliarSize {
    return estimateExpandedFamiliarSize(vp, this.lastExpandedSize);
  }

  private realignAfterExpand(
    hSide: FamiliarHorizontalSide,
    vSide: FamiliarVerticalSide,
    anchorLeft: number,
    anchorRight: number,
    anchorTop: number,
    anchorBottom: number
  ): void {
    queueMicrotask(() => {
      if (this.isDesktopCollapsed()) {
        return;
      }
      const pos = this.customPosition();
      const hostEl = this.desktopContainer()?.nativeElement;
      const rect = hostEl?.getBoundingClientRect();
      if (!pos || !rect || rect.width <= 0 || rect.height <= 0) {
        return;
      }
      this.lastExpandedSize = { width: rect.width, height: rect.height };
      const vp = this.getViewportSize();
      const targetX = hSide === 'right' ? anchorRight - rect.width : anchorLeft;
      const targetY = vSide === 'bottom' ? anchorBottom - rect.height : anchorTop;
      const aligned = clampFamiliarPosition(
        { x: targetX, y: targetY },
        { width: rect.width, height: rect.height },
        vp,
        this.safeMargins()
      );
      if (aligned.x !== pos.x || aligned.y !== pos.y) {
        this.customPosition.set(aligned);
        writeFamiliarPosition(aligned, this.getLocalStorage());
      }
    });
  }

  private loadInitialPosition(): FamiliarPosition | null {
    return loadInitialFamiliarPosition(
      this.getLocalStorage(),
      this.getViewportSize(),
      this.appPreferences.readingFamiliarCollapsed()
    );
  }

  private getViewportSize(): FamiliarSize {
    return getFamiliarViewportSize(this.document);
  }

  private getLocalStorage(): Storage | null {
    return getFamiliarLocalStorage(this.document);
  }
}
