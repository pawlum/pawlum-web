import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import { AnalyticsPresetsModalComponent } from './analytics-presets-modal';

describe('AnalyticsPresetsModalComponent', () => {
  let fixture: ComponentFixture<AnalyticsPresetsModalComponent>;
  let appPreferences: AppPreferencesService;
  let i18n: I18nService;
  let acquireScrollLockSpy: ReturnType<typeof vi.fn>;
  let releaseScrollLockSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    localStorage.clear();
    acquireScrollLockSpy = vi.fn();
    releaseScrollLockSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [AnalyticsPresetsModalComponent],
      providers: [
        {
          provide: UiStateService,
          useValue: {
            acquireScrollLock: acquireScrollLockSpy,
            releaseScrollLock: releaseScrollLockSpy,
          },
        },
      ],
    }).compileComponents();

    appPreferences = TestBed.inject(AppPreferencesService);
    i18n = TestBed.inject(I18nService);
    await i18n.setLocale('es');
    appPreferences.resetAnalyticsLayout();

    fixture = TestBed.createComponent(AnalyticsPresetsModalComponent);
    fixture.detectChanges();
  });

  it('acquires scroll lock on mount and releases it on destroy', () => {
    expect(acquireScrollLockSpy).toHaveBeenCalledTimes(1);
    fixture.destroy();
    expect(releaseScrollLockSpy).toHaveBeenCalledTimes(1);
  });

  it('renders all 5 builtin presets with counts and active badge in Spanish', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Plantillas del panel');
    expect(el.querySelector('[data-testid="preset-btn-editorial"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="preset-btn-minimalist"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="preset-btn-habits-focus"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="preset-btn-collector"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="preset-btn-deep-data"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="preset-active-badge-editorial"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="preset-custom-badge"]')).toBeNull();
    expect(el.textContent).toContain('17 widgets');
    expect(el.textContent).toContain('4 widgets');
    expect(el.textContent).toContain('7 widgets');
    expect(el.textContent).toContain('8 widgets');
    expect(el.textContent).toContain('Hábitos y ritmo');
    expect(el.textContent).toContain('Colección y sagas');
  });

  it('renders English copy when locale is switched to en', async () => {
    await i18n.setLocale('en');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Dashboard templates');
    expect(el.textContent).toContain('Active');
    expect(el.textContent).toContain('Habits & Pace');
    expect(el.textContent).toContain('Collection & Sagas');
  });

  it('shows custom badge when layout preset is custom', () => {
    appPreferences.setAnalyticsWidgetVisible('genre-distribution', false);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="preset-custom-badge"]')).not.toBeNull();
  });

  it('applies selected preset and emits closed for minimalist, habits-focus, and collector', () => {
    vi.useFakeTimers();
    try {
      const closedSpy = vi.fn();
      fixture.componentInstance.closed.subscribe(closedSpy);

      const minBtn = fixture.nativeElement.querySelector(
        '[data-testid="preset-btn-minimalist"]'
      ) as HTMLButtonElement;
      minBtn.click();
      fixture.detectChanges();
      expect(appPreferences.analyticsLayout().preset).toBe('minimalist');
      vi.advanceTimersByTime(180);

      const habitsBtn = fixture.nativeElement.querySelector(
        '[data-testid="preset-btn-habits-focus"]'
      ) as HTMLButtonElement;
      habitsBtn.click();
      fixture.detectChanges();
      expect(appPreferences.analyticsLayout().preset).toBe('habits-focus');
      vi.advanceTimersByTime(180);

      const collectorBtn = fixture.nativeElement.querySelector(
        '[data-testid="preset-btn-collector"]'
      ) as HTMLButtonElement;
      collectorBtn.click();
      fixture.detectChanges();
      expect(appPreferences.analyticsLayout().preset).toBe('collector');
      vi.advanceTimersByTime(180);

      expect(closedSpy).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('emits closed on Escape key', () => {
    vi.useFakeTimers();
    try {
      const closedSpy = vi.fn();
      fixture.componentInstance.closed.subscribe(closedSpy);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closedSpy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(180);
      expect(closedSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
