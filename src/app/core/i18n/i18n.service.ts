import { Injectable, DOCUMENT, computed, effect, inject, signal } from '@angular/core';
import { ES_TRANSLATIONS } from './es';
import { CoreTranslationDictionary, SupportedLocale, TranslationDictionary } from './i18n.types';

const LOCALE_STORAGE_KEY = 'bookstack_locale_v1';
export type LazyI18nDomain = 'settings' | 'analytics' | 'reader' | 'explore' | 'series' | 'books';
type DomainDictionary = Partial<TranslationDictionary>;
type TestDictionaries = Partial<Record<SupportedLocale, DomainDictionary>>;

declare global {
  // Set only by the Vitest setup, never by the production application.
  var __pawlumTestI18n: TestDictionaries | undefined;
}

const domainLoaders: Record<
  SupportedLocale,
  Record<LazyI18nDomain, () => Promise<DomainDictionary>>
> = {
  es: {
    books: () => import('./domains/books.i18n').then((m) => m.ES_BOOKS),
    settings: () => import('./domains/settings.i18n').then((m) => m.ES_SETTINGS),
    analytics: () => import('./domains/analytics.i18n').then((m) => m.ES_ANALYTICS),
    reader: () => import('./domains/reader.i18n').then((m) => m.ES_READER),
    explore: () => import('./domains/explore.i18n').then((m) => m.ES_EXPLORE),
    series: () => import('./domains/series.i18n').then((m) => m.ES_SERIES),
  },
  en: {
    books: () => import('./domains/books.en.i18n').then((m) => m.EN_BOOKS),
    settings: () => import('./domains/settings.en.i18n').then((m) => m.EN_SETTINGS),
    analytics: () => import('./domains/analytics.en.i18n').then((m) => m.EN_ANALYTICS),
    reader: () => import('./domains/reader.en.i18n').then((m) => m.EN_READER),
    explore: () => import('./domains/explore.en.i18n').then((m) => m.EN_EXPLORE),
    series: () => import('./domains/series.en.i18n').then((m) => m.EN_SERIES),
  },
};

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly document = inject(DOCUMENT);
  private readonly pendingLoads = new Map<string, Promise<void>>();
  private readonly ready = signal<ReadonlySet<string>>(
    new Set(
      globalThis.__pawlumTestI18n
        ? ['es', 'en'].flatMap((locale) =>
            Object.keys(domainLoaders.es).map((domain) => `${locale}:${domain}`)
          )
        : []
    )
  );
  private readonly activeDomains = new Set<LazyI18nDomain>();
  private readonly loaded = signal<Partial<Record<SupportedLocale, DomainDictionary>>>(
    globalThis.__pawlumTestI18n ?? {}
  );
  private readonly cores = signal<Partial<Record<SupportedLocale, CoreTranslationDictionary>>>({
    es: ES_TRANSLATIONS,
  });
  private localeRequest = 0;

  readonly locale = signal<SupportedLocale>(this.getInitialLocale());
  readonly t = computed<TranslationDictionary>(
    () =>
      ({
        ...(this.cores()[this.locale()] ?? ES_TRANSLATIONS),
        ...this.loaded()[this.locale()],
      }) as TranslationDictionary
  );
  readonly intlLocale = computed<string>(() => (this.locale() === 'en' ? 'en-US' : 'es-ES'));

  constructor() {
    effect(() => {
      const activeLocale = this.locale();
      this.document.documentElement.lang = activeLocale;
      this.persistLocale(activeLocale);
    });
  }

  async preloadInitialLocale(): Promise<void> {
    await this.loadCore(this.locale());
  }

  async setLocale(locale: SupportedLocale): Promise<void> {
    const request = ++this.localeRequest;
    await this.loadCore(locale);
    // Domains can be activated while a locale switch is in flight.
    let loadedCount = -1;
    while (loadedCount !== this.activeDomains.size) {
      loadedCount = this.activeDomains.size;
      await Promise.all([...this.activeDomains].map((domain) => this.loadDomain(locale, domain)));
    }
    if (request === this.localeRequest) this.locale.set(locale);
  }

  async ensureDomain(domain: LazyI18nDomain): Promise<void> {
    this.activeDomains.add(domain);
    const locale = this.locale();
    await this.loadDomain(locale, domain);
    if (this.locale() !== locale) await this.loadDomain(this.locale(), domain);
  }

  isDomainReady(domain: LazyI18nDomain): boolean {
    return this.ready().has(`${this.locale()}:${domain}`);
  }

  private loadDomain(locale: SupportedLocale, domain: LazyI18nDomain): Promise<void> {
    if (this.ready().has(`${locale}:${domain}`)) return Promise.resolve();
    const key = `${locale}:${domain}`;
    const existing = this.pendingLoads.get(key);
    if (existing) return existing;
    const promise = domainLoaders[locale][domain]()
      .then((dictionary) => {
        this.loaded.update((current) => ({
          ...current,
          [locale]: { ...current[locale], ...dictionary },
        }));
        this.ready.update((current) => new Set([...current, key]));
      })
      .finally(() => this.pendingLoads.delete(key));
    this.pendingLoads.set(key, promise);
    return promise;
  }

  private async loadCore(locale: SupportedLocale): Promise<void> {
    if (this.cores()[locale]) return;
    const existing = this.pendingLoads.get(locale);
    if (existing) return existing;
    const promise = import('./en')
      .then(({ EN_TRANSLATIONS }) => {
        this.cores.update((current) => ({ ...current, en: EN_TRANSLATIONS }));
      })
      .finally(() => this.pendingLoads.delete(locale));
    this.pendingLoads.set(locale, promise);
    return promise;
  }

  private getInitialLocale(): SupportedLocale {
    try {
      const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
      return saved === 'es' || saved === 'en' ? saved : 'es';
    } catch {
      return 'es';
    }
  }

  private persistLocale(locale: SupportedLocale): void {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch (error) {
      console.warn('[I18nService] Failed to persist locale preference:', error);
    }
  }
}
