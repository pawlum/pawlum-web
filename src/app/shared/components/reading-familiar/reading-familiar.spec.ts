import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isReadingFamiliarVisible, resolveFamiliarMood } from '@core/models/reading-familiar.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ReadingFamiliarComponent } from './reading-familiar';
import {
  FAMILIAR_DRAG_THRESHOLD_PX,
  FAMILIAR_HORIZONTAL_DOCK_OFFSET_PX,
  FAMILIAR_POSITION_STORAGE_KEY,
  clampFamiliarPosition,
  clearFamiliarPosition,
  computeToggledFamiliarPosition,
  readFamiliarPosition,
  resolveDockSafeMargins,
  resolveFamiliarHorizontalSide,
  resolveFamiliarVerticalSide,
  writeFamiliarPosition,
} from './reading-familiar-drag.utils';

function createPointerEvent(type: string, clientX: number, clientY: number, pointerId = 1): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    clientX: { value: clientX },
    clientY: { value: clientY },
    pointerId: { value: pointerId },
    pointerType: { value: 'mouse' },
    button: { value: 0 },
  });
  return event;
}

describe('ReadingFamiliarComponent', () => {
  let fixture: ComponentFixture<ReadingFamiliarComponent>;
  let appPreferences: AppPreferencesService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [ReadingFamiliarComponent],
    }).compileComponents();

    appPreferences = TestBed.inject(AppPreferencesService);
    fixture = TestBed.createComponent(ReadingFamiliarComponent);
  });

  it('resolves visibility rules for auto, always, hidden, and reader routes', () => {
    expect(isReadingFamiliarVisible('auto', 'feline', false)).toBe(true);
    expect(isReadingFamiliarVisible('auto', 'editorial', false)).toBe(true);
    expect(isReadingFamiliarVisible('auto', 'minimal', false)).toBe(true);

    expect(isReadingFamiliarVisible('always', 'editorial', false)).toBe(true);
    expect(isReadingFamiliarVisible('always', 'minimal', false)).toBe(true);
    expect(isReadingFamiliarVisible('hidden', 'feline', false)).toBe(false);
    expect(isReadingFamiliarVisible('hidden', 'editorial', false)).toBe(false);

    expect(isReadingFamiliarVisible('always', 'feline', true)).toBe(false);
    expect(isReadingFamiliarVisible('auto', 'feline', true)).toBe(false);
    expect(isReadingFamiliarVisible('auto', 'editorial', true)).toBe(false);
  });

  it('transitions mood states from sleeping to reading to celebrating based on real telemetry', () => {
    expect(
      resolveFamiliarMood({ todayPages: 0, todayMinutes: 0, activeBookTitle: null, streakDays: 0 })
    ).toBe('sleeping');
    expect(
      resolveFamiliarMood({
        todayPages: 12,
        todayMinutes: 15,
        activeBookTitle: 'Dune',
        streakDays: 2,
      })
    ).toBe('reading');
    expect(
      resolveFamiliarMood({
        todayPages: 32,
        todayMinutes: 20,
        activeBookTitle: 'Dune',
        streakDays: 5,
      })
    ).toBe('celebrating');
    expect(
      resolveFamiliarMood({
        todayPages: 10,
        todayMinutes: 35,
        activeBookTitle: 'Dune',
        streakDays: 5,
      })
    ).toBe('celebrating');
  });

  it('renders sleeping prompt when no activity today and shows real summary when active', () => {
    fixture.componentRef.setInput('snapshot', {
      todayPages: 0,
      todayMinutes: 0,
      activeBookTitle: null,
      streakDays: 0,
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const desktop = root.querySelector('[data-testid="reading-familiar-desktop"]');
    expect(desktop?.getAttribute('data-mood')).toBe('sleeping');
    expect(root.querySelector('[data-testid="reading-familiar-status"]')?.textContent).toContain(
      '¿Leemos unas páginas hoy?'
    );

    fixture.componentRef.setInput('snapshot', {
      todayPages: 24,
      todayMinutes: 18,
      activeBookTitle: 'Dune',
      streakDays: 3,
    });
    fixture.detectChanges();
    expect(desktop?.getAttribute('data-mood')).toBe('reading');
    expect(root.querySelector('[data-testid="reading-familiar-status"]')?.textContent).toContain(
      'Hoy: 18 min · 24 págs.'
    );
  });

  it('shows active book title when no session logged today', () => {
    fixture.componentRef.setInput('snapshot', {
      todayPages: 0,
      todayMinutes: 0,
      activeBookTitle: 'El gato que amaba los libros',
      streakDays: 1,
    });
    fixture.detectChanges();

    const status = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="reading-familiar-status"]'
    )?.textContent;
    expect(status).toContain('Continuando: El gato que amaba los libros');
  });

  it('persists desktop collapse and expand states with accurate aria-expanded', () => {
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    const collapseBtn = root.querySelector(
      '[data-testid="reading-familiar-collapse-btn"]'
    ) as HTMLButtonElement;
    expect(collapseBtn.getAttribute('aria-expanded')).toBe('true');

    collapseBtn.click();
    fixture.detectChanges();

    expect(appPreferences.readingFamiliarCollapsed()).toBe(true);
    const expandBtn = root.querySelector(
      '[data-testid="reading-familiar-expand-btn"]'
    ) as HTMLButtonElement;
    expect(expandBtn).not.toBeNull();
    expect(expandBtn.getAttribute('aria-expanded')).toBe('false');

    expandBtn.click();
    fixture.detectChanges();
    expect(appPreferences.readingFamiliarCollapsed()).toBe(false);
    expect(root.querySelector('[data-testid="reading-familiar-card"]')).not.toBeNull();
  });

  it('toggles mobile popover with full animated cat SVG + active book title and hides mobile chip when an overlay is active', () => {
    const actionSpy = vi.fn();
    fixture.componentInstance.actionRequested.subscribe(actionSpy);
    fixture.componentRef.setInput('snapshot', {
      todayPages: 0,
      todayMinutes: 0,
      activeBookTitle: null,
      streakDays: 0,
    });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    const chip = root.querySelector(
      '[data-testid="reading-familiar-mobile-chip"]'
    ) as HTMLButtonElement;
    expect(chip).not.toBeNull();
    expect(chip.classList.contains('h-11')).toBe(true);
    expect(chip.classList.contains('w-11')).toBe(true);
    expect(chip.getAttribute('aria-expanded')).toBe('false');
    expect(
      chip.querySelector('[data-testid="reading-familiar-mobile-chip-sleep-z"]')
    ).not.toBeNull();
    expect(root.querySelector('[data-testid="reading-familiar-mobile-popover"]')).toBeNull();

    // Expand in celebrating mood with active book title
    fixture.componentRef.setInput('snapshot', {
      todayPages: 40,
      todayMinutes: 35,
      activeBookTitle: 'Nacidos de la bruma',
      streakDays: 5,
    });
    chip.click();
    fixture.detectChanges();

    expect(chip.getAttribute('aria-expanded')).toBe('true');
    expect(chip.querySelector('[data-testid="reading-familiar-mobile-chip-sleep-z"]')).toBeNull();

    const popover = root.querySelector(
      '[data-testid="reading-familiar-mobile-popover"]'
    ) as HTMLElement;
    expect(popover).not.toBeNull();
    expect(popover.querySelector('svg[viewBox="0 0 56 56"]')).not.toBeNull();
    expect(popover.querySelector('.familiar-body')).not.toBeNull();
    expect(popover.querySelector('.familiar-ear-right')).not.toBeNull();
    expect(popover.querySelector('.familiar-yarn')).not.toBeNull();
    expect(
      popover.querySelector('[data-testid="reading-familiar-mobile-status"]')?.textContent
    ).toContain('Hoy: 35 min · 40 págs.');
    expect(
      popover.querySelector('[data-testid="reading-familiar-mobile-active-book"]')?.textContent
    ).toContain('Nacidos de la bruma');

    (
      popover.querySelector(
        '[data-testid="reading-familiar-mobile-action-btn"]'
      ) as HTMLButtonElement
    ).click();
    expect(actionSpy).toHaveBeenCalledTimes(1);

    (
      popover.querySelector(
        '[data-testid="reading-familiar-mobile-close-btn"]'
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="reading-familiar-mobile-popover"]')).toBeNull();

    fixture.componentRef.setInput('hasOverlayAbove', true);
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="reading-familiar-mobile"]')).toBeNull();
  });

  it('emits actionRequested when the primary companion button is clicked', () => {
    const spy = vi.fn();
    fixture.componentInstance.actionRequested.subscribe(spy);
    fixture.detectChanges();

    const btn = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="reading-familiar-action-btn"]'
    ) as HTMLButtonElement;
    btn.click();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('clamps positions strictly within viewport margins for negative, oversized, and tiny viewports', () => {
    expect(
      clampFamiliarPosition(
        { x: -50, y: -20 },
        { width: 300, height: 64 },
        { width: 1280, height: 720 }
      )
    ).toEqual({ x: 12, y: 12 });

    expect(
      clampFamiliarPosition(
        { x: 5000, y: 2000 },
        { width: 300, height: 64 },
        { width: 1280, height: 720 }
      )
    ).toEqual({ x: 968, y: 644 });

    expect(
      clampFamiliarPosition(
        { x: 200, y: 200 },
        { width: 320, height: 80 },
        { width: 280, height: 60 }
      )
    ).toEqual({ x: 12, y: 12 });
  });

  it('validates persisted coordinates with Zod and clears them cleanly', () => {
    expect(readFamiliarPosition()).toBeNull();

    localStorage.setItem(FAMILIAR_POSITION_STORAGE_KEY, '{bad-json');
    expect(readFamiliarPosition()).toBeNull();

    localStorage.setItem(FAMILIAR_POSITION_STORAGE_KEY, JSON.stringify({ x: -10, y: 50 }));
    expect(readFamiliarPosition()).toBeNull();

    localStorage.setItem(FAMILIAR_POSITION_STORAGE_KEY, JSON.stringify({ x: 99999, y: 50 }));
    expect(readFamiliarPosition()).toBeNull();

    expect(writeFamiliarPosition({ x: 120, y: 240 })).toBe(true);
    expect(readFamiliarPosition()).toEqual({ x: 120, y: 240 });

    clearFamiliarPosition();
    expect(readFamiliarPosition()).toBeNull();
  });

  it('treats pointer movement below drag threshold as a normal click without persisting position', () => {
    const spy = vi.fn();
    fixture.componentInstance.actionRequested.subscribe(spy);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const card = root.querySelector('[data-testid="reading-familiar-card"]') as HTMLElement;
    const actionBtn = root.querySelector(
      '[data-testid="reading-familiar-action-btn"]'
    ) as HTMLButtonElement;

    vi.spyOn(
      root.querySelector('[data-testid="reading-familiar-desktop"]') as HTMLElement,
      'getBoundingClientRect'
    ).mockReturnValue({
      left: 400,
      top: 500,
      width: 300,
      height: 64,
      right: 700,
      bottom: 564,
      x: 400,
      y: 500,
      toJSON: () => ({}),
    });

    card.dispatchEvent(createPointerEvent('pointerdown', 450, 520));
    window.dispatchEvent(
      createPointerEvent('pointermove', 450 + FAMILIAR_DRAG_THRESHOLD_PX - 2, 520)
    );
    window.dispatchEvent(
      createPointerEvent('pointerup', 450 + FAMILIAR_DRAG_THRESHOLD_PX - 2, 520)
    );
    actionBtn.click();
    fixture.detectChanges();

    expect(spy).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(FAMILIAR_POSITION_STORAGE_KEY)).toBeNull();
  });

  it('updates position, persists to localStorage, suppresses accidental click, and re-clamps on resize', () => {
    const spy = vi.fn();
    fixture.componentInstance.actionRequested.subscribe(spy);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const desktop = root.querySelector('[data-testid="reading-familiar-desktop"]') as HTMLElement;
    const card = root.querySelector('[data-testid="reading-familiar-card"]') as HTMLElement;
    const actionBtn = root.querySelector(
      '[data-testid="reading-familiar-action-btn"]'
    ) as HTMLButtonElement;

    vi.spyOn(desktop, 'getBoundingClientRect').mockReturnValue({
      left: 400,
      top: 300,
      width: 300,
      height: 64,
      right: 700,
      bottom: 364,
      x: 400,
      y: 300,
      toJSON: () => ({}),
    });

    const originalWidth = window.innerWidth;
    const originalHeight = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 720, configurable: true });

    try {
      card.dispatchEvent(createPointerEvent('pointerdown', 420, 320));
      window.dispatchEvent(createPointerEvent('pointermove', 620, 420));
      fixture.detectChanges();

      expect(desktop.getAttribute('data-dragging')).toBe('true');
      expect(desktop.getAttribute('data-custom-position')).toBe('true');
      expect(desktop.style.left).toBe('600px');
      expect(desktop.style.top).toBe('400px');
      expect(desktop.className).not.toContain('right-5');
      expect(desktop.className).not.toContain('bottom-5');

      window.dispatchEvent(createPointerEvent('pointerup', 620, 420));
      actionBtn.click();
      fixture.detectChanges();

      expect(spy).not.toHaveBeenCalled();
      expect(readFamiliarPosition()).toEqual({ x: 600, y: 400 });

      Object.defineProperty(window, 'innerWidth', { value: 500, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: 300, configurable: true });
      window.dispatchEvent(new Event('resize'));
      fixture.detectChanges();

      expect(desktop.style.left).toBe('252px');
      expect(desktop.style.top).toBe('216px');

      card.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      fixture.detectChanges();

      expect(desktop.getAttribute('data-custom-position')).toBeNull();
      expect(readFamiliarPosition()).toBeNull();
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: originalWidth, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: originalHeight, configurable: true });
    }
  });

  it('restores persisted position on initialization and renders legible line-clamp-2 active book title', () => {
    localStorage.setItem(FAMILIAR_POSITION_STORAGE_KEY, JSON.stringify({ x: 140, y: 180 }));
    const restoredFixture = TestBed.createComponent(ReadingFamiliarComponent);
    restoredFixture.componentRef.setInput('dockPosition', 'right');
    restoredFixture.componentRef.setInput('snapshot', {
      todayPages: 0,
      todayMinutes: 0,
      activeBookTitle: 'El nombre del viento: Edición especial ilustrada',
      streakDays: 2,
    });
    restoredFixture.detectChanges();

    const root = restoredFixture.nativeElement as HTMLElement;
    const desktop = root.querySelector('[data-testid="reading-familiar-desktop"]') as HTMLElement;
    const card = root.querySelector('[data-testid="reading-familiar-card"]') as HTMLElement;
    const status = root.querySelector('[data-testid="reading-familiar-status"]') as HTMLElement;

    expect(desktop.getAttribute('data-custom-position')).toBe('true');
    expect(desktop.style.left).toBe('140px');
    expect(desktop.style.top).toBe('180px');
    expect(card.className).toContain('w-[300px]');
    expect(card.className).toContain('sm:w-[320px]');
    expect(status.className).toContain('line-clamp-2');
    expect(status.className).not.toContain('truncate');
    expect(status.textContent).toContain('El nombre del viento: Edición especial ilustrada');
  });

  it('displays dedicated active book title line with line-clamp-2 when today activity exists', () => {
    fixture.componentRef.setInput('snapshot', {
      todayPages: 15,
      todayMinutes: 20,
      activeBookTitle: 'El archivo de las tormentas: El camino de los reyes',
      streakDays: 4,
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const bookEl = root.querySelector(
      '[data-testid="reading-familiar-active-book"]'
    ) as HTMLElement;
    expect(bookEl).not.toBeNull();
    expect(bookEl.className).toContain('line-clamp-2');
    expect(bookEl.textContent).toContain('El archivo de las tormentas: El camino de los reyes');
  });

  it('resolves closest horizontal and vertical viewport margins with bottom-right tie-breakers', () => {
    const vp = { width: 1280, height: 720 };
    const card = { width: 320, height: 72 };

    expect(resolveFamiliarHorizontalSide({ x: 20, y: 20 }, card, vp)).toBe('left');
    expect(resolveFamiliarVerticalSide({ x: 20, y: 20 }, card, vp)).toBe('top');

    expect(resolveFamiliarHorizontalSide({ x: 940, y: 620 }, card, vp)).toBe('right');
    expect(resolveFamiliarVerticalSide({ x: 940, y: 620 }, card, vp)).toBe('bottom');

    // Exact center defaults to bottom-right
    expect(resolveFamiliarHorizontalSide({ x: 480, y: 324 }, card, vp)).toBe('right');
    expect(resolveFamiliarVerticalSide({ x: 480, y: 324 }, card, vp)).toBe('bottom');
  });

  it('keeps the margin-side corner anchored when collapsing and expanding in any quadrant', () => {
    const vp = { width: 1280, height: 720 };
    const expanded = { width: 320, height: 72 };
    const collapsed = { width: 44, height: 44 };

    // Bottom-right: right & bottom edges remain pinned
    const collapsedBR = computeToggledFamiliarPosition(
      { x: 940, y: 620 },
      expanded,
      collapsed,
      vp,
      'right',
      'bottom'
    );
    expect(collapsedBR).toEqual({ x: 1216, y: 648 });
    expect(
      computeToggledFamiliarPosition(collapsedBR, collapsed, expanded, vp, 'right', 'bottom')
    ).toEqual({ x: 940, y: 620 });

    // Top-left: left & top edges remain pinned
    const collapsedTL = computeToggledFamiliarPosition(
      { x: 24, y: 24 },
      expanded,
      collapsed,
      vp,
      'left',
      'top'
    );
    expect(collapsedTL).toEqual({ x: 24, y: 24 });
    expect(
      computeToggledFamiliarPosition(collapsedTL, collapsed, expanded, vp, 'left', 'top')
    ).toEqual({ x: 24, y: 24 });

    // Clamps cleanly when expanding inward near edge
    expect(
      computeToggledFamiliarPosition({ x: 12, y: 12 }, collapsed, expanded, vp, 'right', 'bottom')
    ).toEqual({ x: 12, y: 12 });
  });

  it('flips card orientation and anchors expand/collapse inward based on nearest edge', () => {
    const originalWidth = window.innerWidth;
    const originalHeight = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 720, configurable: true });

    try {
      // Right-bottom (default / custom right position)
      localStorage.setItem(FAMILIAR_POSITION_STORAGE_KEY, JSON.stringify({ x: 940, y: 620 }));
      const rightFixture = TestBed.createComponent(ReadingFamiliarComponent);
      rightFixture.detectChanges();

      const rightRoot = rightFixture.nativeElement as HTMLElement;
      const rightDesktop = rightRoot.querySelector(
        '[data-testid="reading-familiar-desktop"]'
      ) as HTMLElement;
      const rightCard = rightRoot.querySelector(
        '[data-testid="reading-familiar-card"]'
      ) as HTMLElement;

      expect(rightDesktop.getAttribute('data-anchor-x')).toBe('right');
      expect(rightDesktop.getAttribute('data-anchor-y')).toBe('bottom');
      expect(rightCard.className).toContain('flex-row-reverse');
      expect(rightCard.style.transformOrigin).toBe('right bottom');

      vi.spyOn(rightDesktop, 'getBoundingClientRect').mockReturnValue({
        left: 940,
        top: 620,
        width: 320,
        height: 72,
        right: 1260,
        bottom: 692,
        x: 940,
        y: 620,
        toJSON: () => ({}),
      });

      (
        rightRoot.querySelector(
          '[data-testid="reading-familiar-collapse-btn"]'
        ) as HTMLButtonElement
      ).click();
      rightFixture.detectChanges();

      expect(rightDesktop.style.left).toBe('1216px');
      expect(rightDesktop.style.top).toBe('648px');
      expect(readFamiliarPosition()).toEqual({ x: 1216, y: 648 });

      vi.spyOn(rightDesktop, 'getBoundingClientRect').mockReturnValue({
        left: 1216,
        top: 648,
        width: 44,
        height: 44,
        right: 1260,
        bottom: 692,
        x: 1216,
        y: 648,
        toJSON: () => ({}),
      });

      (
        rightRoot.querySelector('[data-testid="reading-familiar-expand-btn"]') as HTMLButtonElement
      ).click();
      rightFixture.detectChanges();

      expect(rightDesktop.style.left).toBe('940px');
      expect(rightDesktop.style.top).toBe('620px');

      // Left-top position (dock moved to right so top-left corner is unobstructed)
      appPreferences.updatePreferences({ readingFamiliarCollapsed: false });
      localStorage.setItem(FAMILIAR_POSITION_STORAGE_KEY, JSON.stringify({ x: 24, y: 24 }));
      const leftFixture = TestBed.createComponent(ReadingFamiliarComponent);
      leftFixture.componentRef.setInput('dockPosition', 'right');
      leftFixture.detectChanges();

      const leftRoot = leftFixture.nativeElement as HTMLElement;
      const leftDesktop = leftRoot.querySelector(
        '[data-testid="reading-familiar-desktop"]'
      ) as HTMLElement;
      const leftCard = leftRoot.querySelector(
        '[data-testid="reading-familiar-card"]'
      ) as HTMLElement;

      expect(leftDesktop.getAttribute('data-anchor-x')).toBe('left');
      expect(leftDesktop.getAttribute('data-anchor-y')).toBe('top');
      expect(leftCard.className).not.toContain('flex-row-reverse');
      expect(leftCard.style.transformOrigin).toBe('left top');

      vi.spyOn(leftDesktop, 'getBoundingClientRect').mockReturnValue({
        left: 24,
        top: 24,
        width: 320,
        height: 72,
        right: 344,
        bottom: 96,
        x: 24,
        y: 24,
        toJSON: () => ({}),
      });

      (
        leftRoot.querySelector('[data-testid="reading-familiar-collapse-btn"]') as HTMLButtonElement
      ).click();
      leftFixture.detectChanges();

      expect(leftDesktop.style.left).toBe('24px');
      expect(leftDesktop.style.top).toBe('24px');
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: originalWidth, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: originalHeight, configurable: true });
    }
  });

  it('resolves dock-aware safe margins for all four edges and sidebar widths', () => {
    expect(resolveDockSafeMargins('left', 240)).toEqual({
      top: 12,
      right: 12,
      bottom: 12,
      left: 252,
    });
    expect(resolveDockSafeMargins('right', 68)).toEqual({
      top: 12,
      right: 80,
      bottom: 12,
      left: 12,
    });
    expect(resolveDockSafeMargins('top', 240)).toEqual({
      top: FAMILIAR_HORIZONTAL_DOCK_OFFSET_PX,
      right: 12,
      bottom: 12,
      left: 12,
    });
    expect(resolveDockSafeMargins('bottom', 240)).toEqual({
      top: 12,
      right: 12,
      bottom: FAMILIAR_HORIZONTAL_DOCK_OFFSET_PX,
      left: 12,
    });
  });

  it('dodges the dock non-destructively when dockPosition changes and restores original corner when moved away', () => {
    const originalWidth = window.innerWidth;
    const originalHeight = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 720, configurable: true });

    try {
      // User drags the cat to the top-left corner while the dock is on the bottom
      localStorage.setItem(FAMILIAR_POSITION_STORAGE_KEY, JSON.stringify({ x: 20, y: 20 }));
      const dodgeFixture = TestBed.createComponent(ReadingFamiliarComponent);
      dodgeFixture.componentRef.setInput('dockPosition', 'bottom');
      dodgeFixture.componentRef.setInput('sidebarCollapsed', false);
      dodgeFixture.detectChanges();

      const desktop = (dodgeFixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="reading-familiar-desktop"]'
      ) as HTMLElement;

      expect(desktop.style.left).toBe('20px');
      expect(desktop.style.top).toBe('20px');
      expect(desktop.className).toContain('z-30');

      // Moving the dock to the left shifts the cat clear of the 240px sidebar + 12px margin
      dodgeFixture.componentRef.setInput('dockPosition', 'left');
      dodgeFixture.detectChanges();

      expect(desktop.style.left).toBe('252px');
      expect(desktop.style.top).toBe('20px');
      expect(readFamiliarPosition()).toEqual({ x: 20, y: 20 });

      // Collapsing the sidebar reduces the required safe offset
      dodgeFixture.componentRef.setInput('sidebarCollapsed', true);
      dodgeFixture.detectChanges();

      expect(desktop.style.left).toBe('80px');

      // Moving the dock to the top pushes the cat below the horizontal dock safe offset
      dodgeFixture.componentRef.setInput('dockPosition', 'top');
      dodgeFixture.detectChanges();

      expect(desktop.style.left).toBe('20px');
      expect(desktop.style.top).toBe(`${FAMILIAR_HORIZONTAL_DOCK_OFFSET_PX}px`);
      expect(readFamiliarPosition()).toEqual({ x: 20, y: 20 });

      // Moving the dock away restores the user's saved corner
      dodgeFixture.componentRef.setInput('dockPosition', 'right');
      dodgeFixture.detectChanges();

      expect(desktop.style.left).toBe('20px');
      expect(desktop.style.top).toBe('20px');
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: originalWidth, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: originalHeight, configurable: true });
    }
  });

  it('elevates z-index above the dock while dragging and restores z-30 on release', () => {
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const desktop = root.querySelector('[data-testid="reading-familiar-desktop"]') as HTMLElement;
    const card = root.querySelector('[data-testid="reading-familiar-card"]') as HTMLElement;

    vi.spyOn(desktop, 'getBoundingClientRect').mockReturnValue({
      left: 400,
      top: 300,
      width: 320,
      height: 72,
      right: 720,
      bottom: 372,
      x: 400,
      y: 300,
      toJSON: () => ({}),
    });

    expect(desktop.className).toContain('z-30');
    expect(desktop.className).not.toContain('z-50');

    card.dispatchEvent(createPointerEvent('pointerdown', 420, 320));
    window.dispatchEvent(createPointerEvent('pointermove', 520, 320));
    fixture.detectChanges();

    expect(desktop.className).toContain('z-50');

    window.dispatchEvent(createPointerEvent('pointerup', 520, 320));
    fixture.detectChanges();

    expect(desktop.className).toContain('z-30');
    expect(desktop.className).not.toContain('z-50');
  });
});
