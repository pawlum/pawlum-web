import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { AboutI18n, ES_ABOUT } from '@core/i18n/domains/about.i18n';
import { I18nService } from '@core/i18n/i18n.service';
import type { SupportedLocale } from '@core/i18n/i18n.types';

/**
 * Route-scoped lazy dictionary service for `/about` so manifesto and legal copy
 * stays out of the initial `main` bundle.
 */
@Injectable()
export class AboutI18nService {
  private readonly i18n = inject(I18nService);
  private readonly dictionaries = signal<Partial<Record<SupportedLocale, AboutI18n>>>({
    es: ES_ABOUT,
  });
  private pendingEnLoad: Promise<void> | null = null;

  readonly t = computed<AboutI18n>(() => this.dictionaries()[this.i18n.locale()] ?? ES_ABOUT);

  constructor() {
    effect(() => {
      if (this.i18n.locale() === 'en' && !this.dictionaries().en) {
        void this.loadEnglish();
      }
    });
  }

  private async loadEnglish(): Promise<void> {
    if (this.pendingEnLoad) {
      return this.pendingEnLoad;
    }
    this.pendingEnLoad = import('@core/i18n/domains/about.en.i18n')
      .then(({ EN_ABOUT }) => {
        this.dictionaries.update((curr) => ({ ...curr, en: EN_ABOUT }));
      })
      .catch((error: unknown) => {
        console.warn('[AboutI18nService] Failed to lazy-load EN copy:', error);
      })
      .finally(() => {
        this.pendingEnLoad = null;
      });
    return this.pendingEnLoad;
  }
}
