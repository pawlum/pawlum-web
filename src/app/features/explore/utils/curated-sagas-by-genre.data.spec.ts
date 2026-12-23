import { describe, expect, it } from 'vitest';
import { ROOT_GENRE_IDS } from '@domain/books/utils/genre-taxonomy.data';
import {
  CURATED_SAGAS_BY_GENRE_EN,
  CURATED_SAGAS_BY_GENRE_ES,
  selectCuratedSagasForGenres,
} from './curated-sagas-by-genre.data';

describe('curated-sagas-by-genre.data', () => {
  it('defines bilingual curated saga entries for all 19 root genres', () => {
    expect(ROOT_GENRE_IDS.length).toBe(19);
    for (const rootId of ROOT_GENRE_IDS) {
      expect(CURATED_SAGAS_BY_GENRE_ES[rootId].length).toBeGreaterThanOrEqual(3);
      expect(CURATED_SAGAS_BY_GENRE_EN[rootId].length).toBeGreaterThanOrEqual(3);
    }
  });

  it('round-robins across requested genres and skips excluded keys', () => {
    const seeds = selectCuratedSagasForGenres(
      ['mystery', 'thriller'],
      'es',
      4,
      new Set(['trilogia del baztan'])
    );
    expect(seeds).toHaveLength(4);
    expect(seeds.map((s) => s.query)).not.toContain('Trilogía del Baztán');
    expect(seeds[0].rootGenreId).toBe('mystery');
    expect(seeds[1].rootGenreId).toBe('thriller');
    expect(seeds[2].rootGenreId).toBe('mystery');
    expect(seeds[3].rootGenreId).toBe('thriller');
  });

  it('falls back to broad classics on cold start and respects language', () => {
    const esSeeds = selectCuratedSagasForGenres([], 'es', 6);
    const enSeeds = selectCuratedSagasForGenres([], 'en', 6);
    expect(esSeeds).toHaveLength(6);
    expect(enSeeds).toHaveLength(6);
    expect(esSeeds[0].query).toBe('El Archivo de las Tormentas');
    expect(enSeeds[0].query).toBe('The Stormlight Archive');
  });
});
