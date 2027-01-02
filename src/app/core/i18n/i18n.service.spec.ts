import { TestBed } from '@angular/core/testing';
import { I18nService } from './i18n.service';

const LOCALE_STORAGE_KEY = 'bookstack_locale_v1';

describe('I18nService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = 'es';
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should default to Spanish (es) when no locale is stored', () => {
    const service = TestBed.inject(I18nService);
    expect(service.locale()).toBe('es');
    expect(service.intlLocale()).toBe('es-ES');
    expect(service.t().nav.books).toBe('Libros');
  });

  it('should ignore unsupported saved locales and fall back to es', () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'fr');

    const service = TestBed.inject(I18nService);
    expect(service.locale()).toBe('es');
  });

  it('should update dictionary, intlLocale, document lang, and localStorage on setLocale', async () => {
    const service = TestBed.inject(I18nService);

    await service.setLocale('en');
    TestBed.flushEffects();

    expect(service.locale()).toBe('en');
    expect(service.intlLocale()).toBe('en-US');
    expect(service.t().nav.books).toBe('Books');
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
  });

  it('should preload persisted English dictionary via preloadInitialLocale', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    const service = TestBed.inject(I18nService);

    expect(service.locale()).toBe('en');
    await service.preloadInitialLocale();

    expect(service.t().nav.books).toBe('Books');
  });
});

describe('route-scoped dictionaries', () => {
  let testDictionaries: typeof globalThis.__pawlumTestI18n;

  beforeEach(() => {
    testDictionaries = globalThis.__pawlumTestI18n;
    globalThis.__pawlumTestI18n = undefined;
    localStorage.clear();
  });

  afterEach(() => {
    globalThis.__pawlumTestI18n = testDictionaries;
    localStorage.clear();
  });

  it('loads domains on demand and preserves active domains when switching locales', async () => {
    const service = TestBed.inject(I18nService);
    expect(service.isDomainReady('settings')).toBe(false);
    await Promise.all([service.ensureDomain('settings'), service.ensureDomain('settings')]);
    expect(service.isDomainReady('settings')).toBe(true);
    expect(service.t().settings.shortcutsCopy.toggleLabel).toBe('Personalizar atajos de teclado');
    expect(service.isDomainReady('reader')).toBe(false);
    await service.setLocale('en');
    expect(service.isDomainReady('settings')).toBe(true);
    expect(service.t().settings.shortcutsCopy.toggleLabel).toBe('Customize keyboard shortcuts');
    expect(service.isDomainReady('reader')).toBe(false);
    await service.ensureDomain('reader');
    expect(service.t().reader.readNowAction).toBe('Read now');
    await service.setLocale('es');
    expect(service.t().reader.readNowAction).toBe('Leer ahora');
  });
});
