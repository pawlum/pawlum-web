import { normalizeIsbn } from '../../books/utils/isbn.utils';
import {
  EreaderImportedAnnotation,
  EreaderImportedBook,
  EreaderImportError,
} from '../models/ereader-import.model';

export const KOREADER_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const KOREADER_MAX_NESTING_DEPTH = 32;

const MAX_TOKENS = 250_000;

type LuaValue = string | number | boolean | null | LuaTable;

interface LuaTable {
  readonly __luaTable: true;
  readonly entries: Array<{ key: string | number; value: LuaValue }>;
  readonly map: Map<string | number, LuaValue>;
}

interface Token {
  type:
    | 'lbrace'
    | 'rbrace'
    | 'lbracket'
    | 'rbracket'
    | 'eq'
    | 'comma'
    | 'semi'
    | 'ident'
    | 'string'
    | 'number';
  value: string;
}

const textEncoder = new TextEncoder();

function assertSizeWithinLimit(source: string): void {
  const byteLength = textEncoder.encode(source).byteLength;
  if (byteLength > KOREADER_MAX_FILE_BYTES) {
    throw new EreaderImportError(
      'file-too-large',
      `KOReader file exceeds maximum supported size of ${KOREADER_MAX_FILE_BYTES} bytes.`
    );
  }
}

function readLongBracket(
  source: string,
  start: number
): { value: string; nextIndex: number } | null {
  if (source[start] !== '[') return null;
  let i = start + 1;
  while (i < source.length && source[i] === '=') i++;
  if (source[i] !== '[') return null;
  const eqCount = i - start - 1;
  const closeDelim = `]${'='.repeat(eqCount)}]`;
  let contentStart = i + 1;
  if (source[contentStart] === '\r' && source[contentStart + 1] === '\n') {
    contentStart += 2;
  } else if (source[contentStart] === '\n') {
    contentStart += 1;
  }
  const closeIndex = source.indexOf(closeDelim, contentStart);
  if (closeIndex === -1) {
    throw new EreaderImportError('malformed-input', 'Unterminated Lua long bracket string.');
  }
  return {
    value: source.slice(contentStart, closeIndex),
    nextIndex: closeIndex + closeDelim.length,
  };
}

function decodeLuaString(source: string, start: number): { value: string; nextIndex: number } {
  const quote = source[start];
  let i = start + 1;
  let out = '';

  while (i < source.length) {
    const ch = source[i];
    if (ch === quote) {
      return { value: out, nextIndex: i + 1 };
    }
    if (ch === '\\') {
      i++;
      if (i >= source.length) {
        throw new EreaderImportError(
          'malformed-input',
          'Unterminated escape sequence in Lua string.'
        );
      }
      const esc = source[i];
      switch (esc) {
        case 'n':
          out += '\n';
          i++;
          break;
        case 'r':
          out += '\r';
          i++;
          break;
        case 't':
          out += '\t';
          i++;
          break;
        case 'a':
          out += '\u0007';
          i++;
          break;
        case 'b':
          out += '\b';
          i++;
          break;
        case 'f':
          out += '\f';
          i++;
          break;
        case 'v':
          out += '\v';
          i++;
          break;
        case '\\':
        case '"':
        case "'":
          out += esc;
          i++;
          break;
        case '\n':
          out += '\n';
          i++;
          break;
        case '\r':
          out += '\n';
          i += source[i + 1] === '\n' ? 2 : 1;
          break;
        case 'x': {
          const hex = source.slice(i + 1, i + 3);
          if (/^[0-9a-fA-F]{2}$/.test(hex)) {
            out += String.fromCharCode(parseInt(hex, 16));
            i += 3;
          } else {
            throw new EreaderImportError('malformed-input', 'Invalid hex escape in Lua string.');
          }
          break;
        }
        case 'u': {
          const match = /^\{([0-9a-fA-F]{1,6})\}/.exec(source.slice(i + 1));
          if (match) {
            const codePoint = parseInt(match[1], 16);
            if (codePoint <= 0x10ffff) {
              out += String.fromCodePoint(codePoint);
            }
            i += 1 + match[0].length;
          } else {
            throw new EreaderImportError(
              'malformed-input',
              'Invalid Unicode escape in Lua string.'
            );
          }
          break;
        }
        default: {
          if (esc >= '0' && esc <= '9') {
            let digits = esc;
            let j = i + 1;
            while (j < source.length && digits.length < 3 && source[j] >= '0' && source[j] <= '9') {
              digits += source[j];
              j++;
            }
            out += String.fromCharCode(Math.min(255, parseInt(digits, 10)));
            i = j;
          } else {
            out += esc;
            i++;
          }
          break;
        }
      }
      continue;
    }
    out += ch;
    i++;
  }

  throw new EreaderImportError('malformed-input', 'Unterminated Lua string literal.');
}

function tokenizeLua(source: string): Token[] {
  const tokens: Token[] = [];
  let i = source.startsWith('\uFEFF') ? 1 : 0;

  while (i < source.length) {
    const ch = source[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }
    if (ch === '-' && source[i + 1] === '-') {
      const longComment = readLongBracket(source, i + 2);
      if (longComment) {
        i = longComment.nextIndex;
        continue;
      }
      const nl = source.indexOf('\n', i + 2);
      i = nl === -1 ? source.length : nl + 1;
      continue;
    }
    if (tokens.length >= MAX_TOKENS) {
      throw new EreaderImportError('malformed-input', 'Lua metadata file exceeds token limit.');
    }

    switch (ch) {
      case '{':
        tokens.push({ type: 'lbrace', value: ch });
        i++;
        continue;
      case '}':
        tokens.push({ type: 'rbrace', value: ch });
        i++;
        continue;
      case '[': {
        const longStr = readLongBracket(source, i);
        if (longStr) {
          tokens.push({ type: 'string', value: longStr.value });
          i = longStr.nextIndex;
        } else {
          tokens.push({ type: 'lbracket', value: ch });
          i++;
        }
        continue;
      }
      case ']':
        tokens.push({ type: 'rbracket', value: ch });
        i++;
        continue;
      case '=':
        tokens.push({ type: 'eq', value: ch });
        i++;
        continue;
      case ',':
        tokens.push({ type: 'comma', value: ch });
        i++;
        continue;
      case ';':
        tokens.push({ type: 'semi', value: ch });
        i++;
        continue;
      case '"':
      case "'": {
        const str = decodeLuaString(source, i);
        tokens.push({ type: 'string', value: str.value });
        i = str.nextIndex;
        continue;
      }
      default:
        break;
    }

    if (
      (ch >= '0' && ch <= '9') ||
      (ch === '-' && source[i + 1] !== undefined && source[i + 1] >= '0' && source[i + 1] <= '9')
    ) {
      const rest = source.slice(i);
      const match = /^-?(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(rest);
      if (!match) {
        throw new EreaderImportError('malformed-input', `Invalid Lua number at offset ${i}.`);
      }
      tokens.push({ type: 'number', value: match[0] });
      i += match[0].length;
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let j = i + 1;
      while (j < source.length && /[a-zA-Z0-9_]/.test(source[j])) j++;
      tokens.push({ type: 'ident', value: source.slice(i, j) });
      i = j;
      continue;
    }

    throw new EreaderImportError('malformed-input', `Unexpected character '${ch}' in Lua file.`);
  }

  return tokens;
}

function isLuaTable(value: LuaValue | undefined): value is LuaTable {
  return typeof value === 'object' && value !== null && '__luaTable' in value;
}

/**
 * Parses a KOReader Lua metadata table (`return { ... }`) using a bounded,
 * CSP-safe recursive-descent parser (no `eval` or `new Function`).
 */
export function parseLuaTable(source: string): Record<string, unknown> {
  assertSizeWithinLimit(source);
  const tokens = tokenizeLua(source);
  let pos = 0;

  if (tokens[pos]?.type === 'ident' && tokens[pos].value === 'return') {
    pos++;
  }

  const parseValue = (depth: number): LuaValue => {
    const token = tokens[pos];
    if (!token) {
      throw new EreaderImportError('malformed-input', 'Unexpected end of Lua metadata.');
    }
    if (token.type === 'lbrace') {
      return parseTable(depth + 1);
    }
    if (token.type === 'string') {
      pos++;
      return token.value;
    }
    if (token.type === 'number') {
      pos++;
      const num = Number(token.value);
      if (!Number.isFinite(num)) {
        throw new EreaderImportError('malformed-input', `Invalid finite number: ${token.value}`);
      }
      return num;
    }
    if (token.type === 'ident') {
      pos++;
      if (token.value === 'true') return true;
      if (token.value === 'false') return false;
      if (token.value === 'nil') return null;
      throw new EreaderImportError('malformed-input', `Unsupported Lua identifier: ${token.value}`);
    }
    throw new EreaderImportError('malformed-input', `Unexpected Lua token: ${token.type}`);
  };

  const parseTable = (depth: number): LuaTable => {
    if (depth > KOREADER_MAX_NESTING_DEPTH) {
      throw new EreaderImportError(
        'nesting-limit-exceeded',
        `Lua table nesting exceeds maximum depth of ${KOREADER_MAX_NESTING_DEPTH}.`
      );
    }
    pos++; // consume '{'
    const entries: Array<{ key: string | number; value: LuaValue }> = [];
    const map = new Map<string | number, LuaValue>();
    let arrayIndex = 1;

    while (pos < tokens.length && tokens[pos].type !== 'rbrace') {
      let key: string | number;
      if (tokens[pos].type === 'lbracket') {
        pos++;
        const keyToken = tokens[pos];
        if (!keyToken || (keyToken.type !== 'string' && keyToken.type !== 'number')) {
          throw new EreaderImportError('malformed-input', 'Unsupported Lua bracket table key.');
        }
        key = keyToken.type === 'number' ? Number(keyToken.value) : keyToken.value;
        pos++;
        if (tokens[pos]?.type !== 'rbracket') {
          throw new EreaderImportError('malformed-input', 'Expected "]" after Lua table key.');
        }
        pos++;
        if (tokens[pos]?.type !== 'eq') {
          throw new EreaderImportError('malformed-input', 'Expected "=" after Lua table key.');
        }
        pos++;
      } else if (tokens[pos].type === 'ident' && tokens[pos + 1]?.type === 'eq') {
        key = tokens[pos].value;
        pos += 2;
      } else {
        key = arrayIndex++;
      }

      const value = parseValue(depth);
      entries.push({ key, value });
      map.set(key, value);

      if (tokens[pos]?.type === 'comma' || tokens[pos]?.type === 'semi') {
        pos++;
      } else if (tokens[pos]?.type !== 'rbrace') {
        throw new EreaderImportError('malformed-input', 'Expected "," or "}" in Lua table.');
      }
    }

    if (tokens[pos]?.type !== 'rbrace') {
      throw new EreaderImportError('malformed-input', 'Unterminated Lua table literal.');
    }
    pos++; // consume '}'
    return { __luaTable: true, entries, map };
  };

  if (tokens[pos]?.type !== 'lbrace') {
    throw new EreaderImportError('malformed-input', 'Expected a top-level Lua table.');
  }

  const root = parseTable(1);
  if (pos !== tokens.length) {
    throw new EreaderImportError('malformed-input', 'Unexpected trailing tokens in Lua metadata.');
  }

  return luaTableToJs(root) as Record<string, unknown>;
}

function luaTableToJs(table: LuaTable): Record<string, unknown> | unknown[] {
  const isSequentialArray =
    table.entries.length > 0 && table.entries.every((entry, idx) => entry.key === idx + 1);

  if (isSequentialArray) {
    return table.entries.map((entry) =>
      isLuaTable(entry.value) ? luaTableToJs(entry.value) : entry.value
    );
  }

  const obj: Record<string, unknown> = {};
  for (const { key, value } of table.entries) {
    obj[String(key)] = isLuaTable(value) ? luaTableToJs(value) : value;
  }
  return obj;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function asPositiveInt(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const rounded = Math.round(value);
  return rounded >= 1 && rounded <= 100_000 ? rounded : undefined;
}

function extractIsbnFromText(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const direct = normalizeIsbn(raw);
  if (direct) return direct;
  const matches = raw.match(/(?:97[89][-\s]?\d(?:[-\s]?\d){9}|\b\d[-\s]?\d{8}[-\s]?[\dXx]\b)/g);
  if (!matches) return undefined;
  for (const candidate of matches) {
    const normalized = normalizeIsbn(candidate);
    if (normalized) return normalized;
  }
  return undefined;
}

function cleanTitleFromFileName(fileName: string): string {
  const base = fileName.replace(/^.*[/\\]/, '');
  const stripped = base
    .replace(/^metadata\./i, '')
    .replace(/(?:\.(?:lua|sdr|json|epub|pdf|mobi|azw3|fb2|cbz|cbr))+$/gi, '')
    .replace(/[_]+/g, ' ')
    .trim();
  return stripped || 'Untitled';
}

function toAnnotation(entry: unknown): EreaderImportedAnnotation | null {
  const rec = asRecord(entry);
  if (!rec) return null;
  const text = asString(rec['text']) ?? asString(rec['highlight']) ?? '';
  const note = asString(rec['note']);
  const chapter = asString(rec['chapter']);
  const pageNumber = asPositiveInt(rec['pageno'] ?? rec['page']);
  const createdAt = asString(rec['datetime'] ?? rec['time'] ?? rec['date']);

  if (!text && !note) {
    if (pageNumber || chapter) {
      return {
        type: 'bookmark',
        text: chapter ? `Bookmark — ${chapter}` : `Bookmark (p. ${pageNumber})`,
        ...(chapter ? { chapter } : {}),
        ...(pageNumber ? { pageNumber } : {}),
        ...(createdAt ? { createdAt } : {}),
      };
    }
    return null;
  }

  return {
    type: text ? 'quote' : 'note',
    text: text.slice(0, 20_000),
    ...(note ? { note: note.slice(0, 10_000) } : {}),
    ...(chapter ? { chapter: chapter.slice(0, 500) } : {}),
    ...(pageNumber ? { pageNumber } : {}),
    ...(createdAt ? { createdAt: createdAt.slice(0, 100) } : {}),
  };
}

function collectAnnotations(raw: unknown): EreaderImportedAnnotation[] {
  if (Array.isArray(raw)) {
    return raw.map(toAnnotation).filter((item): item is EreaderImportedAnnotation => item !== null);
  }
  const rec = asRecord(raw);
  if (!rec) return [];
  const results: EreaderImportedAnnotation[] = [];
  for (const value of Object.values(rec)) {
    if (Array.isArray(value)) {
      for (const nested of value) {
        const mapped = toAnnotation(nested);
        if (mapped) results.push(mapped);
      }
    } else {
      const mapped = toAnnotation(value);
      if (mapped) results.push(mapped);
    }
  }
  return results;
}

/**
 * Parses a KOReader `.sdr/metadata.*.lua` sidecar file into a normalized `EreaderImportedBook`.
 */
export function parseKoreaderLua(source: string, fileName: string): EreaderImportedBook {
  const root = parseLuaTable(source);
  const docProps = asRecord(root['doc_props']);
  const stats = asRecord(root['stats']);
  const summary = asRecord(root['summary']);

  const title =
    asString(docProps?.['title']) ?? asString(stats?.['title']) ?? cleanTitleFromFileName(fileName);
  const author =
    asString(docProps?.['authors']) ??
    asString(docProps?.['author']) ??
    asString(stats?.['authors']) ??
    '';
  const isbn = extractIsbnFromText(asString(docProps?.['identifiers']));

  const totalPages = asPositiveInt(root['doc_pages'] ?? root['pages'] ?? stats?.['pages']);

  const rawPercent = root['percent_finished'];
  const percentFinished =
    typeof rawPercent === 'number' && Number.isFinite(rawPercent)
      ? Math.max(0, Math.min(1, rawPercent))
      : undefined;

  const currentPage =
    totalPages !== undefined && percentFinished !== undefined
      ? Math.round(totalPages * percentFinished)
      : undefined;

  const readStatus =
    summary?.['status'] === 'complete' || percentFinished === 1
      ? 'completed'
      : percentFinished !== undefined && percentFinished > 0
        ? 'reading'
        : undefined;

  const lastReadAt = asString(summary?.['modified']);
  const annotations = [
    ...collectAnnotations(root['bookmarks']),
    ...collectAnnotations(root['annotations']),
  ];

  return {
    sourceKind: 'koreader-lua',
    sourceFileName: fileName,
    title: title.slice(0, 500),
    author: author.slice(0, 500),
    ...(isbn ? { isbn } : {}),
    ...(totalPages !== undefined ? { totalPages } : {}),
    ...(currentPage !== undefined ? { currentPage } : {}),
    ...(percentFinished !== undefined ? { percentFinished } : {}),
    ...(readStatus ? { readStatus } : {}),
    ...(lastReadAt ? { lastReadAt } : {}),
    annotations,
  };
}

/**
 * Parses a KOReader exported JSON highlight file (`{ title, author, entries: [...] }`).
 */
export function parseKoreaderJson(source: string, fileName: string): EreaderImportedBook[] {
  assertSizeWithinLimit(source);
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new EreaderImportError('malformed-input', 'Invalid JSON in KOReader highlight export.');
  }

  const list = Array.isArray(parsed) ? parsed : [parsed];
  const books: EreaderImportedBook[] = [];

  for (const item of list) {
    const rec = asRecord(item);
    if (!rec) continue;
    const title = asString(rec['title']) ?? cleanTitleFromFileName(fileName);
    const author = asString(rec['author']) ?? asString(rec['authors']) ?? '';
    const isbn = extractIsbnFromText(asString(rec['isbn']) ?? asString(rec['identifiers']));
    const entries = collectAnnotations(rec['entries'] ?? rec['highlights'] ?? rec['annotations']);

    books.push({
      sourceKind: 'koreader-json',
      sourceFileName: fileName,
      title: title.slice(0, 500),
      author: author.slice(0, 500),
      ...(isbn ? { isbn } : {}),
      annotations: entries,
    });
  }

  if (books.length === 0) {
    throw new EreaderImportError('malformed-input', 'No valid KOReader entries found in JSON.');
  }

  return books;
}
