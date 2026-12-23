import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ThemeService } from '../../services/theme.service';
import { BrandLogoComponent } from './brand-logo';

describe('BrandLogoComponent', () => {
  let fixture: ComponentFixture<BrandLogoComponent>;
  let themeService: ThemeService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [BrandLogoComponent],
    }).compileComponents();

    themeService = TestBed.inject(ThemeService);
    themeService.reset();
    fixture = TestBed.createComponent(BrandLogoComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should render the Cat-Reading-Book SVG in color variant by default with accessible role', () => {
    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
    expect(svg).toBeTruthy();
    expect(svg.getAttribute('viewBox')).toBe('0 0 64 64');
    expect(svg.getAttribute('width')).toBe('32');
    expect(svg.getAttribute('height')).toBe('32');
    expect(svg.getAttribute('data-brand-variant')).toBe('color');
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Pawlum');
    expect(svg.getAttribute('aria-hidden')).toBeNull();
    expect(svg.querySelector('ellipse[cx="32"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Pawlum');
  });

  it('should support custom size and optional wordmark with aria-hidden SVG', () => {
    fixture.componentRef.setInput('size', 48);
    fixture.componentRef.setInput('showWordmark', true);
    fixture.detectChanges();

    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
    expect(svg.getAttribute('width')).toBe('48');
    expect(svg.getAttribute('height')).toBe('48');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('role')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Pawlum');
  });

  it('should stay in full-color variant across all theme packs when variant is auto', () => {
    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;

    themeService.setThemePack('minimal');
    fixture.detectChanges();
    expect(svg.getAttribute('data-brand-variant')).toBe('color');

    themeService.setThemePack('editorial');
    fixture.detectChanges();
    expect(svg.getAttribute('data-brand-variant')).toBe('color');

    themeService.setThemePack('feline');
    fixture.detectChanges();
    expect(svg.getAttribute('data-brand-variant')).toBe('color');
  });

  it('should respect explicit variant override regardless of active theme pack', () => {
    themeService.setThemePack('minimal');
    fixture.componentRef.setInput('variant', 'color');
    fixture.detectChanges();
    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
    expect(svg.getAttribute('data-brand-variant')).toBe('color');

    themeService.setThemePack('editorial');
    fixture.componentRef.setInput('variant', 'mono');
    fixture.detectChanges();
    expect(svg.getAttribute('data-brand-variant')).toBe('mono');
  });
});
