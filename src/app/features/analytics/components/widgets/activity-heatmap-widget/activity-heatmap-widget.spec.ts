import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { ThemeService } from '../../../../../core/services/theme.service';
import { AnalyticsService } from '../../../services/analytics.service';
import { ActivityHeatmapWidgetComponent } from './activity-heatmap-widget';

describe('ActivityHeatmapWidgetComponent', () => {
  let fixture: ComponentFixture<ActivityHeatmapWidgetComponent>;
  let analyticsService: AnalyticsService;
  let appPreferences: AppPreferencesService;
  let themeService: ThemeService;
  let booksSignal: ReturnType<typeof signal<Book[]>>;
  let logsSignal: ReturnType<typeof signal<ReadingLog[]>>;

  const createLog = (
    overrides: Partial<ReadingLog> & { id: string; date: string }
  ): ReadingLog => ({
    bookId: 'book-1',
    pagesRead: 25,
    createdAt: '2026-06-01T10:00:00.000Z',
    ...overrides,
  });

  const textOf = (el: Element | null): string =>
    (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

  beforeEach(async () => {
    localStorage.clear();
    booksSignal = signal<Book[]>([]);
    logsSignal = signal<ReadingLog[]>([]);

    await TestBed.configureTestingModule({
      imports: [ActivityHeatmapWidgetComponent],
      providers: [
        AnalyticsService,
        { provide: BooksService, useValue: { books: booksSignal.asReadonly() } },
        { provide: ReadingLogService, useValue: { readingLogs: logsSignal.asReadonly() } },
      ],
    }).compileComponents();

    analyticsService = TestBed.inject(AnalyticsService);
    appPreferences = TestBed.inject(AppPreferencesService);
    themeService = TestBed.inject(ThemeService);
    analyticsService.setReferenceDate(new Date('2026-06-15T12:00:00'));

    fixture = TestBed.createComponent(ActivityHeatmapWidgetComponent);
    fixture.detectChanges();
  });

  it('renders empty state when there is no activity in the period', () => {
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="heatmap-empty-state"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="heatmap-detail-bar"]')).toBeNull();
    expect(textOf(el.querySelector('[data-testid="heatmap-footer-active-days"]'))).toContain('0');
  });

  it('renders active cells with progressive intensity levels and updates detail bar on click/focus', () => {
    appPreferences.updatePreferences({ trackReadingTime: true });
    logsSignal.set([
      createLog({ id: 'l1', date: '2026-06-05', pagesRead: 10, timeSpentMinutes: 15 }),
      createLog({ id: 'l2', date: '2026-06-10', pagesRead: 80, timeSpentMinutes: 70 }),
      createLog({ id: 'l3', date: '2026-06-12', pagesRead: 35, timeSpentMinutes: 30 }),
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="heatmap-empty-state"]')).toBeNull();

    const lowCell = el.querySelector(
      '[data-testid="heatmap-cell-2026-06-05"]'
    ) as HTMLButtonElement | null;
    const peakCell = el.querySelector(
      '[data-testid="heatmap-cell-2026-06-10"]'
    ) as HTMLButtonElement | null;

    expect(lowCell).not.toBeNull();
    expect(peakCell).not.toBeNull();
    expect(lowCell?.tagName).toBe('BUTTON');
    expect(peakCell?.getAttribute('data-level')).toBe('4');
    expect(lowCell?.getAttribute('data-level')).toBe('1');
    expect(peakCell?.getAttribute('aria-label')).toContain('80 págs');
    expect(peakCell?.getAttribute('aria-label')).toContain('70 min');

    let emittedDate: string | null = null;
    const sub = fixture.componentInstance.daySelected.subscribe((cell) => {
      emittedDate = cell.date;
    });

    peakCell?.click();
    fixture.detectChanges();

    expect(emittedDate).toBe('2026-06-10');
    expect(peakCell?.getAttribute('aria-pressed')).toBe('true');
    const detailBar = el.querySelector('[data-testid="heatmap-detail-bar"]');
    expect(textOf(detailBar)).toContain('10/06/2026');
    expect(textOf(detailBar)).toContain('80 págs');
    expect(textOf(detailBar)).toContain('70 min');

    // Focus another cell previews it in the detail bar
    lowCell?.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(textOf(detailBar)).toContain('05/06/2026');
    expect(textOf(detailBar)).toContain('10 págs');

    sub.unsubscribe();
  });

  it('hides reading minutes in detail strip when showTimeMetrics is disabled', () => {
    appPreferences.updatePreferences({ trackReadingTime: false });
    logsSignal.set([
      createLog({ id: 'l1', date: '2026-06-10', pagesRead: 50, timeSpentMinutes: 45 }),
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const cell = el.querySelector(
      '[data-testid="heatmap-cell-2026-06-10"]'
    ) as HTMLButtonElement | null;
    cell?.click();
    fixture.detectChanges();

    const detailBar = el.querySelector('[data-testid="heatmap-detail-bar"]');
    expect(textOf(detailBar)).toContain('50 págs');
    expect(textOf(detailBar)).not.toContain('45 min');
    expect(el.querySelector('[data-testid="heatmap-estimated-badge"]')).toBeNull();
  });

  it('shows the Estimated badge in the detail strip for inferred-only days', () => {
    booksSignal.set([
      {
        id: 'book-inferred',
        title: 'Inferred Span Book',
        author: 'Author',
        totalPages: 100,
        currentPage: 100,
        status: 'completed',
        format: 'physical',
        startDate: '2026-06-01',
        endDate: '2026-06-04',
        createdAt: '2026-06-01T10:00:00.000Z',
        updatedAt: '2026-06-04T10:00:00.000Z',
      },
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const cell = el.querySelector(
      '[data-testid="heatmap-cell-2026-06-02"]'
    ) as HTMLButtonElement | null;
    cell?.click();
    fixture.detectChanges();

    const badge = el.querySelector('[data-testid="heatmap-estimated-badge"]');
    expect(badge).not.toBeNull();
    expect(textOf(badge)).toBe('Estimado');
  });

  it('uses --accent-primary token instead of --accent for all intensity levels', () => {
    const comp = fixture.componentInstance;
    for (const level of [1, 2, 3, 4] as const) {
      const color = comp.intensityColor(level);
      expect(color).toBeTruthy();
      expect(color).toContain('var(--accent-primary)');
      expect(color).not.toMatch(/var\(--accent\)/);
    }
    expect(comp.intensityColor(0)).toBeNull();
  });

  it('renders feline paw symbol cells and legend in feline theme while preserving interactivity', () => {
    themeService.setThemePack('feline');
    logsSignal.set([
      createLog({ id: 'l1', date: '2026-06-05', pagesRead: 10 }),
      createLog({ id: 'l2', date: '2026-06-10', pagesRead: 80 }),
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const section = el.querySelector('[data-testid="activity-heatmap-widget"]');
    expect(section?.getAttribute('data-cell-style')).toBe('paw');
    expect(el.querySelector('symbol#pawlum-heatmap-paw')).not.toBeNull();

    const activeCell = el.querySelector(
      '[data-testid="heatmap-cell-2026-06-10"]'
    ) as HTMLButtonElement | null;
    expect(activeCell?.getAttribute('data-level')).toBe('4');
    expect(activeCell?.className).toContain('border');
    expect(activeCell?.style.backgroundColor).toBeTruthy();
    expect(activeCell?.style.borderColor).toBeTruthy();
    const activeUse = activeCell?.querySelector('use[href="#pawlum-heatmap-paw"]');
    expect(activeUse).not.toBeNull();

    const activeSvg = activeCell?.querySelector('svg');
    expect(activeSvg?.getAttribute('style')).toContain('var(--accent-primary)');
    expect(activeSvg?.style.opacity).toBe('1');

    const lowCell = el.querySelector(
      '[data-testid="heatmap-cell-2026-06-05"]'
    ) as HTMLButtonElement | null;
    expect(lowCell?.getAttribute('data-level')).toBe('1');
    expect(lowCell?.className).toContain('border');
    expect(lowCell?.style.borderColor).toBeTruthy();
    expect(lowCell?.querySelector('svg')?.style.opacity).toBe('0.38');

    const inactiveCell = el.querySelector('[data-testid="heatmap-cell-2026-06-06"]');
    expect(inactiveCell?.tagName).toBe('SPAN');
    expect(inactiveCell?.getAttribute('data-level')).toBe('0');
    expect(inactiveCell?.className).toContain('border');
    expect(inactiveCell?.className).toContain('border-subtle');
    expect(inactiveCell?.querySelector('use[href="#pawlum-heatmap-paw"]')).not.toBeNull();

    const legend = el.querySelector('[data-testid="heatmap-legend"]');
    expect(legend?.querySelectorAll('use[href="#pawlum-heatmap-paw"]').length).toBe(5);

    let emittedDate: string | null = null;
    const sub = fixture.componentInstance.daySelected.subscribe((cell) => {
      emittedDate = cell.date;
    });
    activeCell?.click();
    fixture.detectChanges();
    expect(emittedDate).toBe('2026-06-10');
    expect(activeCell?.className).toContain('ring-2');
    expect(activeCell?.className).toContain('ring-accent');
    sub.unsubscribe();
  });

  it('renders square cells without paw symbols in editorial and minimal themes', () => {
    logsSignal.set([createLog({ id: 'l1', date: '2026-06-10', pagesRead: 40 })]);

    for (const pack of ['editorial', 'minimal'] as const) {
      themeService.setThemePack(pack);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const section = el.querySelector('[data-testid="activity-heatmap-widget"]');
      expect(section?.getAttribute('data-cell-style')).toBe('square');
      expect(el.querySelector('symbol#pawlum-heatmap-paw')).toBeNull();
      expect(el.querySelectorAll('use[href="#pawlum-heatmap-paw"]').length).toBe(0);

      const activeCell = el.querySelector(
        '[data-testid="heatmap-cell-2026-06-10"]'
      ) as HTMLButtonElement | null;
      expect(activeCell?.getAttribute('data-level')).toBe('4');
      expect(activeCell?.style.backgroundColor).toBeTruthy();
      expect(
        el.querySelector('[data-testid="heatmap-legend"]')?.querySelectorAll('span').length
      ).toBe(7);
    }
  });

  it('returns stepped paw opacities for all 5 intensity levels', () => {
    const comp = fixture.componentInstance;
    expect(comp.pawOpacity(0)).toBe(0.22);
    expect(comp.pawOpacity(1)).toBe(0.38);
    expect(comp.pawOpacity(2)).toBe(0.6);
    expect(comp.pawOpacity(3)).toBe(0.82);
    expect(comp.pawOpacity(4)).toBe(1);
  });

  it('renders 18x18px touch-friendly day cells in both feline and square themes', () => {
    logsSignal.set([createLog({ id: 'l1', date: '2026-06-10', pagesRead: 40 })]);

    themeService.setThemePack('feline');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const felineActive = el.querySelector('[data-testid="heatmap-cell-2026-06-10"]');
    const felineInactive = el.querySelector('[data-testid="heatmap-cell-2026-06-06"]');
    expect(felineActive?.className).toContain('h-[18px]');
    expect(felineActive?.className).toContain('w-[18px]');
    expect(felineInactive?.className).toContain('h-[18px]');
    expect(felineInactive?.className).toContain('w-[18px]');

    themeService.setThemePack('editorial');
    fixture.detectChanges();
    const squareActive = el.querySelector('[data-testid="heatmap-cell-2026-06-10"]');
    const squareInactive = el.querySelector('[data-testid="heatmap-cell-2026-06-06"]');
    expect(squareActive?.className).toContain('h-[18px]');
    expect(squareActive?.className).toContain('w-[18px]');
    expect(squareActive?.className).toContain('lg:w-full');
    expect(squareActive?.className).toContain('lg:aspect-square');
    expect(squareInactive?.className).toContain('h-[18px]');
    expect(squareInactive?.className).toContain('w-[18px]');

    const container = el.querySelector('[data-testid="heatmap-grid-container"]');
    expect(container?.className).toContain('min-w-max');
    expect(container?.className).toContain('lg:w-full');
  });

  it('localizes month axis labels (capitalized) and inspected dates for es and en', async () => {
    const i18n = TestBed.inject(I18nService);
    logsSignal.set([createLog({ id: 'l1', date: '2026-06-10', pagesRead: 40 })]);

    await i18n.setLocale('es');
    fixture.detectChanges();
    const esMonths = fixture.componentInstance.monthLabels().filter(Boolean);
    expect(esMonths).toContain('Ene');
    expect(esMonths).toContain('Jun');
    for (const label of esMonths) {
      expect(label.charAt(0)).toBe(label.charAt(0).toUpperCase());
      expect(label.endsWith('.')).toBe(false);
    }

    const cell = fixture.nativeElement.querySelector(
      '[data-testid="heatmap-cell-2026-06-10"]'
    ) as HTMLButtonElement;
    cell.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.inspectedDateLabel()).toBe('10/06/2026');
    expect(cell.getAttribute('aria-label')).toContain('10/06/2026');

    await i18n.setLocale('en');
    fixture.detectChanges();
    const enMonths = fixture.componentInstance.monthLabels().filter(Boolean);
    expect(enMonths).toContain('Jan');
    expect(enMonths).toContain('Jun');
    expect(fixture.componentInstance.inspectedDateLabel()).toBe('06/10/2026');
    expect(cell.getAttribute('aria-label')).toContain('06/10/2026');
  });
});
