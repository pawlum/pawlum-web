import { describe, expect, it } from 'vitest';
import {
  parseGoogleBooksExploreResponse,
  parseOpenLibraryExploreSearchResponse,
  parseOpenLibraryTrendingResponse,
} from './explore.schema';

describe('explore.schema resilient per-item parsing', () => {
  it('parses Open Library trending items with 300+ ISBNs and subjects without dropping response', () => {
    const isbns = Array.from({ length: 320 }, (_, i) => `97800000${String(i).padStart(5, '0')}`);
    const subjects = Array.from({ length: 350 }, (_, i) => `Subject ${i}`);
    const payload = {
      works: [
        {
          key: '/works/OL81626W',
          title: 'The Shining',
          author_name: ['Stephen King'],
          first_publish_year: 1977,
          cover_i: 12345,
          isbn: isbns,
          subject: subjects,
          language: ['eng'],
        },
        null,
        {
          key: '/works/OL99999W',
          title: 12345, // malformed title -> skipped only
        },
        {
          key: '/works/OL2W',
          title: 'It',
          author_name: ['Stephen King'],
          first_publish_year: 1986,
        },
      ],
    };

    const items = parseOpenLibraryTrendingResponse(payload, 50);
    expect(items).toHaveLength(2);
    expect(items[0].title).toBe('The Shining');
    expect(items[0].workKey).toBe('/works/OL81626W');
    expect(items[1].title).toBe('It');
  });

  it('parses prolific author Open Library search docs with huge sub-arrays', () => {
    const isbns = Array.from({ length: 400 }, (_, i) => `97814447${String(i).padStart(5, '0')}`);
    const publishers = Array.from({ length: 120 }, (_, i) => `Publisher ${i}`);
    const subjects = Array.from({ length: 250 }, (_, i) => `Horror Tag ${i}`);
    const payload = {
      docs: [
        {
          key: '/works/OL81613W',
          title: 'Carrie',
          author_name: ['Stephen King'],
          isbn: isbns,
          publisher: publishers,
          subject: subjects,
          number_of_pages_median: 199,
          first_publish_year: 1974,
          cover_i: 888,
        },
        {
          key: '/works/OLBAD',
          title: 'Valid With Huge Pages',
          author_name: ['Stephen King'],
          number_of_pages_median: 999_999,
        },
      ],
    };

    const items = parseOpenLibraryExploreSearchResponse(payload, 30);
    expect(items).toHaveLength(2);
    expect(items[0].title).toBe('Carrie');
    expect(items[0].totalPages).toBe(199);
    expect(items[1].title).toBe('Valid With Huge Pages');
    expect(items[1].totalPages).toBe(100_000);
  });

  it('parses Google Books items with oversized arrays and descriptions per-item', () => {
    const categories = Array.from({ length: 80 }, (_, i) => `Category ${i}`);
    const identifiers = Array.from({ length: 80 }, (_, i) => ({
      type: i === 0 ? 'ISBN_13' : 'OTHER',
      identifier: i === 0 ? '9780307743657' : `ID-${i}`,
    }));
    const payload = {
      items: [
        {
          id: 'gb-shining',
          volumeInfo: {
            title: 'The Shining',
            authors: ['Stephen King'],
            categories,
            industryIdentifiers: identifiers,
            description: 'A'.repeat(20_000),
            pageCount: 447,
            language: 'en',
          },
        },
        {
          id: 'gb-bad',
          volumeInfo: 'not-an-object',
        },
      ],
    };

    const items = parseGoogleBooksExploreResponse(payload, 30);
    expect(items).toHaveLength(1);
    expect(items[0].isbn).toBe('9780307743657');
    expect(items[0].synopsis?.length).toBeLessThanOrEqual(10_000);
  });
});
