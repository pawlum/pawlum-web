import { TestBed } from '@angular/core/testing';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { AboutPage } from './about-page';

describe('AboutPage', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [AboutPage],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should render localized content in Spanish and update reactively when locale switches to English', async () => {
    const fixture = TestBed.createComponent(AboutPage);
    const i18n = TestBed.inject(I18nService);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Acerca de Pawlum');
    expect(root.textContent).toContain('Privacidad y Permisos del Dispositivo');
    expect(root.textContent).toContain('Aviso Legal, Licencia y Atribuciones');
    expect(root.textContent).toContain('Copyright © 2026 Aitor Gallego-Casilda Romero');
    expect(root.textContent).toContain('Open Library');
    expect(root.textContent).toContain('Google Books');
    expect(root.textContent).toContain('Apple Books');
    expect(root.textContent).toContain('Wikidata');
    expect(root.textContent).toContain('Internet Archive');
    expect(root.textContent).toContain('Crossref');
    expect(root.textContent).toContain('foliate-js');
    expect(root.textContent).toContain('zxing-wasm');
    expect(root.textContent).toContain('PBKDF2 + AES-GCM-256');
    for (const term of [
      'EPUB',
      'PDF',
      'MOBI',
      'AZW3',
      'KF8',
      'AZW',
      'FB2',
      'CBZ',
      'TXT',
      'MD',
      'HTML',
      'pdfjs-dist',
      'sql.js',
      'audiobookFiles',
      'settingsHandles',
      'es.wikipedia.org',
    ]) {
      expect(root.textContent).toContain(term);
    }
    expect(root.textContent).toContain('Aprende y deja aprender.');
    expect(root.textContent).toContain('Código fuente');
    expect(root.textContent).toContain('Web personal');

    await i18n.setLocale('en');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('h1')?.textContent?.trim()).toBe('About Pawlum');
    });
    expect(root.textContent).toContain('Local-First Manifesto');
    expect(root.textContent).toContain('Privacy & Device Permissions');
    expect(root.textContent).toContain('Legal Notice, License & Attributions');
    expect(root.textContent).toContain('AGPL-3.0');
    expect(root.textContent).toContain('Open Library');
    expect(root.textContent).toContain('Google Books');
    expect(root.textContent).toContain('Apple Books');
    expect(root.textContent).toContain('Wikidata');
    expect(root.textContent).toContain('Internet Archive');
    expect(root.textContent).toContain('Crossref');
    expect(root.textContent).toContain('foliate-js');
    expect(root.textContent).toContain('zxing-wasm');
    expect(root.textContent).toContain('PBKDF2 + AES-GCM-256');
    for (const term of [
      'EPUB',
      'PDF',
      'MOBI',
      'AZW3',
      'KF8',
      'AZW',
      'FB2',
      'CBZ',
      'TXT',
      'MD',
      'HTML',
      'pdfjs-dist',
      'sql.js',
      'audiobookFiles',
      'settingsHandles',
      'es.wikipedia.org',
    ]) {
      expect(root.textContent).toContain(term);
    }
    expect(root.textContent).toContain('Learn and let learn.');
    expect(root.textContent).toContain('Source Code');
    expect(root.textContent).toContain('Personal Website');
  });

  it('should render all four author profile external links with rel="noopener noreferrer"', () => {
    const fixture = TestBed.createComponent(AboutPage);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const expectedUrls = [
      'https://github.com/aitorgallegocr21',
      'https://aitorgallegocr21.github.io/personal-website/',
      'https://www.instagram.com/aitorgallegoo_cr/',
      'https://github.com/pawlum/pawlum-web',
    ];

    for (const url of expectedUrls) {
      const anchor = root.querySelector(`a[href="${url}"]`) as HTMLAnchorElement | null;
      expect(anchor).not.toBeNull();
      expect(anchor?.getAttribute('target')).toBe('_blank');
      expect(anchor?.getAttribute('rel')).toBe('noopener noreferrer');
    }
  });

  it('should render the official BrandLogoComponent in the hero header', () => {
    const fixture = TestBed.createComponent(AboutPage);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const brandLogo = root.querySelector('header app-brand-logo svg');
    expect(brandLogo).not.toBeNull();
  });

  it('should render an accessible GitHub issue feedback shortcut with bilingual text and aria-label', async () => {
    const fixture = TestBed.createComponent(AboutPage);
    const i18n = TestBed.inject(I18nService);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const feedbackLink = root.querySelector(
      '[data-testid="about-feedback-link"]'
    ) as HTMLAnchorElement | null;

    expect(feedbackLink).not.toBeNull();
    expect(feedbackLink?.getAttribute('href')).toBe(
      'https://github.com/pawlum/pawlum-web/issues/new/choose'
    );
    expect(feedbackLink?.getAttribute('target')).toBe('_blank');
    expect(feedbackLink?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(feedbackLink?.textContent?.trim()).toBe('Reportar un fallo o sugerir mejora');
    expect(feedbackLink?.getAttribute('aria-label')).toBe(
      'Abrir selector de issues de GitHub en una nueva pestaña para reportar un fallo o sugerir una mejora'
    );

    await i18n.setLocale('en');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(feedbackLink?.textContent?.trim()).toBe('Report a bug or suggest a feature');
    });
    expect(feedbackLink?.getAttribute('aria-label')).toBe(
      'Open GitHub issue chooser in a new tab to report a bug or suggest a feature'
    );
  });

  it('should render the local author avatar and fall back to AG initials if the image fails to load', () => {
    const fixture = TestBed.createComponent(AboutPage);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const img = root.querySelector(
      '[data-testid="about-author-avatar-frame"] img'
    ) as HTMLImageElement | null;
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe('assets/author-avatar.webp');
    expect(root.querySelector('[data-testid="about-author-avatar-fallback"]')).toBeNull();

    img?.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(root.querySelector('[data-testid="about-author-avatar-frame"] img')).toBeNull();
    const fallback = root.querySelector('[data-testid="about-author-avatar-fallback"]');
    expect(fallback?.textContent?.trim()).toBe('AG');
  });

  it('should render all 6 Open Source & Community quick-access links and the trademark disclaimer', async () => {
    const fixture = TestBed.createComponent(AboutPage);
    const i18n = TestBed.inject(I18nService);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const ossSection = root.querySelector('[data-testid="about-oss-section"]');
    expect(ossSection).not.toBeNull();

    const expectedOssUrls = [
      'https://github.com/pawlum/pawlum-web/blob/main/LICENSE',
      'https://github.com/pawlum/pawlum-web/blob/main/CONTRIBUTING.md',
      'https://github.com/pawlum/pawlum-web/blob/main/CODE_OF_CONDUCT.md',
      'https://github.com/pawlum/pawlum-web/blob/main/SECURITY.md',
      'https://github.com/pawlum/pawlum-web/issues/new/choose',
      'https://github.com/pawlum/pawlum-web/releases',
    ];

    for (const url of expectedOssUrls) {
      const link = ossSection?.querySelector(`a[href="${url}"]`) as HTMLAnchorElement | null;
      expect(link).not.toBeNull();
      expect(link?.getAttribute('target')).toBe('_blank');
      expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    }

    const disclaimer = root.querySelector('[data-testid="about-trademark-disclaimer"]');
    expect(disclaimer?.textContent).toContain('Goodreads, The StoryGraph y Calibre');

    await i18n.setLocale('en');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(disclaimer?.textContent).toContain('Goodreads, The StoryGraph, and Calibre');
    });
  });

  it('should render tech pills in a balanced full-width responsive grid', () => {
    const fixture = TestBed.createComponent(AboutPage);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const pillsGrid = root.querySelector('[data-testid="about-tech-pills"]') as HTMLElement;
    expect(pillsGrid).not.toBeNull();
    expect(pillsGrid.className).toContain('grid');
    expect(pillsGrid.className).toContain('grid-cols-2');
    expect(pillsGrid.className).toContain('sm:grid-cols-4');
    expect(pillsGrid.className).toContain('md:flex');

    const pills = Array.from(pillsGrid.querySelectorAll('span'));
    expect(pills.length).toBe(4);
    for (const pill of pills) {
      expect(pill.className).toContain('justify-center');
      expect(pill.className).toContain('w-full');
      expect(pill.className).toContain('md:w-auto');
    }
  });
});
