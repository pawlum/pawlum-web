import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { I18nService } from './i18n.service';
import { lazyI18nResolver } from './lazy-i18n.resolver';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

describe('lazyI18nResolver', () => {
  it('waits for all requested domains before activation', async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const ensureDomain = vi.fn().mockReturnValue(pending);
    TestBed.configureTestingModule({
      providers: [{ provide: I18nService, useValue: { ensureDomain } }],
    });
    const resolver = lazyI18nResolver('settings', 'analytics');
    const result = TestBed.runInInjectionContext(() =>
      resolver({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    ) as Promise<void>;
    let finished = false;
    void result.then(() => {
      finished = true;
    });
    await Promise.resolve();
    expect(finished).toBe(false);
    expect(ensureDomain.mock.calls.map(([domain]) => domain)).toEqual(['settings', 'analytics']);
    release();
    await result;
    expect(finished).toBe(true);
  });
});

describe('lazyI18nResolver with the real i18n service', () => {
  it('resolves concurrent routes across locale switches with both domains ready', async () => {
    const preloaded = globalThis.__pawlumTestI18n;
    delete globalThis.__pawlumTestI18n;
    localStorage.clear();
    try {
      TestBed.configureTestingModule({});
      const service = TestBed.inject(I18nService);
      const route = {} as ActivatedRouteSnapshot;
      const state = {} as RouterStateSnapshot;
      const resolve = lazyI18nResolver('settings', 'analytics');
      const first = TestBed.runInInjectionContext(() => resolve(route, state)) as Promise<void>;
      const second = TestBed.runInInjectionContext(() => resolve(route, state)) as Promise<void>;
      await Promise.all([first, second, service.setLocale('en')]);
      expect(service.locale()).toBe('en');
      expect(service.isDomainReady('settings')).toBe(true);
      expect(service.isDomainReady('analytics')).toBe(true);
      await service.setLocale('es');
      expect(service.isDomainReady('settings')).toBe(true);
      expect(service.isDomainReady('analytics')).toBe(true);
    } finally {
      globalThis.__pawlumTestI18n = preloaded;
      localStorage.clear();
    }
  });
});
