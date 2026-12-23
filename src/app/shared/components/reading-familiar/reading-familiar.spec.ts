import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isReadingFamiliarVisible, resolveFamiliarMood } from '@core/models/reading-familiar.model';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ReadingFamiliarComponent } from './reading-familiar';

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
});
