import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BooksService } from '@domain/books/services/books.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { CommandPaletteDataService } from './command-palette-data.service';

describe('CommandPaletteDataService', () => {
  it('loads settings on demand and shares concurrent preload requests', async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: BooksService, useValue: { books: signal([]) } },
        { provide: I18nService, useValue: { locale: signal('es') } },
      ],
    });
    const service = TestBed.inject(CommandPaletteDataService);
    expect(service.getItems().filter((item) => item.category === 'settings')).toHaveLength(0);
    const first = service.preload();
    expect(service.preload()).toBe(first);
    await first;
    expect(service.getItems().some((item) => item.category === 'settings')).toBe(true);
    expect(service.preload()).toBe(first);
  });
});

describe('CommandPaletteDataService', () => {
  it('indexes books and deduplicated series and loads localized settings on demand', async () => {
    const locale = signal<'es' | 'en'>('es');
    const books = signal([
      { id: '1', title: 'One', author: 'Writer', series: { name: 'Saga' } },
      { id: '2', title: 'Two', author: 'Writer', series: { name: 'saga' } },
    ]);
    TestBed.configureTestingModule({
      providers: [
        CommandPaletteDataService,
        { provide: I18nService, useValue: { locale } },
        { provide: BooksService, useValue: { books } },
      ],
    });
    const service = TestBed.inject(CommandPaletteDataService);
    expect(service.getItems().filter((item) => item.category === 'books')).toHaveLength(2);
    expect(service.getItems().filter((item) => item.category === 'series')).toHaveLength(1);
    expect(service.getItems().filter((item) => item.category === 'settings')).toHaveLength(0);
    const loading = service.preload();
    expect(service.preload()).toBe(loading);
    await loading;
    const spanish = service.getItems().find((item) => item.category === 'settings');
    expect(spanish).toBeDefined();
    locale.set('en');
    const english = service.getItems().find((item) => item.id === spanish?.id);
    expect(english?.title).not.toBe(spanish?.title);
    expect(english?.queryParams).toEqual(spanish?.queryParams);
  });
});
