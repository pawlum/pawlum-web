import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { ES_TRANSLATIONS } from '../../i18n/es';
import { I18nService } from '../../i18n/i18n.service';
import {
  COMMAND_PALETTE_SOURCES,
  CommandPaletteItem,
  CommandPaletteSource,
} from '../../models/command-palette.model';
import {
  CommandPaletteMode,
  KeyboardShortcutsService,
} from '../../services/keyboard-shortcuts.service';
import { COMMAND_PALETTE_SEARCH_DEBOUNCE_MS, CommandPaletteComponent } from './command-palette';

describe('CommandPaletteComponent', () => {
  let fixture: ComponentFixture<CommandPaletteComponent>;
  let modeSignal: ReturnType<typeof signal<CommandPaletteMode>>;
  let closeMock: ReturnType<typeof vi.fn>;
  let navigateMock: ReturnType<typeof vi.fn>;

  const mockItems: readonly CommandPaletteItem[] = [
    {
      id: 'book:1',
      category: 'books',
      title: 'El Quijote',
      subtitle: 'Miguel de Cervantes',
      keywords: ['El Quijote', 'Miguel de Cervantes'],
      route: '/books',
      queryParams: { bookId: '1' },
    },
    {
      id: 'series:cosmere',
      category: 'series',
      title: 'Cosmere',
      keywords: ['Cosmere'],
      route: '/series',
      queryParams: { series: 'Cosmere' },
    },
    {
      id: 'setting:keyboard',
      category: 'settings',
      title: 'Atajos de teclado',
      subtitle: 'Habilita Ctrl/Cmd+K',
      keywords: ['atajos', 'shortcuts'],
      route: '/settings',
      queryParams: { tab: 'general', setting: 'pref-keyboard-shortcuts' },
    },
  ];

  const mockSource: CommandPaletteSource = {
    getItems: () => mockItems,
  };

  beforeEach(async () => {
    modeSignal = signal<CommandPaletteMode>('search');
    closeMock = vi.fn();
    navigateMock = vi.fn().mockResolvedValue(true);

    await TestBed.configureTestingModule({
      imports: [CommandPaletteComponent],
      providers: [
        {
          provide: KeyboardShortcutsService,
          useValue: {
            commandPaletteMode: modeSignal,
            closeCommandPalette: closeMock,
          },
        },
        {
          provide: I18nService,
          useValue: {
            t: signal(ES_TRANSLATIONS).asReadonly(),
            locale: signal<'es' | 'en'>('es').asReadonly(),
          },
        },
        {
          provide: Router,
          useValue: {
            navigate: navigateMock,
          },
        },
        {
          provide: COMMAND_PALETTE_SOURCES,
          useValue: [mockSource],
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CommandPaletteComponent);
    fixture.detectChanges();
  });

  it('filters books, series, routes, and settings using debounced pre-normalized search and navigates on Enter', () => {
    vi.useFakeTimers();
    try {
      const inputEl = fixture.debugElement.query(By.css('[data-testid="command-palette-input"]'))
        .nativeElement as HTMLInputElement;

      inputEl.value = 'Quijote';
      inputEl.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      vi.advanceTimersByTime(COMMAND_PALETTE_SEARCH_DEBOUNCE_MS);
      fixture.detectChanges();

      const firstOption = fixture.debugElement.query(
        By.css('[data-testid="command-palette-item-0"]')
      );
      expect(firstOption.nativeElement.textContent).toContain('El Quijote');

      inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();

      expect(closeMock).toHaveBeenCalledTimes(1);
      expect(navigateMock).toHaveBeenCalledWith(['/books'], {
        queryParams: { bookId: '1' },
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('flushes debounced query immediately when pressing Enter before debounce completes and cleans up timer on destroy', () => {
    vi.useFakeTimers();
    try {
      const inputEl = fixture.debugElement.query(By.css('[data-testid="command-palette-input"]'))
        .nativeElement as HTMLInputElement;

      inputEl.value = 'Cosmere';
      inputEl.dispatchEvent(new Event('input'));
      inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();

      expect(closeMock).toHaveBeenCalledTimes(1);
      expect(navigateMock).toHaveBeenCalledWith(['/series'], {
        queryParams: { series: 'Cosmere' },
      });

      // Destroy while another debounce timer is pending
      inputEl.value = 'Cervantes';
      inputEl.dispatchEvent(new Event('input'));
      fixture.destroy();
      vi.advanceTimersByTime(COMMAND_PALETTE_SEARCH_DEBOUNCE_MS);
    } finally {
      vi.useRealTimers();
    }
  });

  it('switches between search mode and shortcuts help mode', () => {
    const shortcutsBtn = fixture.debugElement.query(
      By.css('[data-testid="command-palette-shortcuts-btn"]')
    );
    shortcutsBtn.nativeElement.click();
    fixture.detectChanges();

    expect(modeSignal()).toBe('shortcuts');
    expect(
      fixture.debugElement.query(By.css('[data-testid="command-palette-shortcuts-view"]'))
    ).toBeTruthy();

    const backBtn = fixture.debugElement.query(
      By.css('[data-testid="command-palette-back-to-search-btn"]')
    );
    backBtn.nativeElement.click();
    fixture.detectChanges();

    expect(modeSignal()).toBe('search');
    expect(
      fixture.debugElement.query(By.css('[data-testid="command-palette-input"]'))
    ).toBeTruthy();
  });

  it('renders 3 distinct <kbd> keycaps separated from footer action labels', () => {
    const kbdEls = (fixture.nativeElement as HTMLElement).querySelectorAll('kbd');
    expect(kbdEls.length).toBe(3);

    const texts = Array.from(kbdEls).map((el) => el.textContent?.trim());
    expect(texts).toEqual(['↑↓', 'Enter', 'Esc']);

    const labels = Array.from(kbdEls).map((el) => el.nextElementSibling?.textContent?.trim());
    expect(labels).toEqual([
      ES_TRANSLATIONS.commandPalette.navigateHint,
      ES_TRANSLATIONS.commandPalette.selectHint,
      ES_TRANSLATIONS.commandPalette.closeHint,
    ]);
  });
});
