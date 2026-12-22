import { describe, expect, it } from 'vitest';
import type { ExploreBookItem } from '../models/explore.model';
import {
  formatBookLanguageBadge,
  normalizeBookLanguageCode,
  partitionAuthorBooksByLanguage,
} from './author-bibliography.utils';
import { mergeExploreBookItems } from './explore-fusion.utils';

function makeBook(id: string, title: string, language?: string): ExploreBookItem {
  return {
    id,
    title,
    author: 'Brandon Sanderson',
    authors: ['Brandon Sanderson'],
    source: 'openlibrary',
    ...(language !== undefined ? { language } : {}),
  };
}

describe('author-bibliography.utils', () => {
  it('normalizes ISO-639-1, ISO-639-2/3, and BCP-47 language tags', () => {
    expect(normalizeBookLanguageCode('es')).toBe('es');
    expect(normalizeBookLanguageCode('es-ES')).toBe('es');
    expect(normalizeBookLanguageCode('spa')).toBe('es');
    expect(normalizeBookLanguageCode('eng')).toBe('en');
    expect(normalizeBookLanguageCode('en_US')).toBe('en');
    expect(normalizeBookLanguageCode('fra')).toBe('fr');
    expect(normalizeBookLanguageCode('fre')).toBe('fr');
    expect(normalizeBookLanguageCode('jpn')).toBe('ja');
    expect(normalizeBookLanguageCode('  DE-AT ')).toBe('de');
    expect(normalizeBookLanguageCode('')).toBeNull();
    expect(normalizeBookLanguageCode(undefined)).toBeNull();
    expect(normalizeBookLanguageCode('unknown')).toBeNull();
  });

  it('formats uppercase compact language badges', () => {
    expect(formatBookLanguageBadge('eng')).toBe('EN');
    expect(formatBookLanguageBadge('es-ES')).toBe('ES');
    expect(formatBookLanguageBadge('fre')).toBe('FR');
    expect(formatBookLanguageBadge('jpn')).toBe('JA');
    expect(formatBookLanguageBadge(undefined)).toBeNull();
  });

  it('returns all books under preferred when scope is global', () => {
    const books = [
      makeBook('1', 'El Imperio Final', 'es'),
      makeBook('2', 'The Final Empire', 'en'),
      makeBook('3', 'Untitled'),
    ];
    const result = partitionAuthorBooksByLanguage(books, 'global');
    expect(result.preferred).toHaveLength(3);
    expect(result.otherLanguages).toHaveLength(0);
  });

  it('partitions preferred-language editions first and groups other/untagged editions separately', () => {
    const books = [
      makeBook('1', 'Mistborn', 'eng'),
      makeBook('2', 'El Imperio Final', 'es-ES'),
      makeBook('3', 'L’Empire ultime', 'fra'),
      makeBook('4', 'El Pozo de la Ascensión', 'spa'),
      makeBook('5', 'Untagged Edition'),
    ];
    const result = partitionAuthorBooksByLanguage(books, 'es');
    expect(result.preferred.map((b) => b.id)).toEqual(['2', '4']);
    expect(result.otherLanguages.map((b) => b.id)).toEqual(['1', '3', '5']);
  });

  it('prefers incoming preferred-language title, cover, synopsis, and language during fusion', () => {
    const existing: ExploreBookItem = {
      ...makeBook('en-1', 'The Final Empire', 'eng'),
      coverUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg',
      synopsis: 'English synopsis text that is slightly longer than Spanish.',
    };
    const incoming: ExploreBookItem = {
      ...makeBook('es-1', 'El Imperio Final', 'spa'),
      coverUrl: 'https://covers.openlibrary.org/b/id/2-M.jpg',
      synopsis: 'Sinopsis en español.',
    };

    const merged = mergeExploreBookItems(existing, incoming, 'es');
    expect(merged.title).toBe('El Imperio Final');
    expect(merged.coverUrl).toBe('https://covers.openlibrary.org/b/id/2-M.jpg');
    expect(merged.synopsis).toBe('Sinopsis en español.');
    expect(merged.language).toBe('spa');
  });
});
