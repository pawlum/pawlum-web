import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { UiStateService } from '@core/services/ui-state.service';
import { BooksService } from '@domain/books/services/books.service';
import type { ExploreAuthorWorksResult } from '../../models/explore.model';
import { AuthorProfileService } from '../../services/author-profile.service';
import { AuthorDetailModal } from './author-detail-modal';

describe('AuthorDetailModal', () => {
  let fixture: ComponentFixture<AuthorDetailModal>;
  let mockLoadAuthorProfile: ReturnType<typeof vi.fn>;
  let uiState: UiStateService;

  const longBio = 'A'.repeat(300) + ' end of biography.';

  const enrichedProfile: ExploreAuthorWorksResult = {
    author: {
      name: 'Patrick Rothfuss',
      normalizedName: 'patrick rothfuss',
      workCount: 1,
      topGenres: ['Fantasy'],
      birthYear: 1973,
      country: 'American',
      photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/rothfuss.jpg',
      bio: longBio,
    },
    books: [
      {
        id: 'ol:/works/OL1W',
        title: 'The Name of the Wind',
        author: 'Patrick Rothfuss',
        authors: ['Patrick Rothfuss'],
        publicationYear: 2007,
        source: 'openlibrary',
      },
    ],
    fetchedAt: Date.now(),
  };

  beforeEach(async () => {
    mockLoadAuthorProfile = vi.fn().mockResolvedValue(enrichedProfile);

    await TestBed.configureTestingModule({
      imports: [AuthorDetailModal],
      providers: [
        provideRouter([]),
        I18nService,
        AppPreferencesService,
        UiStateService,
        BooksService,
        {
          provide: AuthorProfileService,
          useValue: {
            loadAuthorProfile: mockLoadAuthorProfile,
          },
        },
      ],
    }).compileComponents();

    uiState = TestBed.inject(UiStateService);
    await TestBed.inject(I18nService).setLocale('en');
    fixture = TestBed.createComponent(AuthorDetailModal);
    fixture.componentRef.setInput('authorName', 'Patrick Rothfuss');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('renders enriched author portrait, lifespan, country, genres, and bibliography', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Patrick Rothfuss');
    expect(el.textContent).toContain('b. 1973');
    expect(el.textContent).toContain('American');
    expect(el.textContent).toContain('Fantasy');
    expect(el.textContent).toContain('The Name of the Wind');

    const img = el.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/rothfuss.jpg'
    );
  });

  it('hides the portrait gracefully when image loading fails', () => {
    const el: HTMLElement = fixture.nativeElement;
    const img = el.querySelector('img');
    expect(img).not.toBeNull();

    img?.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(el.querySelector('header img')).toBeNull();
  });

  it('toggles expandable biography text when bio exceeds preview limit', () => {
    const el: HTMLElement = fixture.nativeElement;
    const toggleBtn = el.querySelector(
      '[data-testid="author-bio-toggle-btn"]'
    ) as HTMLButtonElement | null;
    expect(toggleBtn).not.toBeNull();
    expect(toggleBtn?.textContent).toContain('Read more');

    toggleBtn?.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('end of biography.');
    expect(toggleBtn?.textContent).toContain('Read less');
  });

  it('emits closed on Escape key and releases scroll lock on destroy', () => {
    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);

    const acquireSpy = vi.spyOn(uiState, 'releaseScrollLock');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closedSpy).toHaveBeenCalledTimes(1);

    fixture.destroy();
    expect(acquireSpy).toHaveBeenCalledTimes(1);
  });
});
