import { DockPosition } from '@core/utils/dock-snap.utils';
import { WritableSignal } from '@angular/core';
import {
  FAMILIAR_DRAG_THRESHOLD_PX,
  FamiliarPosition,
  FamiliarSize,
  clampFamiliarPosition,
  writeFamiliarPosition,
  readFamiliarPosition,
} from './reading-familiar-drag.utils';

export class FamiliarDragController {
  constructor(
    private readonly deps: {
      document: Document;
      getElement: () => HTMLElement | undefined;
      customPosition: WritableSignal<FamiliarPosition | null>;
      isDesktopCollapsed: () => boolean;
      isDragging: WritableSignal<boolean>;
      getViewportSize: () => FamiliarSize;
      getLocalStorage: () => Storage | null;
    }
  ) {}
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

  start(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    const win = this.deps.document.defaultView;
    const hostEl = this.deps.getElement();
    if (!win || !hostEl) {
      return;
    }

    const rect = hostEl.getBoundingClientRect();
    this.dragPointerId = event.pointerId;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.dragOriginX = this.deps.customPosition()?.x ?? rect.left;
    this.dragOriginY = this.deps.customPosition()?.y ?? rect.top;
    this.dragElementWidth = rect.width > 0 ? rect.width : this.deps.isDesktopCollapsed() ? 44 : 300;
    this.dragElementHeight = rect.height > 0 ? rect.height : 44;
    this.dragMovedBeyondThreshold = false;
    this.suppressNextClick = false;

    this.attachDragListeners();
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
      this.deps.isDragging.set(true);
    }

    const viewport = this.deps.getViewportSize();
    const clamped = clampFamiliarPosition(
      { x: this.dragOriginX + dx, y: this.dragOriginY + dy },
      { width: this.dragElementWidth, height: this.dragElementHeight },
      viewport
    );
    this.deps.customPosition.set(clamped);
  }

  private handlePointerEnd(event: PointerEvent): void {
    if (this.dragPointerId === null || event.pointerId !== this.dragPointerId) {
      return;
    }
    const didDrag = this.dragMovedBeyondThreshold;
    const currentPos = this.deps.customPosition();

    this.dragPointerId = null;
    this.dragMovedBeyondThreshold = false;
    this.deps.isDragging.set(false);
    this.destroy();

    if (didDrag) {
      if (event.type === 'pointerup' && currentPos) {
        writeFamiliarPosition(currentPos, this.deps.getLocalStorage());
      }
      this.suppressNextClick = true;
      queueMicrotask(() => {
        this.suppressNextClick = false;
      });
    }
  }

  consumeSuppressedClick(): boolean {
    if (!this.suppressNextClick) {
      return false;
    }
    this.suppressNextClick = false;
    return true;
  }

  private attachDragListeners(): void {
    const win = this.deps.document.defaultView;
    if (!win || this.dragListenersBound) {
      return;
    }
    this.dragListenersBound = true;
    win.addEventListener('pointermove', this.onWindowPointerMove);
    win.addEventListener('pointerup', this.onWindowPointerEnd);
    win.addEventListener('pointercancel', this.onWindowPointerEnd);
  }

  destroy(): void {
    const win = this.deps.document.defaultView;
    if (!win || !this.dragListenersBound) {
      return;
    }
    this.dragListenersBound = false;
    win.removeEventListener('pointermove', this.onWindowPointerMove);
    win.removeEventListener('pointerup', this.onWindowPointerEnd);
    win.removeEventListener('pointercancel', this.onWindowPointerEnd);
  }
}

export function familiarAnchorClass(
  customPosition: FamiliarPosition | null,
  hasOverlayAbove: boolean,
  dockPosition: DockPosition
): string {
  if (customPosition !== null) {
    return '';
  }
  const bottom = hasOverlayAbove
    ? dockPosition === 'bottom'
      ? 'bottom-[10.5rem]'
      : 'bottom-[6.25rem]'
    : dockPosition === 'bottom'
      ? 'bottom-24'
      : 'bottom-5';
  const right =
    dockPosition === 'right' ? 'right-[calc(var(--sidebar-width,240px)+1.25rem)]' : 'right-5';
  return `${bottom} ${right}`;
}

export function loadInitialFamiliarPosition(
  storage: Storage | null,
  viewport: FamiliarSize,
  collapsed: boolean
): FamiliarPosition | null {
  const stored = readFamiliarPosition(storage);
  if (!stored) {
    return null;
  }
  if (viewport.width <= 0 || viewport.height <= 0) {
    return stored;
  }
  const approxSize = collapsed ? { width: 44, height: 44 } : { width: 300, height: 72 };
  return clampFamiliarPosition(stored, approxSize, viewport);
}

export function estimateExpandedFamiliarSize(
  vp: FamiliarSize,
  lastExpandedSize: FamiliarSize | null
): FamiliarSize {
  if (lastExpandedSize) {
    return lastExpandedSize;
  }
  const baseWidth = vp.width > 0 && vp.width < 640 ? 300 : 320;
  const width = vp.width > 0 ? Math.min(baseWidth, Math.max(200, vp.width - 32)) : baseWidth;
  return { width, height: 72 };
}

export function getFamiliarViewportSize(document: Document): { width: number; height: number } {
  const win = document.defaultView;
  return {
    width: win?.innerWidth ?? 0,
    height: win?.innerHeight ?? 0,
  };
}

export function getFamiliarLocalStorage(document: Document): Storage | null {
  try {
    return document.defaultView?.localStorage ?? null;
  } catch {
    return null;
  }
}
