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
