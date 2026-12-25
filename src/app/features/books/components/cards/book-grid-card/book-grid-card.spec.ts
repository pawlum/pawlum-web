import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { AppPreferencesService } from '../../../../../core/services/app-preferences.service';
import { Book } from '@domain/books/models/book.model';
import { BookGridCardComponent } from './book-grid-card';

@Component({
  standalone: true,
  imports: [BookGridCardComponent],
  template: `
    <app-book-grid-card
      [book]="book()"
      (viewDetails)="onViewDetails($event)"
      (logReading)="onLogReading($event)"
      (editBook)="onEditBook($event)"
      (deleteBook)="onDeleteBook($event)"
    />
  `,
})
class TestHostComponent {
  readonly book = signal<Book>({
    id: 'book-1',
    title: 'Elantris',
    author: 'Brandon Sanderson',
    totalPages: 600,
    currentPage: 150,
    status: 'reading',
    format: 'Físico',
    rating: 9,
    coverUrl: 'https://example.com/cover.jpg',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-02T10:00:00.000Z',
  });

  lastViewDetailsId: string | null = null;
  lastLogReadingId: string | null = null;
  lastEditBookId: string | null = null;
  lastDeleteBookId: string | null = null;

  onViewDetails(id: string): void {
    this.lastViewDetailsId = id;
  }

  onLogReading(id: string): void {
    this.lastLogReadingId = id;
  }

  onEditBook(id: string): void {
    this.lastEditBookId = id;
  }

  onDeleteBook(id: string): void {
    this.lastDeleteBookId = id;
  }
}

describe('BookGridCardComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let host: TestHostComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should render cover image, title, author, rating badge, and progress', () => {
    const img = fixture.debugElement.query(By.css('img'));
    expect(img).toBeTruthy();
    expect(img.nativeElement.getAttribute('src')).toBe('https://example.com/cover.jpg');

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Elantris');
    expect(root.textContent).toContain('Brandon Sanderson');
    expect(root.textContent).toContain('★ 9');
    expect(root.textContent).toContain('150/600');
  });

  it('should emit viewDetails when clicking the cover or title', () => {
    const coverWrapper = fixture.debugElement.query(By.css('[role="button"]'));
    coverWrapper.nativeElement.click();
    fixture.detectChanges();

    expect(host.lastViewDetailsId).toBe('book-1');

    host.lastViewDetailsId = null;
    const titleButton = fixture.debugElement.query(By.css('h2 button'));
    titleButton.nativeElement.click();
    fixture.detectChanges();

    expect(host.lastViewDetailsId).toBe('book-1');
  });

  it('should emit logReading, editBook, and deleteBook from action buttons', () => {
    const logButton = fixture.debugElement.query(
      By.css('button[aria-label="Registrar lectura de Elantris"]')
    );
    logButton.nativeElement.click();
    fixture.detectChanges();
    expect(host.lastLogReadingId).toBe('book-1');

    const editButton = fixture.debugElement.query(By.css('button[aria-label="Editar Elantris"]'));
    editButton.nativeElement.click();
    fixture.detectChanges();
    expect(host.lastEditBookId).toBe('book-1');

    const deleteButton = fixture.debugElement.query(
      By.css('button[aria-label="Eliminar Elantris"]')
    );
    deleteButton.nativeElement.click();
    fixture.detectChanges();
    expect(host.lastDeleteBookId).toBe('book-1');
  });

  it('should use @container on the action bar and container-query label visibility without clipping', () => {
    const actionsRow = fixture.debugElement.query(
      By.css('[data-testid="grid-card-quick-actions"]')
    );
    expect(actionsRow.nativeElement.classList.contains('@container')).toBe(true);
    expect(actionsRow.nativeElement.classList.contains('min-w-0')).toBe(true);

    const logButton = fixture.debugElement.query(
      By.css('button[aria-label="Registrar lectura de Elantris"]')
    );
    expect(logButton).toBeTruthy();
    expect(logButton.nativeElement.getAttribute('title')).toBeTruthy();
    expect(logButton.nativeElement.classList.contains('whitespace-nowrap')).toBe(true);
    expect(logButton.nativeElement.classList.contains('overflow-hidden')).toBe(true);

    const labelSpan = logButton.query(By.css('span'));
    expect(labelSpan).toBeTruthy();
    expect(labelSpan.nativeElement.classList.contains('hidden')).toBe(true);
    expect(labelSpan.nativeElement.classList.contains('truncate')).toBe(true);
    expect(labelSpan.nativeElement.classList.contains('@[205px]:inline')).toBe(true);
  });

  it('should hide quick actions and progress bar when disabled in AppPreferencesService', () => {
    const appPreferences = TestBed.inject(AppPreferencesService);
    expect(
      fixture.debugElement.query(By.css('[data-testid="grid-card-quick-actions"]'))
    ).not.toBeNull();
    expect(
      fixture.debugElement.query(By.css('[data-testid="grid-card-progress-bar"]'))
    ).not.toBeNull();

    appPreferences.updatePreferences({ showCardQuickActions: false, showCardProgressBar: false });
    fixture.detectChanges();

    expect(
      fixture.debugElement.query(By.css('[data-testid="grid-card-quick-actions"]'))
    ).toBeNull();
    expect(fixture.debugElement.query(By.css('[data-testid="grid-card-progress-bar"]'))).toBeNull();
  });

  it('should toggle data-book-tint-active based on adaptiveCoverTint preference', () => {
    const appPreferences = TestBed.inject(AppPreferencesService);
    const article = fixture.debugElement.query(By.css('article')).nativeElement as HTMLElement;

    expect(article.getAttribute('data-book-tint-active')).toBe('true');

    appPreferences.updatePreferences({ adaptiveCoverTint: false });
    fixture.detectChanges();
    expect(article.getAttribute('data-book-tint-active')).toBeNull();
  });

  it('should not apply h-full on the host with catalog-card-contain so article keeps h-full without bottom overflow', () => {
    const cardHost = fixture.debugElement.query(By.directive(BookGridCardComponent))
      .nativeElement as HTMLElement;
    const article = fixture.debugElement.query(By.css('article')).nativeElement as HTMLElement;

    expect(cardHost.classList.contains('block')).toBe(true);
    expect(cardHost.classList.contains('catalog-card-contain')).toBe(true);
    expect(cardHost.classList.contains('h-full')).toBe(false);
    expect(article.classList.contains('h-full')).toBe(true);
  });

  it('should render an eBook format pill when book.ebook is attached', () => {
    expect(fixture.debugElement.query(By.css('[data-testid="grid-ebook-pill"]'))).toBeNull();

    fixture.componentInstance.book.set({
      ...fixture.componentInstance.book(),
      ebook: {
        format: 'epub',
        fileName: 'solaris.epub',
        sizeBytes: 120000,
        uploadedAt: '2026-12-04T00:00:00.000Z',
      },
    });
    fixture.detectChanges();

    const pill = fixture.debugElement.query(By.css('[data-testid="grid-ebook-pill"]'));
    expect(pill).not.toBeNull();
    expect((pill.nativeElement as HTMLElement).textContent?.trim().toLowerCase()).toBe('epub');
  });

  it('should render an audiobook badge when book.audiobook is attached', () => {
    expect(fixture.debugElement.query(By.css('[data-testid="grid-audiobook-badge"]'))).toBeNull();

    fixture.componentInstance.book.set({
      ...fixture.componentInstance.book(),
      audiobook: {
        format: 'm4b',
        totalDurationSeconds: 3600,
        totalSizeBytes: 50000000,
        trackCount: 1,
        uploadedAt: '2026-12-04T00:00:00.000Z',
      },
    });
    fixture.detectChanges();

    expect(
      fixture.debugElement.query(By.css('[data-testid="grid-audiobook-badge"]'))
    ).not.toBeNull();
  });

  it('should not render per-card backdrop-blur compositor classes', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.innerHTML).not.toMatch(/backdrop-blur-/);
  });
});
