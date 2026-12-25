import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ThemeService } from '@core/services/theme.service';
import { Book } from '@domain/books/models/book.model';
import { CurrentlyReadingHeroComponent } from './currently-reading-hero';

describe('CurrentlyReadingHeroComponent', () => {
  let fixture: ComponentFixture<CurrentlyReadingHeroComponent>;
  let component: CurrentlyReadingHeroComponent;

  const sampleBook: Book = {
    id: 'book-1',
    title: 'Atomic Habits',
    author: 'James Clear',
    totalPages: 320,
    currentPage: 160,
    status: 'reading',
    format: 'hardcover',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  };

  const parallelBook: Book = {
    id: 'book-2',
    title: 'Deep Work',
    author: 'Cal Newport',
    totalPages: 300,
    currentPage: 100,
    status: 'reading',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  };

  const pendingBook: Book = {
    id: 'book-3',
    title: 'Clean Code',
    author: 'Robert C. Martin',
    totalPages: 450,
    currentPage: 0,
    status: 'pending',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CurrentlyReadingHeroComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CurrentlyReadingHeroComponent);
    component = fixture.componentInstance;
  });

  it('should render welcome empty state when totalBooksCount is 0', () => {
    fixture.componentRef.setInput('totalBooksCount', 0);
    fixture.componentRef.setInput('activeBook', null);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('¡Te damos la bienvenida a Pawlum!');
    expect(root.textContent).toContain('Añadir mi primer libro');

    const createSpy = vi.fn();
    component.openCreateModal.subscribe(createSpy);

    const button = root.querySelector('button') as HTMLButtonElement;
    button.click();
    expect(createSpy).toHaveBeenCalled();
  });

  it('should render pick next read empty state when totalBooks > 0 but no active book', () => {
    fixture.componentRef.setInput('totalBooksCount', 2);
    fixture.componentRef.setInput('activeBook', null);
    fixture.componentRef.setInput('pendingBooks', [pendingBook]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Sin lecturas en curso');
    expect(root.textContent).toContain('Clean Code');

    const startReadingSpy = vi.fn();
    component.startReading.subscribe(startReadingSpy);

    const startButton = root.querySelector('button') as HTMLButtonElement;
    startButton.click();
    expect(startReadingSpy).toHaveBeenCalledWith(pendingBook);
  });

  it('should render all caught up empty state with addNewBook CTA when books exist but 0 pending', () => {
    fixture.componentRef.setInput('totalBooksCount', 2);
    fixture.componentRef.setInput('activeBook', null);
    fixture.componentRef.setInput('pendingBooks', []);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('¡Biblioteca al día!');
    expect(root.textContent).toContain('Añadir nuevo libro');
    expect(root.textContent).not.toContain('Añadir mi primer libro');
  });

  it('should require new page to be greater than current page in fast page update', () => {
    fixture.componentRef.setInput('totalBooksCount', 3);
    fixture.componentRef.setInput('activeBook', sampleBook); // currentPage: 160
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector('input[type="number"]') as HTMLInputElement;
    const submitBtn = Array.from(root.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Actualizar')
    ) as HTMLButtonElement;

    // By default value is 160 (currentPage) => button is disabled but warning is not shown until attempted
    expect(submitBtn.disabled).toBe(true);
    expect(root.textContent).not.toContain('La página debe ser mayor a la actual (160)');

    // Attempting to set value lower than or equal to 160 => shows warning
    input.value = '150';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(submitBtn.disabled).toBe(true);
    expect(root.textContent).toContain('La página debe ser mayor a la actual (160)');

    // Setting valid value => hides warning and enables submit button
    input.value = '175';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(submitBtn.disabled).toBe(false);
    expect(root.textContent).not.toContain('La página debe ser mayor a la actual (160)');
  });

  it('should show warning if user tries to submit without increasing current page (regression)', () => {
    fixture.componentRef.setInput('totalBooksCount', 3);
    fixture.componentRef.setInput('activeBook', sampleBook); // currentPage: 160
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector('input[type="number"]') as HTMLInputElement;

    expect(root.textContent).not.toContain('La página debe ser mayor a la actual (160)');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();

    expect(root.textContent).toContain('La página debe ser mayor a la actual (160)');
  });

  it('should open confirmation modal when updating to totalPages and emit upon confirmation', () => {
    fixture.componentRef.setInput('totalBooksCount', 3);
    fixture.componentRef.setInput('activeBook', sampleBook); // totalPages: 320
    fixture.detectChanges();

    const pageUpdateSpy = vi.fn();
    component.pageUpdated.subscribe(pageUpdateSpy);

    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector('input[type="number"]') as HTMLInputElement;
    input.value = '320';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const submitBtn = Array.from(root.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Actualizar')
    ) as HTMLButtonElement;
    submitBtn.click();
    fixture.detectChanges();

    // Confirmation modal should be visible
    expect(root.textContent).toContain('¿Has terminado este libro?');
    expect(pageUpdateSpy).not.toHaveBeenCalled();

    // Click confirm button in modal
    const confirmBtn = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Sí, completar libro')
    );
    expect(confirmBtn).toBeDefined();
    confirmBtn?.click();

    expect(pageUpdateSpy).toHaveBeenCalledWith({
      bookId: 'book-1',
      newPage: 320,
    });
  });

  it('should render active book details, format, and progress percentage', () => {
    fixture.componentRef.setInput('totalBooksCount', 3);
    fixture.componentRef.setInput('activeBook', sampleBook);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Atomic Habits');
    expect(root.textContent).toContain('James Clear');
    expect(root.textContent).toContain('50%');
    expect(root.textContent).toContain('160 / 320');
  });

  it('should emit pageUpdated when updating input and submitting', () => {
    fixture.componentRef.setInput('totalBooksCount', 3);
    fixture.componentRef.setInput('activeBook', sampleBook);
    fixture.detectChanges();

    const pageUpdateSpy = vi.fn();
    component.pageUpdated.subscribe(pageUpdateSpy);

    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector('input[type="number"]') as HTMLInputElement;
    input.value = '200';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const submitBtn = Array.from(root.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Actualizar')
    ) as HTMLButtonElement;
    submitBtn.click();

    expect(pageUpdateSpy).toHaveBeenCalledWith({
      bookId: 'book-1',
      newPage: 200,
    });
  });

  it('should emit openFullLog when clicking session detail action', () => {
    fixture.componentRef.setInput('totalBooksCount', 3);
    fixture.componentRef.setInput('activeBook', sampleBook);
    fixture.detectChanges();

    const openFullLogSpy = vi.fn();
    component.openFullLog.subscribe(openFullLogSpy);

    const root = fixture.nativeElement as HTMLElement;
    const detailBtn = root.querySelector('button') as HTMLButtonElement;
    detailBtn.click();

    expect(openFullLogSpy).toHaveBeenCalledWith(sampleBook);
  });

  it('should render parallel active books and emit bookSelected when switching', () => {
    fixture.componentRef.setInput('totalBooksCount', 3);
    fixture.componentRef.setInput('activeBook', sampleBook);
    fixture.componentRef.setInput('otherActiveBooks', [parallelBook]);
    fixture.detectChanges();

    const selectSpy = vi.fn();
    component.bookSelected.subscribe(selectSpy);

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Otras lecturas en curso (1)');
    expect(root.textContent).toContain('Deep Work');

    const parallelBtn = root.querySelector(
      '.grid.grid-cols-1.gap-3.pt-1.sm\\:grid-cols-2 button'
    ) as HTMLButtonElement;
    parallelBtn.click();

    expect(selectSpy).toHaveBeenCalledWith(parallelBook);
  });

  it('should use valid semantic surface hover contrast classes on the detailed reading log button', () => {
    fixture.componentRef.setInput('totalBooksCount', 3);
    fixture.componentRef.setInput('activeBook', sampleBook);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const detailBtn = root.querySelector('button') as HTMLButtonElement;
    expect(detailBtn.className).toContain('hover:bg-surface-subtle');
    expect(detailBtn.className).toContain('text-ink');
    expect(detailBtn.className).not.toContain('dark:hover:bg-slate-750');
  });

  it('should render other active reads in a scrollbar-free responsive grid with top breathing room', () => {
    fixture.componentRef.setInput('totalBooksCount', 4);
    fixture.componentRef.setInput('activeBook', sampleBook);
    fixture.componentRef.setInput('otherActiveBooks', [parallelBook, pendingBook]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const gridContainer = root.querySelector('.grid.grid-cols-1.gap-3.pt-1.sm\\:grid-cols-2');
    expect(gridContainer).not.toBeNull();
    expect(gridContainer?.className).not.toContain('overflow-x-auto');

    const cards = gridContainer?.querySelectorAll('button') ?? [];
    expect(cards.length).toBe(2);
    expect(cards[0].className).toContain('w-full');
    expect(cards[0].className).toContain('min-w-0');
  });

  it('should not render the quick page increment button while keeping manual page input and full log action', () => {
    const pageUpdatedSpy = vi.fn();
    component.pageUpdated.subscribe(pageUpdatedSpy);

    fixture.componentRef.setInput('totalBooksCount', 1);
    fixture.componentRef.setInput('activeBook', sampleBook);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="quick-page-increment-btn"]')).toBeNull();

    const pageInput = root.querySelector('#fast-page-input-book-1') as HTMLInputElement;
    expect(pageInput).not.toBeNull();
    pageInput.value = '185';
    pageInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const updateBtn = Array.from(root.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Actualizar')
    ) as HTMLButtonElement;
    expect(updateBtn).toBeDefined();
    updateBtn.click();
    expect(pageUpdatedSpy).toHaveBeenCalledWith({ bookId: 'book-1', newPage: 185 });

    const openLogSpy = vi.fn();
    component.openFullLog.subscribe(openLogSpy);
    const detailBtn = root.querySelector('button') as HTMLButtonElement;
    detailBtn.click();
    expect(openLogSpy).toHaveBeenCalledWith(sampleBook);
  });

  it('should emit openBookDetail when clicking cover, title, or details CTA without interfering with other actions', () => {
    const ebookBook: Book = {
      ...sampleBook,
      ebook: {
        fileName: 'atomic.epub',
        sizeBytes: 1024,
        format: 'epub',
        uploadedAt: '2026-01-02T00:00:00.000Z',
      },
    };
    const openDetailSpy = vi.fn();
    const bookSelectedSpy = vi.fn();
    const openFullLogSpy = vi.fn();
    const readBookSpy = vi.fn();
    const pageUpdatedSpy = vi.fn();

    component.openBookDetail.subscribe(openDetailSpy);
    component.bookSelected.subscribe(bookSelectedSpy);
    component.openFullLog.subscribe(openFullLogSpy);
    component.readBook.subscribe(readBookSpy);
    component.pageUpdated.subscribe(pageUpdatedSpy);

    fixture.componentRef.setInput('totalBooksCount', 3);
    fixture.componentRef.setInput('activeBook', ebookBook);
    fixture.componentRef.setInput('otherActiveBooks', [parallelBook]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const coverBtn = root.querySelector(
      '[data-testid="hero-cover-detail-trigger"]'
    ) as HTMLButtonElement;
    const titleBtn = root.querySelector(
      '[data-testid="hero-title-detail-trigger"]'
    ) as HTMLButtonElement;
    const detailBtn = root.querySelector(
      '[data-testid="hero-book-detail-cta"]'
    ) as HTMLButtonElement;

    expect(coverBtn?.tagName).toBe('BUTTON');
    expect(coverBtn?.getAttribute('aria-label')).toContain('Atomic Habits');
    expect(titleBtn?.tagName).toBe('BUTTON');
    expect(titleBtn?.getAttribute('aria-label')).toContain('Atomic Habits');
    expect(detailBtn?.tagName).toBe('BUTTON');
    expect(detailBtn?.textContent).toContain('Ver detalle');

    coverBtn.click();
    titleBtn.click();
    detailBtn.click();
    expect(openDetailSpy).toHaveBeenCalledTimes(3);
    expect(openDetailSpy).toHaveBeenNthCalledWith(1, ebookBook);
    expect(openDetailSpy).toHaveBeenNthCalledWith(2, ebookBook);
    expect(openDetailSpy).toHaveBeenNthCalledWith(3, ebookBook);

    // Other hero actions must NOT emit openBookDetail
    const readBtn = root.querySelector('[data-testid="hero-read-ebook-cta"]') as HTMLButtonElement;
    readBtn.click();
    expect(readBookSpy).toHaveBeenCalledWith(ebookBook);

    expect(root.querySelector('[data-testid="hero-listen-audiobook-cta"]')).toBeNull();
    const listenBookSpy = vi.fn();
    component.listenBook.subscribe(listenBookSpy);
    const audiobookBook: Book = {
      ...ebookBook,
      audiobook: {
        format: 'm4b',
        totalDurationSeconds: 3600,
        totalSizeBytes: 50 * 1024 * 1024,
        trackCount: 1,
        uploadedAt: '2026-12-01T00:00:00.000Z',
      },
    };
    fixture.componentRef.setInput('activeBook', audiobookBook);
    fixture.detectChanges();
    const listenBtn = root.querySelector(
      '[data-testid="hero-listen-audiobook-cta"]'
    ) as HTMLButtonElement;
    expect(listenBtn).not.toBeNull();
    listenBtn.click();
    expect(listenBookSpy).toHaveBeenCalledWith(audiobookBook);

    fixture.componentRef.setInput('activeBook', ebookBook);
    fixture.detectChanges();

    const logBtn = Array.from(root.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Añadir lectura detallada')
    ) as HTMLButtonElement;
    logBtn.click();
    expect(openFullLogSpy).toHaveBeenCalledWith(ebookBook);

    const pageInput = root.querySelector('#fast-page-input-book-1') as HTMLInputElement;
    pageInput.value = '175';
    pageInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const updateBtn = Array.from(root.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Actualizar')
    ) as HTMLButtonElement;
    updateBtn.click();
    expect(pageUpdatedSpy).toHaveBeenCalledWith({ bookId: 'book-1', newPage: 175 });

    const parallelBtn = Array.from(root.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Deep Work')
    ) as HTMLButtonElement;
    parallelBtn.click();
    expect(bookSelectedSpy).toHaveBeenCalledWith(parallelBook);

    expect(openDetailSpy).toHaveBeenCalledTimes(3);
  });

  it('should render top-edge ear frame and yarn-ball progress bar only in feline theme', () => {
    const themeService = TestBed.inject(ThemeService);
    themeService.setThemePack('editorial');

    fixture.componentRef.setInput('totalBooksCount', 3);
    fixture.componentRef.setInput('activeBook', sampleBook); // 160 / 320 = 50%
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const progressBar = root.querySelector('[role="progressbar"]') as HTMLElement;
    expect(progressBar).not.toBeNull();
    expect(progressBar.getAttribute('aria-valuemin')).toBe('0');
    expect(progressBar.getAttribute('aria-valuemax')).toBe('100');
    expect(progressBar.getAttribute('aria-valuenow')).toBe('50');

    expect(root.querySelector('[data-testid="feline-hero-ears"]')).toBeNull();
    expect(root.querySelector('[data-testid="yarn-ball-indicator"]')).toBeNull();
    expect(root.querySelector('.feline-yarn-thread')).toBeNull();

    themeService.setThemePack('minimal');
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="feline-hero-ears"]')).toBeNull();
    expect(root.querySelector('[data-testid="yarn-ball-indicator"]')).toBeNull();

    themeService.setThemePack('feline');
    fixture.detectChanges();

    const ears = root.querySelector('[data-testid="feline-hero-ears"]');
    const yarnBall = root.querySelector('[data-testid="yarn-ball-indicator"]');
    expect(ears).not.toBeNull();
    expect(ears?.getAttribute('aria-hidden')).toBe('true');
    expect(yarnBall).not.toBeNull();
    expect(yarnBall?.getAttribute('aria-hidden')).toBe('true');
    expect(root.querySelector('.feline-yarn-thread')).not.toBeNull();

    // Switching back removes motifs immediately
    themeService.setThemePack('editorial');
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="feline-hero-ears"]')).toBeNull();
    expect(root.querySelector('[data-testid="yarn-ball-indicator"]')).toBeNull();
  });

  it('should clamp yarn-ball progress indicator safely at 0% and 100%', () => {
    const themeService = TestBed.inject(ThemeService);
    themeService.setThemePack('feline');

    fixture.componentRef.setInput('totalBooksCount', 3);
    fixture.componentRef.setInput('activeBook', { ...sampleBook, currentPage: 0 });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const progressBar = root.querySelector('[role="progressbar"]') as HTMLElement;
    const yarnBall = root.querySelector('[data-testid="yarn-ball-indicator"]') as HTMLElement;
    expect(progressBar.getAttribute('aria-valuenow')).toBe('0');
    expect(yarnBall.style.left).toContain('0%');
    expect(yarnBall.style.left).toContain('clamp(');

    fixture.componentRef.setInput('activeBook', { ...sampleBook, currentPage: 320 });
    fixture.detectChanges();
    expect(progressBar.getAttribute('aria-valuenow')).toBe('100');
    expect(yarnBall.style.left).toContain('100%');
    expect(yarnBall.style.left).toContain('clamp(');

    themeService.setThemePack('editorial');
  });

  it('keeps fast page update bar symmetrical on >= 360px with 2-row fallback below 360px', () => {
    fixture.componentRef.setInput('totalBooksCount', 1);
    fixture.componentRef.setInput('activeBook', sampleBook);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const bar = root.querySelector('[data-testid="fast-page-update-bar"]') as HTMLElement;
    expect(bar).not.toBeNull();
    expect(bar.className).toContain('grid');
    expect(bar.className).toContain('grid-cols-2');
    expect(bar.className).toContain(
      'min-[360px]:grid-cols-[auto_minmax(4.25rem,5.25rem)_minmax(0,1fr)]'
    );

    const label = bar.querySelector('label') as HTMLLabelElement;
    expect(label.className).toContain('col-span-2');
    expect(label.className).toContain('min-[360px]:col-span-1');
    expect(label.className).toContain('whitespace-nowrap');

    const input = bar.querySelector('input[type="number"]') as HTMLInputElement;
    expect(input.className).toContain('h-11');
    expect(input.className).toContain('min-w-0');

    const updateBtn = bar.querySelector('button') as HTMLButtonElement;
    expect(updateBtn.className).toContain('min-h-11');
    expect(updateBtn.className).toContain('w-full');
    expect(updateBtn.className).toContain('whitespace-nowrap');
  });
});
