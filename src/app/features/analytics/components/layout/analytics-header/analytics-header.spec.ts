import { signal } from '@angular/core';
import { ComponentFixture, DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { UiStateService } from '../../../../../core/services/ui-state.service';
import { Book, ReadingLog } from '@domain/books/models/book.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { StatsPage } from '../../../pages/stats-page/stats-page';
import { AnalyticsService } from '../../../services/analytics.service';
import { AnalyticsHeaderComponent } from './analytics-header';

describe('AnalyticsHeaderComponent', () => {
  let fixture: ComponentFixture<AnalyticsHeaderComponent>;
  let analyticsService: AnalyticsService;
  let booksSignal: ReturnType<typeof signal<Book[]>>;
  let logsSignal: ReturnType<typeof signal<ReadingLog[]>>;

  const createBook = (overrides: Partial<Book> & { id: string; title: string }): Book => ({
    author: 'Default Author',
    totalPages: 250,
    currentPage: 0,
    status: 'pending',
    format: 'Físico',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  });

  beforeEach(async () => {
    localStorage.clear();
    booksSignal = signal<Book[]>([]);
    logsSignal = signal<ReadingLog[]>([]);

    await TestBed.configureTestingModule({
      imports: [AnalyticsHeaderComponent],
      providers: [
        AnalyticsService,
        { provide: BooksService, useValue: { books: booksSignal.asReadonly() } },
        { provide: ReadingLogService, useValue: { readingLogs: logsSignal.asReadonly() } },
      ],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
    }).compileComponents();

    analyticsService = TestBed.inject(AnalyticsService);
    analyticsService.setReferenceDate(new Date('2026-11-13T12:00:00'));

    fixture = TestBed.createComponent(AnalyticsHeaderComponent);
    fixture.detectChanges();
  });

  it('renders title, subtitle, and period buttons with aria-pressed states', () => {
    const el = fixture.nativeElement as HTMLElement;
    const h1 = el.querySelector('h1');
    const currentYearBtn = el.querySelector(
      '[data-testid="period-btn-current-year"]'
    ) as HTMLButtonElement;
    const last12Btn = el.querySelector(
      '[data-testid="period-btn-last-12-months"]'
    ) as HTMLButtonElement;
    const allTimeBtn = el.querySelector('[data-testid="period-btn-all-time"]') as HTMLButtonElement;
    const segmentedContainer = currentYearBtn.parentElement as HTMLElement;

    expect(segmentedContainer.classList.contains('rounded-2xl')).toBe(true);
    expect(segmentedContainer.contains(last12Btn)).toBe(true);
    expect(segmentedContainer.contains(allTimeBtn)).toBe(true);

    expect(h1?.textContent).toContain('Estadísticas');
    expect(currentYearBtn.textContent).toContain('Este año (2026)');
    expect(currentYearBtn.getAttribute('aria-pressed')).toBe('true');
    expect(last12Btn.getAttribute('aria-pressed')).toBe('false');
    expect(allTimeBtn.getAttribute('aria-pressed')).toBe('false');
  });

  it('updates periodMode when clicking period pill buttons', () => {
    const el = fixture.nativeElement as HTMLElement;
    const currentYearBtn = el.querySelector(
      '[data-testid="period-btn-current-year"]'
    ) as HTMLButtonElement;
    const last12Btn = el.querySelector(
      '[data-testid="period-btn-last-12-months"]'
    ) as HTMLButtonElement;
    const allTimeBtn = el.querySelector('[data-testid="period-btn-all-time"]') as HTMLButtonElement;

    last12Btn.click();
    fixture.detectChanges();
    expect(analyticsService.periodMode()).toBe('last-12-months');
    expect(last12Btn.getAttribute('aria-pressed')).toBe('true');
    expect(currentYearBtn.getAttribute('aria-pressed')).toBe('false');

    allTimeBtn.click();
    fixture.detectChanges();
    expect(analyticsService.periodMode()).toBe('all-time');
    expect(allTimeBtn.getAttribute('aria-pressed')).toBe('true');

    currentYearBtn.click();
    fixture.detectChanges();
    expect(analyticsService.periodMode()).toBe('current-year');
    expect(currentYearBtn.getAttribute('aria-pressed')).toBe('true');
  });

  it('hides year dropdown when only current year is available and shows it when historical years exist', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="period-year-select"]')).toBeNull();

    booksSignal.set([
      createBook({
        id: 'b-2024',
        title: 'Old Book',
        status: 'completed',
        endDate: '2024-06-15',
      }),
    ]);
    fixture.detectChanges();

    const yearSelect = el.querySelector(
      '[data-testid="period-year-select"]'
    ) as HTMLButtonElement | null;
    expect(yearSelect).not.toBeNull();

    yearSelect!.click();
    fixture.detectChanges();

    const optionValues = Array.from(
      el.querySelectorAll('#analytics-year-select-listbox [role="option"]')
    ).map((opt) => opt.getAttribute('data-value'));
    expect(optionValues).toEqual(['2026', '2024']);

    const opt2024 = el.querySelector(
      '#analytics-year-select-listbox [role="option"][data-value="2024"]'
    ) as HTMLButtonElement;
    opt2024.click();
    fixture.detectChanges();

    expect(analyticsService.selectedYear()).toBe(2024);
    expect(analyticsService.periodMode()).toBe('specific-year');

    const periodBar = el.querySelector('[data-testid="analytics-period-bar"]') as HTMLElement;
    expect(periodBar.contains(yearSelect!)).toBe(true);
    expect(yearSelect!.classList.contains('bg-accent')).toBe(true);
    expect(yearSelect!.classList.contains('text-white')).toBe(true);
  });

  it('renders templates trigger button in edit mode and emits openPresets on click', () => {
    fixture.componentRef.setInput('editMode', true);
    fixture.detectChanges();

    const openPresetsSpy = vi.fn();
    fixture.componentInstance.openPresets.subscribe(openPresetsSpy);

    const el = fixture.nativeElement as HTMLElement;
    const triggerBtn = el.querySelector(
      '[data-testid="analytics-presets-trigger-btn"]'
    ) as HTMLButtonElement | null;
    const activePill = el.querySelector('[data-testid="analytics-active-preset-pill"]');

    expect(triggerBtn).not.toBeNull();
    expect(activePill?.textContent?.trim()).toBe('Editorial');
    expect(el.querySelector('[data-testid="preset-btn-minimalist"]')).toBeNull();

    triggerBtn!.click();
    expect(openPresetsSpy).toHaveBeenCalledTimes(1);
  });

  it('renders a single Done button in edit mode and symmetric mobile grid-cols-2 toolbar', async () => {
    const appPreferences = TestBed.inject(AppPreferencesService);
    const i18n = TestBed.inject(I18nService);
    await i18n.setLocale('es');

    fixture.componentRef.setInput('editMode', true);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="layout-done-btn"]')).toBeNull();

    const customizeBtn = el.querySelector(
      '[data-testid="analytics-customize-btn"]'
    ) as HTMLButtonElement;
    expect(customizeBtn.textContent?.trim()).toBe('Listo');

    const toolbar = el.querySelector('[data-testid="analytics-layout-toolbar"]') as HTMLElement;
    expect(toolbar.className).toContain('grid');
    expect(toolbar.className).toContain('grid-cols-2');
    expect(toolbar.className).toContain('sm:flex');

    const presetsBtn = el.querySelector(
      '[data-testid="analytics-presets-trigger-btn"]'
    ) as HTMLButtonElement;
    const resetBtn = el.querySelector('[data-testid="layout-reset-btn"]') as HTMLButtonElement;
    expect(presetsBtn.className).toContain('min-h-11');
    expect(presetsBtn.className).toContain('w-full');
    expect(resetBtn.className).toContain('min-h-11');
    expect(resetBtn.className).toContain('w-full');

    appPreferences.applyAnalyticsPreset('habits-focus');
    fixture.detectChanges();
    expect(
      el.querySelector('[data-testid="analytics-active-preset-pill"]')?.textContent?.trim()
    ).toBe('Hábitos y ritmo');

    appPreferences.applyAnalyticsPreset('collector');
    fixture.detectChanges();
    expect(
      el.querySelector('[data-testid="analytics-active-preset-pill"]')?.textContent?.trim()
    ).toBe('Colección y sagas');

    await i18n.setLocale('en');
    fixture.detectChanges();
    expect(customizeBtn.textContent?.trim()).toBe('Done');
    expect(
      el.querySelector('[data-testid="analytics-active-preset-pill"]')?.textContent?.trim()
    ).toBe('Collection & Sagas');
  });

  it('switches header row to horizontal layout at min-[780px] with symmetrical mobile buttons', () => {
    fixture.componentRef.setInput('showSessionHistory', true);
    fixture.componentRef.setInput('showExportCard', true);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const headerRow = el.querySelector('[data-testid="analytics-header-row"]') as HTMLElement;
    const actions = el.querySelector('[data-testid="analytics-header-actions"]') as HTMLElement;
    const historyBtn = el.querySelector(
      '[data-testid="analytics-session-history-btn"]'
    ) as HTMLButtonElement;
    const exportBtn = el.querySelector(
      '[data-testid="analytics-export-card-btn"]'
    ) as HTMLButtonElement;
    const customizeBtn = el.querySelector(
      '[data-testid="analytics-customize-btn"]'
    ) as HTMLButtonElement;

    expect(headerRow.className).toContain('min-[780px]:flex-row');
    expect(headerRow.className).not.toContain('sm:flex-row');
    expect(actions.className).toContain('grid');
    expect(actions.className).toContain('grid-cols-2');
    expect(actions.className).toContain('min-[560px]:grid-cols-3');
    expect(actions.className).toContain('min-[780px]:flex');
    expect(actions.className).toContain('min-[780px]:flex-nowrap');

    expect(historyBtn.className).toContain('min-h-11');
    expect(historyBtn.className).toContain('min-[780px]:min-h-10');
    expect(exportBtn.className).toContain('min-h-11');
    expect(exportBtn.classList.contains('col-span-2')).toBe(true);
    expect(exportBtn.className).toContain('min-[560px]:col-span-1');
    expect(customizeBtn.className).toContain('min-h-11');
    expect(customizeBtn.className).toContain('min-[780px]:min-h-10');

    // With only 2 buttons, export card drops col-span-2 to share row symmetrically
    fixture.componentRef.setInput('showSessionHistory', false);
    fixture.detectChanges();
    expect(exportBtn.classList.contains('col-span-2')).toBe(false);
  });
});

describe('StatsPage (Empty State & Header/KPI Integration)', () => {
  let fixture: ComponentFixture<StatsPage>;
  let booksSignal: ReturnType<typeof signal<Book[]>>;
  let logsSignal: ReturnType<typeof signal<ReadingLog[]>>;
  let uiOpenCreateSpy: ReturnType<typeof vi.fn>;
  let booksOpenCreateSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    localStorage.clear();
    booksSignal = signal<Book[]>([]);
    logsSignal = signal<ReadingLog[]>([]);
    uiOpenCreateSpy = vi.fn();
    booksOpenCreateSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [StatsPage],
      providers: [
        provideRouter([]),
        AnalyticsService,
        {
          provide: BooksService,
          useValue: {
            books: booksSignal.asReadonly(),
            openCreateModal: booksOpenCreateSpy,
          },
        },
        { provide: ReadingLogService, useValue: { readingLogs: logsSignal.asReadonly() } },
        { provide: UiStateService, useValue: { openCreateModal: uiOpenCreateSpy } },
      ],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
    }).compileComponents();

    fixture = TestBed.createComponent(StatsPage);
    fixture.detectChanges();
  });

  it('renders empty state with CTA invoking UiStateService.openCreateModal() when library is empty', () => {
    const el = fixture.nativeElement as HTMLElement;
    const emptyState = el.querySelector('[data-testid="stats-empty-state"]');
    const ctaBtn = el.querySelector('[data-testid="stats-empty-cta"]') as HTMLButtonElement | null;

    expect(emptyState).not.toBeNull();
    expect(ctaBtn?.textContent).toContain('Añadir primer libro');
    expect(el.querySelector('app-analytics-header')).toBeNull();
    expect(el.querySelector('app-analytics-kpi-grid')).toBeNull();

    ctaBtn?.click();
    expect(uiOpenCreateSpy).toHaveBeenCalledTimes(1);
  });

  it('renders analytics header and KPI grid when at least one book exists', async () => {
    booksSignal.set([
      {
        id: 'b-1',
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: 500,
        currentPage: 500,
        status: 'completed',
        format: 'Físico',
        endDate: '2026-05-01',
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-05-01T10:00:00.000Z',
      },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="stats-empty-state"]')).toBeNull();
    expect(el.querySelector('app-analytics-header')).not.toBeNull();
    expect(el.querySelector('app-analytics-kpi-grid')).not.toBeNull();
  });
});
