import { describe, expect, it } from 'vitest';
import { EreaderImportError } from '../models/ereader-import.model';
import { parseKoboHighlights } from './kobo-highlights-parser.utils';

describe('kobo-highlights-parser.utils', () => {
  it('parses Kobo plain text highlight export with quotes, notes, and chapters', () => {
    const txt = `Project Hail Mary (Andy Weir)

Chapter: Chapter 1
I am a scientist. Now I am a scientist with amnesia.
Note: Great opening voice.

Note: Remember to check the physics formula.
---
Jazz hands!`;

    const books = parseKoboHighlights(txt, 'project-hail-mary.txt');
    expect(books).toHaveLength(1);
    expect(books[0].sourceKind).toBe('kobo-highlights');
    expect(books[0].title).toBe('Project Hail Mary');
    expect(books[0].author).toBe('Andy Weir');
    expect(books[0].annotations).toHaveLength(3);
    expect(books[0].annotations[0]).toMatchObject({
      type: 'quote',
      text: 'I am a scientist. Now I am a scientist with amnesia.',
      note: 'Great opening voice.',
      chapter: 'Chapter 1',
    });
    expect(books[0].annotations[1]).toMatchObject({
      type: 'note',
      text: '',
      note: 'Remember to check the physics formula.',
      chapter: 'Chapter 1',
    });
    expect(books[0].annotations[2]).toMatchObject({
      type: 'quote',
      text: 'Jazz hands!',
    });
  });

  it('parses Kobo Markdown highlight export', () => {
    const md = `# The Dispossessed
## by Ursula K. Le Guin

### Chapter 1
> There was a wall. It did not look important.
**Note:** Central metaphor of the novel.

**Note:** Standalone thought about Anarres.`;

    const books = parseKoboHighlights(md, 'dispossessed.md');
    expect(books).toHaveLength(1);
    expect(books[0].title).toBe('The Dispossessed');
    expect(books[0].author).toBe('Ursula K. Le Guin');
    expect(books[0].annotations).toHaveLength(2);
    expect(books[0].annotations[0]).toMatchObject({
      type: 'quote',
      text: 'There was a wall. It did not look important.',
      note: 'Central metaphor of the novel.',
      chapter: 'Chapter 1',
    });
    expect(books[0].annotations[1]).toMatchObject({
      type: 'note',
      note: 'Standalone thought about Anarres.',
    });
  });

  it('parses Kobo JSON highlight export with normalized ISBN', () => {
    const json = JSON.stringify({
      Title: 'Foundation',
      Attribution: 'Isaac Asimov',
      ISBN: '0-553-29335-4',
      highlights: [
        {
          Text: 'Violence is the last refuge of the incompetent.',
          Annotation: 'Salvor Hardin quote',
          DateCreated: '2026-12-01T10:00:00Z',
        },
        {
          Annotation: 'Timeline check for Seldon Crisis #2',
        },
      ],
    });

    const books = parseKoboHighlights(json, 'foundation.json');
    expect(books).toHaveLength(1);
    expect(books[0].isbn).toBe('9780553293357');
    expect(books[0].annotations).toHaveLength(2);
    expect(books[0].annotations[0].type).toBe('quote');
    expect(books[0].annotations[1].type).toBe('note');
  });

  it('rejects empty text and invalid JSON', () => {
    expect(() => parseKoboHighlights('   \n  ', 'empty.txt')).toThrowError(EreaderImportError);
    expect(() => parseKoboHighlights('{oops', 'bad.json')).toThrowError(EreaderImportError);
  });
});
