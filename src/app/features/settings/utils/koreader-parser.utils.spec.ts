import { describe, expect, it } from 'vitest';
import { EreaderImportError } from '../models/ereader-import.model';
import {
  KOREADER_MAX_NESTING_DEPTH,
  parseKoreaderJson,
  parseKoreaderLua,
  parseLuaTable,
} from './koreader-parser.utils';

describe('koreader-parser.utils', () => {
  describe('parseLuaTable', () => {
    it('parses nested tables, booleans, numbers, nil, comments, and escaped UTF-8 strings', () => {
      const lua = `\uFEFF-- KOReader sidecar metadata
return {
  ["doc_props"] = {
    ["title"] = "Cien a\\u{00F1}os de soledad",
    ["authors"] = "Gabriel Garc\\xeda M\\u{00E1}rquez",
    ["notes"] = [[Long bracket
multiline text]],
  },
  ["percent_finished"] = 0.625,
  ["doc_pages"] = 432,
  ["inverse_reading_order"] = false,
  ["unused"] = nil,
  ["tags"] = { "classic", "magical-realism" },
}`;

      const parsed = parseLuaTable(lua);
      const docProps = parsed['doc_props'] as Record<string, unknown>;
      expect(docProps['title']).toBe('Cien años de soledad');
      expect(docProps['authors']).toBe('Gabriel García Márquez');
      expect(docProps['notes']).toBe('Long bracket\nmultiline text');
      expect(parsed['percent_finished']).toBe(0.625);
      expect(parsed['doc_pages']).toBe(432);
      expect(parsed['inverse_reading_order']).toBe(false);
      expect(parsed['unused']).toBeNull();
      expect(parsed['tags']).toEqual(['classic', 'magical-realism']);
    });

    it('rejects malformed Lua input without using eval', () => {
      expect(() => parseLuaTable('return { broken = os.execute("ls") }')).toThrowError(
        EreaderImportError
      );
      expect(() => parseLuaTable('return { "unterminated')).toThrowError(EreaderImportError);
      expect(() => parseLuaTable('not a table')).toThrowError(EreaderImportError);
    });

    it('enforces maximum table nesting depth', () => {
      const depth = KOREADER_MAX_NESTING_DEPTH + 2;
      const deeplyNested = `return ${'{'.repeat(depth)}${'}'.repeat(depth)}`;
      expect(() => parseLuaTable(deeplyNested)).toThrowError(EreaderImportError);
    });
  });

  describe('parseKoreaderLua', () => {
    it('extracts metadata, ISBN, progress, bookmarks, and annotations from sidecar Lua', () => {
      const lua = `return {
  ["doc_props"] = {
    ["title"] = "Dune",
    ["authors"] = "Frank Herbert",
    ["identifiers"] = "isbn:978-0-441-17271-9",
  },
  ["doc_pages"] = 600,
  ["percent_finished"] = 0.5,
  ["summary"] = {
    ["status"] = "reading",
    ["modified"] = "2026-12-20",
  },
  ["bookmarks"] = {
    [1] = {
      ["text"] = "Fear is the mind-killer.",
      ["note"] = "Iconic litany",
      ["chapter"] = "Chapter 1",
      ["pageno"] = 18,
      ["datetime"] = "2026-12-18 21:00:00",
    },
    [2] = {
      ["chapter"] = "Chapter 5",
      ["pageno"] = 120,
      ["datetime"] = "2026-12-19 22:15:00",
    },
  },
  ["annotations"] = {
    [1] = {
      ["note"] = "Check glossary for Fremen terms.",
      ["pageno"] = 250,
    },
  },
}`;

      const book = parseKoreaderLua(lua, 'Dune.sdr/metadata.epub.lua');
      expect(book.sourceKind).toBe('koreader-lua');
      expect(book.title).toBe('Dune');
      expect(book.author).toBe('Frank Herbert');
      expect(book.isbn).toBe('9780441172719');
      expect(book.totalPages).toBe(600);
      expect(book.currentPage).toBe(300);
      expect(book.percentFinished).toBe(0.5);
      expect(book.readStatus).toBe('reading');
      expect(book.lastReadAt).toBe('2026-12-20');
      expect(book.annotations).toHaveLength(3);
      expect(book.annotations[0]).toMatchObject({
        type: 'quote',
        text: 'Fear is the mind-killer.',
        note: 'Iconic litany',
        chapter: 'Chapter 1',
        pageNumber: 18,
      });
      expect(book.annotations[1]).toMatchObject({
        type: 'bookmark',
        chapter: 'Chapter 5',
        pageNumber: 120,
      });
      expect(book.annotations[2]).toMatchObject({
        type: 'note',
        text: '',
        note: 'Check glossary for Fremen terms.',
      });
    });

    it('falls back to cleaned filename when doc_props.title is missing', () => {
      const book = parseKoreaderLua(
        'return { percent_finished = 1 }',
        'metadata.The_Hobbit.epub.lua'
      );
      expect(book.title).toBe('The Hobbit');
      expect(book.readStatus).toBe('completed');
      expect(book.percentFinished).toBe(1);
    });
  });

  describe('parseKoreaderJson', () => {
    it('parses KOReader JSON highlight export format', () => {
      const json = JSON.stringify({
        title: 'El nombre del viento',
        author: 'Patrick Rothfuss',
        entries: [
          {
            text: 'Es un silencio de tres partes.',
            note: 'Opening line',
            chapter: 'Prólogo',
            page: 3,
            time: 1700000000,
          },
          {
            note: 'Re-read this section later.',
            chapter: 'Capítulo 2',
          },
        ],
      });

      const books = parseKoreaderJson(json, 'wind.json');
      expect(books).toHaveLength(1);
      expect(books[0].sourceKind).toBe('koreader-json');
      expect(books[0].title).toBe('El nombre del viento');
      expect(books[0].author).toBe('Patrick Rothfuss');
      expect(books[0].annotations).toHaveLength(2);
      expect(books[0].annotations[0].type).toBe('quote');
      expect(books[0].annotations[1].type).toBe('note');
    });

    it('rejects malformed JSON', () => {
      expect(() => parseKoreaderJson('{ bad json', 'broken.json')).toThrowError(EreaderImportError);
    });
  });
});
