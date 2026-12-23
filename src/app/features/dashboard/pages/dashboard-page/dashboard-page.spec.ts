import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Book, ReadingStats } from '@domain/books/models/book.model';
import { ReadingAnnotation } from '@domain/books/models/reading-annotation.model';
import { BooksService } from '@domain/books/services/books.service';
import { ReadingAnnotationsService } from '@domain/books/services/reading-annotations.service';
import { ReadingLogService } from '@domain/books/services/reading-log.service';
import { ReadingStatsService } from '@domain/books/services/reading-stats.service';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { DashboardPage } from './dashboard-page';

describe('DashboardPage', () => {
  const mockBooks = signal<Book[]>([
    {
      id: 'b-1',
      title: 'Current Read',
      author: 'Author A',
      totalPages: 300,
      currentPage: 150,
      status: 'reading',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
  ]);

  const mockBooksService = {
    books: mockBooks,
    openCreateModal: vi.fn(),
    update: vi.fn(async () => undefined),
  };

  const mockReadingLogService = {
    readingLogs: signal([]),
    add: vi.fn(async () => undefined),
  };

  const mockRecallCandidates = signal<ReadingAnnotation[]>([]);
  const mockReadingAnnotationsService = {
    annotations: mockRecallCandidates.asReadonly(),
    recallCandidates: mockRecallCandidates.asReadonly(),
    ensureInitialized: vi.fn(async () => undefined),
  };

  const mockStats = signal<ReadingStats>({
    totalBooks: 4,
    completedBooks: 2,
    readingBooks: 1,
    pendingBooks: 1,
    totalPagesRead: 720,
    totalTimeSpentMinutes: 360,
    averagePagesPerDay: 24,
    averageReadingSpeedPagesPerHour: 48,
    monthlyPages: [
      { month: '2026-01', pages: 320 },
      { month: '2026-02', pages: 400 },
    ],
    statusDistribution: [
      { status: 'pending', count: 1 },
      { status: 'reading', count: 1 },
      { status: 'completed', count: 2 },
      { status: 'abandoned', count: 0 },
    ],
    streakInfo: {
      currentStreak: 3,
      longestStreak: 5,
      hasReadToday: true,
      weeklyActivity: [
        { dayIndex: 0, dayKey: 'mon', date: '2026-03-09', active: true, isToday: false },
        { dayIndex: 1, dayKey: 'tue', date: '2026-03-10', active: true, isToday: false },
        { dayIndex: 2, dayKey: 'wed', date: '2026-03-11', active: true, isToday: true },
        { dayIndex: 3, dayKey: 'thu', date: '2026-03-12', active: false, isToday: false },
        { dayIndex: 4, dayKey: 'fri', date: '2026-03-13', active: false, isToday: false },
        { dayIndex: 5, dayKey: 'sat', date: '2026-03-14', active: false, isToday: false },
        { dayIndex: 6, dayKey: 'sun', date: '2026-03-15', active: false, isToday: false },
      ],
    },
    annualProgress: {
      year: 2026,
      completedBooks: 2,
      pagesRead: 720,
    },
  });

  beforeEach(async () => {
    localStorage.clear();
    mockRecallCandidates.set([]);
    mockBooks.set([
      {
        id: 'b-1',
        title: 'Current Read',
        author: 'Author A',
        totalPages: 300,
        currentPage: 150,
        status: 'reading',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    ]);
    await TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideRouter([]),
        {
          provide: ReadingStatsService,
          useValue: {
            stats: mockStats,
            goals: signal({ year: 2026, targetBooks: 20, targetPages: 5000 }),
            saveGoals: vi.fn(),
          },
        },
        {
          provide: BooksService,
          useValue: mockBooksService,
        },
        {
          provide: ReadingLogService,
          useValue: mockReadingLogService,
        },
        {
          provide: ReadingAnnotationsService,
          useValue: mockReadingAnnotationsService,
        },
      ],
    }).compileComponents();
  });

  it('should render dashboard KPIs and status distribution without nesting a second <main> landmark', () => {
    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('main')).toBeNull();
    expect(root.querySelector('h1')?.textContent).toContain('Resumen de lectura');
    expect(root.textContent).toContain('720');
    expect(root.textContent).toContain('48');
    expect(root.textContent).toContain('Distribución por estado');
  });

  it('should render currently reading hero with active book', () => {
    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-currently-reading-hero')).not.toBeNull();
    expect(root.textContent).toContain('Current Read');
    expect(root.textContent).toContain('Author A');
  });

  it('should omit reading streak widget while keeping the 4 balanced right-column Bento cards and activity feed', () => {
    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-reading-streak-widget')).toBeNull();
    expect(root.querySelector('app-annual-goal-card')).not.toBeNull();
    const monthlyWidget = root.querySelector('app-monthly-activity-widget');
    expect(monthlyWidget).not.toBeNull();
    expect(monthlyWidget?.className).not.toContain('col-span-2');
    expect(root.querySelector('app-recent-activity-feed')).not.toBeNull();
  });

  it('should render welcome empty state when totalBooks is 0', () => {
    mockBooks.set([]);
    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('¡Te damos la bienvenida a Pawlum!');
    expect(root.textContent).toContain('Añadir mi primer libro');
  });

  it('should render pick next read empty state when books exist but none are in reading status', () => {
    mockBooks.set([
      {
        id: 'b-pending-1',
        title: 'Pending Read',
        author: 'Author B',
        totalPages: 250,
        currentPage: 0,
        status: 'pending',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Sin lecturas en curso');
    expect(root.textContent).toContain('Pending Read');
    expect(root.textContent).toContain('Empezar a leer');
  });

  it('should omit the 6-month monthly activity chart while keeping /stats shortcut on Quick Metrics', () => {
    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).not.toContain('Actividad mensual');
    expect(root.textContent).not.toContain('Últimos 6 meses');
    expect(root.textContent).not.toContain('Total (6m)');
    expect(root.querySelectorAll('[role="list"] [role="listitem"]').length).toBe(0);

    const statsLinks = Array.from(root.querySelectorAll('a[href="/stats"]'));
    expect(statsLinks.length).toBeGreaterThanOrEqual(2);

    const monthlyWidget = root.querySelector('app-monthly-activity-widget');
    expect(monthlyWidget).not.toBeNull();
    expect(monthlyWidget?.querySelector('a[href="/stats"]')?.textContent).toContain(
      'Ver estadísticas'
    );

    const quickMetricsLink = statsLinks.find((link) => link.textContent?.includes('Ver historial'));
    expect(quickMetricsLink).not.toBeUndefined();

    const metricsCard = quickMetricsLink?.closest('article');
    expect(metricsCard?.className).toContain('h-full');
  });

  it('should open inline BookDetailModal from hero shortcut, reflect live updates, and support edit transition', async () => {
    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-book-detail-modal')).toBeNull();

    const titleTrigger = root.querySelector(
      '[data-testid="hero-title-detail-trigger"]'
    ) as HTMLButtonElement;
    expect(titleTrigger).not.toBeNull();
    titleTrigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const detailModal = root.querySelector('app-book-detail-modal');
    expect(detailModal).not.toBeNull();
    expect(detailModal?.textContent).toContain('Current Read');

    // Live book update is reflected while modal is open
    mockBooks.set([
      {
        ...mockBooks()[0],
        currentPage: 210,
        updatedAt: '2026-01-03T00:00:00.000Z',
      },
    ]);
    fixture.detectChanges();
    expect(root.querySelector('app-book-detail-modal')?.textContent).toContain('210');

    // Requesting edit closes detail modal and opens BookEditModal via @defer
    const editBtn = Array.from(detailModal?.querySelectorAll('button') ?? []).find((btn) =>
      btn.textContent?.includes('Editar')
    ) as HTMLButtonElement | undefined;
    expect(editBtn).toBeDefined();
    editBtn?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('app-book-detail-modal')).toBeNull();
    expect(root.querySelector('app-book-edit-modal')).not.toBeNull();

    // Deleting the active book clears detail modal state cleanly if reopened and removed
    mockBooks.set([]);
    fixture.detectChanges();
    expect(root.querySelector('app-book-detail-modal')).toBeNull();
  });

  it('shows quote recall widget only when preference is enabled and candidates exist', () => {
    const appPreferences = TestBed.inject(AppPreferencesService);
    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="quote-recall-widget"]')).toBeNull();

    mockRecallCandidates.set([
      {
        id: 'ann-1',
        bookId: 'b-1',
        type: 'quote',
        content: 'A memorable quote.',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="quote-recall-widget"]')).not.toBeNull();

    appPreferences.updatePreferences({ showDashboardQuoteRecall: false });
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="quote-recall-widget"]')).toBeNull();
  });
});
