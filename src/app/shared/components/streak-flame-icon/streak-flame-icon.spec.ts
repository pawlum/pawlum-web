import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { StreakSvgVariant, resolveStreakTier } from '@shared/utils/streak-tier.utils';
import { StreakFlameIconComponent } from './streak-flame-icon';

describe('StreakFlameIconComponent', () => {
  let fixture: ComponentFixture<StreakFlameIconComponent>;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [StreakFlameIconComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(StreakFlameIconComponent);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it.each<{ days: number; expectedVariant: StreakSvgVariant }>([
    { days: 0, expectedVariant: 'ember' },
    { days: 2, expectedVariant: 'spark' },
    { days: 5, expectedVariant: 'small' },
    { days: 10, expectedVariant: 'medium' },
    { days: 20, expectedVariant: 'tall' },
    { days: 35, expectedVariant: 'bonfire' },
    { days: 75, expectedVariant: 'blaze' },
    { days: 120, expectedVariant: 'eternal' },
  ])(
    'renders SVG variant "$expectedVariant" for $days streak days with requested size',
    ({ days, expectedVariant }) => {
      fixture.componentRef.setInput('tier', resolveStreakTier(days));
      fixture.componentRef.setInput('size', 24);
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      const wrapper = host.querySelector('[data-flame-variant]');
      const svg = host.querySelector('svg');

      expect(wrapper?.getAttribute('data-flame-variant')).toBe(expectedVariant);
      expect(svg).not.toBeNull();
      expect(svg?.getAttribute('width')).toBe('24');
      expect(svg?.getAttribute('height')).toBe('24');
    }
  );

  it('disables animation class for dormant tier, animated=false, or reducedMotion=reduce', () => {
    const prefs = TestBed.inject(AppPreferencesService);
    prefs.setPreference('reducedMotion', 'system');

    fixture.componentRef.setInput('tier', resolveStreakTier(0));
    fixture.componentRef.setInput('animated', true);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.streak-flame-animated')
    ).toBeNull();

    fixture.componentRef.setInput('tier', resolveStreakTier(7));
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.streak-flame-animated')
    ).not.toBeNull();

    fixture.componentRef.setInput('animated', false);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.streak-flame-animated')
    ).toBeNull();

    fixture.componentRef.setInput('animated', true);
    prefs.setPreference('reducedMotion', 'reduce');
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.streak-flame-animated')
    ).toBeNull();
  });
});
