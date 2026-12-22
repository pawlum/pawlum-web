import { describe, expect, it } from 'vitest';
import {
  buildRootGenreTree,
  matchesGenreToken,
  parseRootGenreToken,
  resolveGenreEntry,
  resolveGenreTaxonomy,
  resolveRootGenreId,
  resolveRootGenreLabel,
  toRootGenreToken,
} from './genre-taxonomy.utils';

describe('genre-taxonomy.utils', () => {
  it('unifies multilingual aliases and subgenres into canonical root genres', () => {
    const sciFiTags = [
      'Sci-Fi',
      'Science Fiction',
      'Ciencia ficción',
      'Space Opera',
      'cyberpunk',
      'distopia',
      'Fiction / Science Fiction / Space Opera',
      'fantascienza',
    ];
    for (const tag of sciFiTags) {
      expect(resolveRootGenreId(tag)).toBe('science-fiction');
    }

    expect(resolveRootGenreId('Fantasy -- Epic')).toBe('fantasy');
    expect(resolveRootGenreId('Romantasy')).toBe('fantasy');
    expect(resolveRootGenreId('Novela negra')).toBe('mystery');
    expect(resolveRootGenreId('Bande dessinee')).toBe('comics-manga');
    expect(resolveRootGenreId('Divulgación científica')).toBe('science-tech');
    expect(resolveRootGenreId('Autoayuda')).toBe('self-help');
    expect(resolveRootGenreId('Memorias')).toBe('biography');
  });

  it('extracts concrete subgenre labels from compound provider paths', () => {
    const compound = resolveGenreTaxonomy('Fiction / Science Fiction / Cyberpunk', 'es');
    expect(compound.rootId).toBe('science-fiction');
    expect(compound.rootLabel).toBe('Ciencia ficción');
    expect(compound.subgenreLabel).toBe('Cyberpunk');

    const enLabel = resolveGenreTaxonomy('Fiction / Science Fiction / Cyberpunk', 'en');
    expect(enLabel.rootLabel).toBe('Science Fiction');
  });

  it('preserves unknown custom tags losslessly', () => {
    const custom = resolveGenreEntry('Lecturas de verano 2026', 'es');
    expect(custom.rootId).toBeNull();
    expect(custom.rootLabel).toBe('Lecturas de verano 2026');
    expect(custom.rawTag).toBe('Lecturas de verano 2026');
  });

  it('returns localized labels and validates root genre tokens', () => {
    expect(resolveRootGenreLabel('science-fiction', 'es')).toBe('Ciencia ficción');
    expect(resolveRootGenreLabel('science-fiction', 'en')).toBe('Science Fiction');

    const token = toRootGenreToken('fantasy');
    expect(token).toBe('root:fantasy');
    expect(parseRootGenreToken(token)).toBe('fantasy');
    expect(parseRootGenreToken('root:does-not-exist')).toBeNull();
    expect(parseRootGenreToken('Fantasy')).toBeNull();
  });

  it('builds a deduplicated root genre tree with unique book counts and sorted subgenres', () => {
    const books = [
      { genre: ['Sci-Fi', 'Space Opera'] },
      { genre: ['Science Fiction', 'Cyberpunk'] },
      { genre: ['Ciencia ficción'] },
      { genre: ['Club favorito'] },
    ];

    const treeEs = buildRootGenreTree(books, 'es');
    const sciFi = treeEs.find((g) => g.rootId === 'science-fiction');
    expect(sciFi).toBeDefined();
    expect(sciFi?.label).toBe('Ciencia ficción');
    expect(sciFi?.bookCount).toBe(3);
    expect(sciFi?.subgenres.map((s) => s.tag)).toEqual(
      expect.arrayContaining([
        'Sci-Fi',
        'Space Opera',
        'Science Fiction',
        'Cyberpunk',
        'Ciencia ficción',
      ])
    );

    const custom = treeEs.find((g) => g.rootId === null);
    expect(custom?.label).toBe('Club favorito');
    expect(custom?.bookCount).toBe(1);
  });

  it('matches books seamlessly for both root tokens and raw subgenre tags', () => {
    const genres = ['Fiction / Science Fiction / Space Opera', 'Dystopian'];
    expect(matchesGenreToken(genres, 'root:science-fiction')).toBe(true);
    expect(matchesGenreToken(genres, 'root:fantasy')).toBe(false);
    expect(matchesGenreToken(genres, 'dystopian')).toBe(true);
    expect(matchesGenreToken(genres, 'cyberpunk')).toBe(false);
    expect(matchesGenreToken(undefined, 'root:science-fiction')).toBe(false);
  });
});
