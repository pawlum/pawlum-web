import type {} from './app/core/i18n/i18n.service';
import { ES_BOOKS } from './app/core/i18n/domains/books.i18n';
import { EN_BOOKS } from './app/core/i18n/domains/books.en.i18n';
import { ES_ANALYTICS } from './app/core/i18n/domains/analytics.i18n';
import { ES_EXPLORE } from './app/core/i18n/domains/explore.i18n';
import { ES_READER } from './app/core/i18n/domains/reader.i18n';
import { ES_SERIES } from './app/core/i18n/domains/series.i18n';
import { ES_SETTINGS } from './app/core/i18n/domains/settings.i18n';
import { EN_ANALYTICS } from './app/core/i18n/domains/analytics.en.i18n';
import { EN_EXPLORE } from './app/core/i18n/domains/explore.en.i18n';
import { EN_READER } from './app/core/i18n/domains/reader.en.i18n';
import { EN_SERIES } from './app/core/i18n/domains/series.en.i18n';
import { EN_SETTINGS } from './app/core/i18n/domains/settings.en.i18n';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, vi } from 'vitest';
import * as z from 'zod';

z.config({ jitless: true });

if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

if (typeof window !== 'undefined' && typeof window.IntersectionObserver !== 'function') {
  class MockIntersectionObserver implements IntersectionObserver {
    readonly root: Element | Document | null = null;
    readonly rootMargin = '0px';
    readonly scrollMargin = '0px';
    readonly thresholds: readonly number[] = [0];
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  }
  Object.defineProperty(window, 'IntersectionObserver', {
    writable: true,
    configurable: true,
    value: MockIntersectionObserver,
  });
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'indexedDB', {
    value: new IDBFactory(),
    writable: true,
    configurable: true,
  });
});

afterEach(() => {
  vi.useRealTimers();
  if (typeof localStorage !== 'undefined') {
    localStorage.clear();
  }
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.clear();
  }
});

globalThis.__pawlumTestI18n = {
  es: { ...ES_BOOKS, ...ES_ANALYTICS, ...ES_EXPLORE, ...ES_READER, ...ES_SERIES, ...ES_SETTINGS },
  en: { ...EN_BOOKS, ...EN_ANALYTICS, ...EN_EXPLORE, ...EN_READER, ...EN_SERIES, ...EN_SETTINGS },
};
