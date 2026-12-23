import { normalizeIsbn } from '../../books/utils/isbn.utils';
import {
  EreaderImportedAnnotation,
  EreaderImportedBook,
  EreaderImportError,
} from '../models/ereader-import.model';

export const KOBO_HIGHLIGHTS_MAX_BYTES = 10 * 1024 * 1024;

const textEncoder = new TextEncoder();

function assertSize(source: string): void {
  if (textEncoder.encode(source).byteLength > KOBO_HIGHLIGHTS_MAX_BYTES) {
    throw new EreaderImportError(
      'file-too-large',
      `Kobo highlights file exceeds maximum size of ${KOBO_HIGHLIGHTS_MAX_BYTES} bytes.`
    );
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function fallbackTitle(fileName: string): string {
  const base = fileName.replace(/^.*[/\\]/, '');
  return (
    base
      .replace(/\.(txt|md|markdown|json)$/i, '')
      .replace(/[_]+/g, ' ')
      .trim() || 'Untitled'
  );
}

function parseKoboJsonHighlights(source: string, fileName: string): EreaderImportedBook[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new EreaderImportError('malformed-input', 'Invalid JSON in Kobo highlights export.');
  }

  const list = Array.isArray(parsed) ? parsed : [parsed];
  const books: EreaderImportedBook[] = [];

  for (const item of list) {
    const rec = asRecord(item);
    if (!rec) continue;
    const title = asString(rec['title'] ?? rec['Title']) ?? fallbackTitle(fileName);
    const author = asString(rec['author'] ?? rec['authors'] ?? rec['Attribution']) ?? '';
    const rawIsbn = asString(rec['isbn'] ?? rec['ISBN']);
    const isbn = rawIsbn ? (normalizeIsbn(rawIsbn) ?? undefined) : undefined;
    const rawEntries =
      rec['highlights'] ?? rec['annotations'] ?? rec['entries'] ?? rec['bookmarks'];
    const annotations: EreaderImportedAnnotation[] = [];

    if (Array.isArray(rawEntries)) {
      for (const entry of rawEntries) {
        const entryRec = asRecord(entry);
        if (!entryRec) continue;
        const text = asString(entryRec['text'] ?? entryRec['Text'] ?? entryRec['highlight']) ?? '';
        const note = asString(entryRec['note'] ?? entryRec['Annotation']);
        const chapter = asString(entryRec['chapter'] ?? entryRec['Chapter']);
        const createdAt = asString(
          entryRec['date'] ?? entryRec['DateCreated'] ?? entryRec['createdAt']
        );
        if (!text && !note) continue;
        annotations.push({
          type: text ? 'quote' : 'note',
          text: text.slice(0, 20_000),
          ...(note ? { note: note.slice(0, 10_000) } : {}),
          ...(chapter ? { chapter: chapter.slice(0, 500) } : {}),
          ...(createdAt ? { createdAt: createdAt.slice(0, 100) } : {}),
        });
      }
    }

    books.push({
      sourceKind: 'kobo-highlights',
      sourceFileName: fileName,
      title: title.slice(0, 500),
      author: author.slice(0, 500),
      ...(isbn ? { isbn } : {}),
      annotations,
    });
  }

  if (books.length === 0) {
    throw new EreaderImportError(
      'malformed-input',
      'No valid Kobo highlight entries found in JSON.'
    );
  }
  return books;
}

function parseKoboMarkdownHighlights(source: string, fileName: string): EreaderImportedBook[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  let title = fallbackTitle(fileName);
  let author = '';
  let currentChapter: string | undefined;
  const annotations: EreaderImportedAnnotation[] = [];
  let pendingQuoteLines: string[] = [];

  const flushQuote = (): void => {
    if (pendingQuoteLines.length > 0) {
      const text = pendingQuoteLines.join(' ').trim();
      if (text) {
        annotations.push({
          type: 'quote',
          text: text.slice(0, 20_000),
          ...(currentChapter ? { chapter: currentChapter.slice(0, 500) } : {}),
        });
      }
      pendingQuoteLines = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushQuote();
      continue;
    }

    const h1Match = /^#\s+(.+)$/.exec(line);
    if (h1Match) {
      flushQuote();
      title = h1Match[1].trim();
      continue;
    }

    const h2Match = /^##\s+(.+)$/.exec(line);
    if (h2Match) {
      flushQuote();
      const heading = h2Match[1].trim();
      if (!author && /^by\s+/i.test(heading)) {
        author = heading.replace(/^by\s+/i, '').trim();
      } else {
        currentChapter = heading;
      }
      continue;
    }

    const h3Match = /^###\s+(.+)$/.exec(line);
    if (h3Match) {
      flushQuote();
      currentChapter = h3Match[1].trim();
      continue;
    }

    const authorLine = /^(?:\*\*)?(?:author|by|autor)(?::\*\*|\*\*:|:)\s*(.+)$/i.exec(line);
    if (authorLine && !author) {
      flushQuote();
      author = authorLine[1].trim();
      continue;
    }

    if (line.startsWith('>')) {
      pendingQuoteLines.push(line.replace(/^>\s?/, '').trim());
      continue;
    }

    const noteMatch = /^(?:\*\*)?(?:note|annotation|nota)(?::\*\*|\*\*:|:)\s*(.+)$/i.exec(line);
    if (noteMatch) {
      const noteText = noteMatch[1].trim();
      if (pendingQuoteLines.length > 0) {
        flushQuote();
      }
      const prev = annotations[annotations.length - 1];
      if (prev && prev.type === 'quote' && !prev.note) {
        prev.note = noteText.slice(0, 10_000);
      } else {
        annotations.push({
          type: 'note',
          text: '',
          note: noteText.slice(0, 10_000),
          ...(currentChapter ? { chapter: currentChapter.slice(0, 500) } : {}),
        });
      }
      continue;
    }

    flushQuote();
    annotations.push({
      type: 'quote',
      text: line.slice(0, 20_000),
      ...(currentChapter ? { chapter: currentChapter.slice(0, 500) } : {}),
    });
  }

  flushQuote();

  return [
    {
      sourceKind: 'kobo-highlights',
      sourceFileName: fileName,
      title: title.slice(0, 500),
      author: author.slice(0, 500),
      annotations,
    },
  ];
}

function parseKoboTextHighlights(source: string, fileName: string): EreaderImportedBook[] {
  const normalized = source
    .replace(/\uFEFF/g, '')
    .replace(/\r\n/g, '\n')
    .trim();
  if (!normalized) {
    throw new EreaderImportError('malformed-input', 'Kobo highlights file is empty.');
  }

  const lines = normalized.split('\n');
  let title = fallbackTitle(fileName);
  let author = '';
  let startIndex = 0;

  const firstLine = lines[0].trim();
  const titleAuthorMatch = /^(.+?)\s+\(([^()]+)\)$/.exec(firstLine);
  if (titleAuthorMatch && lines.length > 1) {
    title = titleAuthorMatch[1].trim();
    author = titleAuthorMatch[2].trim();
    startIndex = 1;
  } else if (lines.length >= 2 && lines[1].trim().match(/^(?:by|author|autor):\s*(.+)$/i)) {
    title = firstLine;
    author = lines[1]
      .trim()
      .replace(/^(?:by|author|autor):\s*/i, '')
      .trim();
    startIndex = 2;
  }

  let currentChapter: string | undefined;
  const annotations: EreaderImportedAnnotation[] = [];

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || /^[-=]{3,}$/.test(line)) {
      continue;
    }

    const chapterMatch = /^(?:chapter|cap[ií]tulo):\s*(.+)$/i.exec(line);
    if (chapterMatch) {
      currentChapter = chapterMatch[1].trim();
      continue;
    }

    const noteMatch = /^(?:note|annotation|nota):\s*(.+)$/i.exec(line);
    if (noteMatch) {
      const noteText = noteMatch[1].trim();
      const prev = annotations[annotations.length - 1];
      if (prev && prev.type === 'quote' && !prev.note) {
        prev.note = noteText.slice(0, 10_000);
      } else {
        annotations.push({
          type: 'note',
          text: '',
          note: noteText.slice(0, 10_000),
          ...(currentChapter ? { chapter: currentChapter.slice(0, 500) } : {}),
        });
      }
      continue;
    }

    annotations.push({
      type: 'quote',
      text: line.slice(0, 20_000),
      ...(currentChapter ? { chapter: currentChapter.slice(0, 500) } : {}),
    });
  }

  return [
    {
      sourceKind: 'kobo-highlights',
      sourceFileName: fileName,
      title: title.slice(0, 500),
      author: author.slice(0, 500),
      annotations,
    },
  ];
}

/**
 * Parses exported Kobo highlights (`.json`, `.md`, or `.txt`) into normalized `EreaderImportedBook[]`.
 */
export function parseKoboHighlights(source: string, fileName: string): EreaderImportedBook[] {
  assertSize(source);
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.json')) {
    return parseKoboJsonHighlights(source, fileName);
  }
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    return parseKoboMarkdownHighlights(source, fileName);
  }
  return parseKoboTextHighlights(source, fileName);
}
