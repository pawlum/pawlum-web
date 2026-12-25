import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ES_TRANSLATIONS } from '../i18n/es';
import { I18nService } from '../i18n/i18n.service';
import { SupportedLocale } from '../i18n/i18n.types';
import { BookstackTitleStrategy } from './bookstack-title.strategy';

function createRouterStateSnapshot(titleKey?: string): RouterStateSnapshot {
  const leafRoute = {
    title: titleKey,
    data: {},
    routeConfig: titleKey ? { title: titleKey } : {},
    firstChild: null,
  } as unknown as ActivatedRouteSnapshot;

  return {
    url: '/',
    root: {
      title: undefined,
      data: {},
      routeConfig: null,
      firstChild: leafRoute,
    } as unknown as ActivatedRouteSnapshot,
  } as RouterStateSnapshot;
}

describe('BookstackTitleStrategy', () => {
  let strategy: BookstackTitleStrategy;
  let titleService: Title;
  let localeSignal: ReturnType<typeof signal<SupportedLocale>>;
  let translationsSignal: ReturnType<typeof signal<typeof ES_TRANSLATIONS>>;

  beforeEach(() => {
    localeSignal = signal<SupportedLocale>('es');
    translationsSignal = signal(ES_TRANSLATIONS);

    TestBed.configureTestingModule({
      providers: [
        BookstackTitleStrategy,
        {
          provide: I18nService,
          useValue: {
            locale: localeSignal.asReadonly(),
            t: translationsSignal.asReadonly(),
          },
        },
      ],
    });

    strategy = TestBed.inject(BookstackTitleStrategy);
    titleService = TestBed.inject(Title);
  });

  it('sets localized Spanish route titles and updates reactively when language switches to English', () => {
    const buildTitleSpy = vi.spyOn(strategy, 'buildTitle').mockReturnValue('books');

    strategy.updateTitle(createRouterStateSnapshot('books'));
    expect(titleService.getTitle()).toBe('Biblioteca · Pawlum');

    translationsSignal.set({
      ...ES_TRANSLATIONS,
      routeTitles: {
        ...ES_TRANSLATIONS.routeTitles,
        books: 'Library',
      },
    });
    localeSignal.set('en');
    TestBed.flushEffects();

    expect(titleService.getTitle()).toBe('Library · Pawlum');
    buildTitleSpy.mockRestore();
  });

  it('supports dynamic book title prefix on reader route and clears it when navigating away', () => {
    const buildTitleSpy = vi.spyOn(strategy, 'buildTitle');
    buildTitleSpy.mockReturnValue('reader');

    strategy.updateTitle(createRouterStateSnapshot('reader'));
    expect(titleService.getTitle()).toBe('Lector · Pawlum');

    strategy.setDynamicTitlePrefix('El nombre del viento');
    expect(titleService.getTitle()).toBe('El nombre del viento · Pawlum');

    buildTitleSpy.mockReturnValue('stats');
    strategy.updateTitle(createRouterStateSnapshot('stats'));
    expect(titleService.getTitle()).toBe('Estadísticas · Pawlum');

    buildTitleSpy.mockRestore();
  });

  it('supports dynamic book title prefix on listen route', () => {
    const buildTitleSpy = vi.spyOn(strategy, 'buildTitle').mockReturnValue('listen');

    strategy.updateTitle(createRouterStateSnapshot('listen'));
    expect(titleService.getTitle()).toBe('Audiolibro · Pawlum');

    strategy.setDynamicTitlePrefix('Dune');
    expect(titleService.getTitle()).toBe('Dune · Pawlum');

    buildTitleSpy.mockRestore();
  });

  it('falls back to Pawlum when route has no title key', () => {
    const buildTitleSpy = vi.spyOn(strategy, 'buildTitle').mockReturnValue(undefined);

    strategy.updateTitle(createRouterStateSnapshot(undefined));
    expect(titleService.getTitle()).toBe('Pawlum');

    buildTitleSpy.mockRestore();
  });
});
