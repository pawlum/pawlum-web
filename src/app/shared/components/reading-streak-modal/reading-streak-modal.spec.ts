import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { UiStateService } from '@core/services/ui-state.service';
import { StreakInfo } from '@domain/books/models/book.model';
import { ReadingStreakModalComponent } from './reading-streak-modal';

describe('ReadingStreakModalComponent', () => {
  let fixture: ComponentFixture<ReadingStreakModalComponent>;
  let acquireLockSpy: ReturnType<typeof vi.fn>;
  let releaseLockSpy: ReturnType<typeof vi.fn>;

  const activeStreak: StreakInfo = {
    currentStreak: 12,
    longestStreak: 25,
    hasReadToday: true,
    weeklyActivity: [
      { dayIndex: 0, dayKey: 'mon', date: '2026-03-09', active: true, isToday: false },
      { dayIndex: 1, dayKey: 'tue', date: '2026-03-10', active: true, isToday: false },
      { dayIndex: 2, dayKey: 'wed', date: '2026-03-11', active: true, isToday: false },
      { dayIndex: 3, dayKey: 'thu', date: '2026-03-12', active: true, isToday: true },
      { dayIndex: 4, dayKey: 'fri', date: '2026-03-13', active: false, isToday: false },
      { dayIndex: 5, dayKey: 'sat', date: '2026-03-14', active: false, isToday: false },
      { dayIndex: 6, dayKey: 'sun', date: '2026-03-15', active: false, isToday: false },
    ],
  };

  beforeEach(async () => {
    localStorage.clear();
    acquireLockSpy = vi.fn();
    releaseLockSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [ReadingStreakModalComponent],
      providers: [
        provideRouter([]),
        {
          provide: UiStateService,
          useValue: {
            acquireScrollLock: acquireLockSpy,
            releaseScrollLock: releaseLockSpy,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReadingStreakModalComponent);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('acquires scroll lock on open, renders active streak details and 7 weekly pills, and releases on destroy', () => {
    fixture.componentRef.setInput('streakInfo', activeStreak);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(acquireLockSpy).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[role="dialog"]')?.getAttribute('aria-modal')).toBe('true');
    expect(root.querySelector('[data-streak-tier]')?.getAttribute('data-streak-tier')).toBe(
      'growing-flame'
    );
    expect(root.textContent).toContain('12');
    expect(root.textContent).toContain('25');
    expect(root.textContent).toContain('¡Lectura de hoy completada!');
    expect(root.querySelector('[data-testid="streak-modal-weekly-grid"]')?.children).toHaveLength(
      7
    );
    expect(
      root.querySelector('[data-testid="reading-streak-modal-stats-link"]')?.getAttribute('href')
    ).toBe('/stats');

    fixture.destroy();
    expect(releaseLockSpy).toHaveBeenCalledTimes(1);
  });

  it('renders dormant streak and keep-alive nudge states accurately', () => {
    fixture.componentRef.setInput('streakInfo', {
      ...activeStreak,
      currentStreak: 0,
      hasReadToday: false,
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-streak-tier]')?.getAttribute('data-streak-tier')).toBe(
      'dormant'
    );
    expect(root.querySelector('[data-testid="streak-keep-alive-nudge"]')).toBeNull();
    expect(root.textContent).toContain('Hoy es un gran día para encender tu primera chispa.');

    fixture.componentRef.setInput('streakInfo', {
      ...activeStreak,
      currentStreak: 5,
      hasReadToday: false,
    });
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="streak-keep-alive-nudge"]')).not.toBeNull();
  });

  it('closes on close button, Escape key, and guarded backdrop click', () => {
    vi.useFakeTimers();
    try {
      const closedSpy = vi.fn();
      fixture.componentInstance.closed.subscribe(closedSpy);
      fixture.componentRef.setInput('streakInfo', activeStreak);
      fixture.detectChanges();

      const root = fixture.nativeElement as HTMLElement;
      const closeBtn = root.querySelector(
        '[data-testid="reading-streak-modal-close"]'
      ) as HTMLButtonElement;
      closeBtn.click();
      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(1);
      expect(releaseLockSpy).toHaveBeenCalledTimes(1);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(2);

      const backdrop = root.querySelector(
        '[data-testid="reading-streak-modal-backdrop"]'
      ) as HTMLElement;
      // Click without pointerdown on backdrop must not close
      backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(2);

      // Pointerdown + click on backdrop closes modal
      backdrop.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('disables aura animation when reducedMotion is reduce', () => {
    const prefs = TestBed.inject(AppPreferencesService);
    prefs.setPreference('reducedMotion', 'system');
    fixture.componentRef.setInput('streakInfo', activeStreak);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.streak-aura-animated')
    ).not.toBeNull();

    prefs.setPreference('reducedMotion', 'reduce');
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.streak-aura-animated')
    ).toBeNull();
  });
});
