import type { Book } from '@domain/books/models/book.model';
import {
  buildReaderTasteProfile,
  buildTitleAuthorKey,
  computeUnderrepresentedGenres,
  isBookExcluded,
} from './reader-taste-profile.utils';

function makeBook(overrides: Partial<Book> & { id: string; title: string; author: string }): Book {
  return {
    totalPages: 300,
    currentPage: 0,
    status: 'pending',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('reader-taste-profile.utils', () => {
  it('handles an empty library as cold start', () => {
    const profile = buildReaderTasteProfile([]);
    expect(profile.totalBooks).toBe(0);
    expect(profile.eligibleBooksCount).toBe(0);
    expect(profile.isColdStart).toBe(true);
    expect(profile.topGenres).toEqual([]);
    expect(profile.favoriteAuthors).toEqual([]);
    expect(profile.localAuthorCache).toEqual([]);
    expect(profile.exclusionSet.size).toBe(0);
  });

  it('weights completed/reading statuses and high ratings higher for genres', () => {
    const books: Book[] = [
      makeBook({
        id: '1',
        title: 'El Imperio Final',
        author: 'Brandon Sanderson',
        status: 'completed',
        rating: 5,
        genre: ['Fantasy', 'Epic Fantasy'],
      }),
      makeBook({
        id: '1b',
        title: 'El Pozo de la Ascension',
        author: 'Brandon Sanderson',
        status: 'reading',
        genre: ['Fantasy'],
      }),
      makeBook({
        id: '2',
        title: 'Dune',
        author: 'Frank Herbert',
        status: 'reading',
        rating: 4,
        genre: ['Sci-Fi'],
      }),
      makeBook({
        id: '3',
        title: 'Boring Book',
        author: 'Someone Else',
        status: 'discarded',
        rating: 1,
        genre: ['Romance'],
      }),
      makeBook({
        id: '4',
        title: 'Dropped Book',
        author: 'Another Author',
        status: 'abandoned',
        genre: ['Horror'],
      }),
    ];

    const profile = buildReaderTasteProfile(books);
    expect(profile.isColdStart).toBe(false);
    expect(profile.eligibleBooksCount).toBe(2);
    expect(profile.topGenres[0]?.name).toBe('Fantasy');
    expect(profile.topGenres[0]?.score).toBeGreaterThan(profile.topGenres[1]?.score ?? 0);
    expect(profile.topGenres.map((g) => g.name)).not.toContain('Romance');
    expect(profile.topGenres.map((g) => g.name)).not.toContain('Horror');
  });

  it('marks authors as favorites when average rating >= 4 or completed count >= 2', () => {
    const books: Book[] = [
      makeBook({
        id: '1',
        title: 'Book One',
        author: 'Author Rated High',
        status: 'completed',
        rating: 4.5,
      }),
      makeBook({
        id: '2',
        title: 'Book Two',
        author: 'Author Two Completed',
        status: 'completed',
      }),
      makeBook({
        id: '3',
        title: 'Book Three',
        author: 'Author Two Completed',
        status: 'completed',
      }),
      makeBook({
        id: '4',
        title: 'Book Four',
        author: 'Author Low Rated',
        status: 'completed',
        rating: 2,
      }),
    ];

    const profile = buildReaderTasteProfile(books);
    const favNames = profile.favoriteAuthors.map((a) => a.name);
    expect(favNames).toContain('Author Rated High');
    expect(favNames).toContain('Author Two Completed');
    expect(favNames).not.toContain('Author Low Rated');
    expect(profile.localAuthorCache.length).toBe(3);
  });

  it('includes owned and discarded books in exclusionSet and matches via ISBN or title+author', () => {
    const books: Book[] = [
      makeBook({
        id: '1',
        title: 'El Camino de los Reyes',
        author: 'Brandon Sanderson',
        isbn: '978-84-666-5766-2',
        status: 'completed',
        rating: 5,
      }),
      makeBook({
        id: '2',
        title: 'Vetoed Title',
        author: 'Vetoed Author',
        status: 'discarded',
      }),
    ];

    const profile = buildReaderTasteProfile(books);
    expect(profile.exclusionSet.has('isbn:9788466657662')).toBe(true);
    expect(profile.exclusionSet.has(buildTitleAuthorKey('Vetoed Title', 'Vetoed Author'))).toBe(
      true
    );

    expect(
      isBookExcluded(
        {
          title: 'Different Edition Name',
          author: 'Brandon Sanderson',
          authors: ['Brandon Sanderson'],
          isbn: '9788466657662',
        },
        profile.exclusionSet
      )
    ).toBe(true);

    expect(
      isBookExcluded(
        {
          title: 'vetoed title',
          author: 'Vetoed Author',
          authors: ['Vetoed Author'],
        },
        profile.exclusionSet
      )
    ).toBe(true);

    expect(
      isBookExcluded(
        {
          title: 'Juramentada',
          author: 'Brandon Sanderson',
          authors: ['Brandon Sanderson'],
          isbn: '9788417347000',
        },
        profile.exclusionSet
      )
    ).toBe(false);
  });

  it('builds a deterministic taste signature without mutating input array', () => {
    const books: Book[] = [
      makeBook({
        id: '1',
        title: 'Mistborn',
        author: 'Brandon Sanderson',
        status: 'completed',
        rating: 5,
        genre: ['Fantasy'],
      }),
      makeBook({
        id: '2',
        title: 'Foundation',
        author: 'Isaac Asimov',
        status: 'completed',
        rating: 4,
        genre: ['Sci-Fi'],
      }),
    ];
    const snapshot = books.map((b) => ({ ...b }));

    const profileA = buildReaderTasteProfile(books);
    const profileB = buildReaderTasteProfile(books);

    expect(profileA.signature).toBe(profileB.signature);
    expect(profileA.signature).toContain('g:fantasy');
    expect(profileA.signature).toContain('a:brandon-sanderson');
    expect(books).toEqual(snapshot);
  });

  it('computes underrepresented root genres deterministically rotated by week seed', () => {
    const profile = buildReaderTasteProfile([
      makeBook({
        id: '1',
        title: 'Mistborn',
        author: 'Brandon Sanderson',
        status: 'completed',
        genre: ['Fantasy'],
      }),
      makeBook({
        id: '2',
        title: 'Dune',
        author: 'Frank Herbert',
        status: 'completed',
        genre: ['Sci-Fi'],
      }),
    ]);

    const weekA = computeUnderrepresentedGenres(profile, 'es', 3, 1);
    const weekARepeat = computeUnderrepresentedGenres(profile, 'es', 3, 1);
    const weekB = computeUnderrepresentedGenres(profile, 'es', 3, 2);

    expect(weekA).toEqual(weekARepeat);
    expect(weekA).toHaveLength(3);
    expect(weekA.every((g) => g.bookCount === 0)).toBe(true);
    expect(weekA.map((g) => g.normalizedName)).not.toContain('fantasy');
    expect(weekA.map((g) => g.normalizedName)).not.toContain('science-fiction');
    expect(weekA.map((g) => g.normalizedName)).not.toEqual(weekB.map((g) => g.normalizedName));
  });
});
