import { describe, expect, it } from 'vitest';
import { buildCreatePrefillPatch, ebookMetadataFormPatch } from './book-modal-enrichment.utils';

describe('ebookMetadataFormPatch', () => {
  it('preserves defined prefill values and ignores invalid page counts', () => {
    expect(buildCreatePrefillPatch({ title: '', totalPages: 0, publicationYear: 1900 })).toEqual({
      title: '',
      publicationYear: 1900,
    });
    expect(buildCreatePrefillPatch({ totalPages: 12 })).toEqual({ totalPages: '12' });
  });

  it('maps merged metadata and normalizes genres for a new form', () => {
    expect(
      ebookMetadataFormPatch({
        title: 'Title',
        author: 'Author',
        publicationYear: 1920,
        totalPages: 250,
        genre: [' Fantasy ', 'fantasy'],
        series: { id: 's', name: 'Saga', volumeNumber: 2 },
      })
    ).toEqual({
      formPatch: {
        title: 'Title',
        author: 'Author',
        publicationYear: '1920',
        totalPages: '250',
        seriesEnabled: true,
        seriesName: 'Saga',
        seriesVolumeNumber: '2',
      },
      genres: ['Fantasy'],
      approvedYear: 1920,
    });
  });

  it('does not replace unchanged title or author on an edit form', () => {
    const result = ebookMetadataFormPatch(
      { title: 'Original', author: 'New author', isbn: '123' },
      { title: 'Original', author: 'Old author' }
    );
    expect(result.formPatch).toEqual({ author: 'New author', isbn: '123' });
    expect(result.genres).toBeUndefined();
    expect(result.approvedYear).toBeUndefined();
  });
});
