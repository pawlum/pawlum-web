import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import type { SupportedLocale } from '@core/i18n/i18n.types';
import { AudiobookPlayerI18n, ES_AUDIOBOOK_PLAYER } from './audiobook-player.i18n';

/**
 * Lazy feature-scoped dictionary service so audiobook player copy adds 0 bytes
 * to the main application bundle.
 */
@Injectable({ providedIn: 'root' })
export class AudiobookPlayerI18nService {
  private readonly i18n = inject(I18nService);
  private readonly dictionaries = signal<Partial<Record<SupportedLocale, AudiobookPlayerI18n>>>({
    es: ES_AUDIOBOOK_PLAYER,
  });
  private pendingEnLoad: Promise<void> | null = null;

  readonly t = computed<AudiobookPlayerI18n>(
    () => this.dictionaries()[this.i18n.locale()] ?? ES_AUDIOBOOK_PLAYER
  );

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
    this.pendingEnLoad = import('./audiobook-player.en.i18n')
      .then(({ EN_AUDIOBOOK_PLAYER }) => {
        this.dictionaries.update((curr) => ({ ...curr, en: EN_AUDIOBOOK_PLAYER }));
      })
      .catch((error: unknown) => {
        console.warn('[AudiobookPlayerI18nService] Failed to lazy-load EN copy:', error);
      })
      .finally(() => {
        this.pendingEnLoad = null;
      });
    return this.pendingEnLoad;
  }
}
