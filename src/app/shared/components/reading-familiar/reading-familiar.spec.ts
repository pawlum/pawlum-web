import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isReadingFamiliarVisible, resolveFamiliarMood } from '@core/models/reading-familiar.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ReadingFamiliarComponent } from './reading-familiar';
import {
  FAMILIAR_DRAG_THRESHOLD_PX,
  FAMILIAR_POSITION_STORAGE_KEY,
  clampFamiliarPosition,
  clearFamiliarPosition,
  readFamiliarPosition,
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

  it('toggles mobile popover and hides mobile chip when an overlay is active', () => {
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    const chip = root.querySelector(
      '[data-testid="reading-familiar-mobile-chip"]'
    ) as HTMLButtonElement;
    expect(chip).not.toBeNull();
    expect(chip.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('[data-testid="reading-familiar-mobile-popover"]')).toBeNull();

    chip.click();
    fixture.detectChanges();
    expect(chip.getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('[data-testid="reading-familiar-mobile-popover"]')).not.toBeNull();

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

      expect(desktop.style.left).toBe('188px');
      expect(desktop.style.top).toBe('224px');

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
});
