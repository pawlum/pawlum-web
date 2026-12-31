import { describe, expect, it } from 'vitest';
import { buildAudiobookMetadataPatches } from './book-edit-diff.utils';

describe('buildAudiobookMetadataPatches', () => {
  it('only applies selected available fields and records the approved year', () => {
    const result = buildAudiobookMetadataPatches({
      selectedFields: ['title', 'publicationYear', 'coverUrl'],
      extracted: {
        format: 'mp3',
        title: 'New title',
        author: 'Ignored',
        publicationYear: 1920,
        durationSeconds: 0,
        chapters: [],
        hasEmbeddedChapters: false,
      },
    });
    expect(result).toEqual({
      mergedPatch: { title: 'New title', publicationYear: 1920 },
      formPatch: { title: 'New title', publicationYear: '1920' },
      approvedYear: 1920,
    });
  });
});
