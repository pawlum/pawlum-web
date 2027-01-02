import { TestBed } from '@angular/core/testing';
import type { ExploreSagaItem } from '../../models/explore-saga.model';
import { ExploreSagaCard } from './explore-saga-card';

describe('ExploreSagaCard', () => {
  const sampleSaga: ExploreSagaItem = {
    id: 'saga-1',
    title: 'Mistborn',
    normalizedKey: 'mistborn',
    authors: ['Brandon Sanderson'],
    expectedVolumes: 3,
    genres: ['Fantasy'],
    coverUrls: ['https://example.com/1.jpg', 'https://example.com/2.jpg'],
    volumes: [
      { id: 'v1', title: 'The Final Empire', author: 'Brandon Sanderson', volumeNumber: 1 },
      { id: 'v2', title: 'The Well of Ascension', author: 'Brandon Sanderson', volumeNumber: 2 },
    ],
    source: 'openlibrary',
    reason: { kind: 'author', seed: 'Brandon Sanderson' },
    fetchedAt: Date.now(),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExploreSagaCard],
    }).compileComponents();
  });

  it('should isolate the cover showcase stacking context so badges stay scoped inside the card', () => {
    const fixture = TestBed.createComponent(ExploreSagaCard);
    fixture.componentRef.setInput('saga', sampleSaga);
    fixture.detectChanges();

    const coverContainer = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="explore-saga-card"] > div'
    );
    expect(coverContainer).not.toBeNull();
    expect(coverContainer?.classList.contains('isolate')).toBe(true);
    expect(coverContainer?.classList.contains('relative')).toBe(true);
  });
});
