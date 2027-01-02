import { EreaderImportError } from '../models/ereader-import.model';
import { tokenizeLua } from './koreader-lua-lexer.utils';

export const KOREADER_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const KOREADER_MAX_NESTING_DEPTH = 32;

type LuaValue = string | number | boolean | null | LuaTable;

interface LuaTable {
  readonly __luaTable: true;
  readonly entries: Array<{ key: string | number; value: LuaValue }>;
  readonly map: Map<string | number, LuaValue>;
}

const textEncoder = new TextEncoder();

export function assertSizeWithinLimit(source: string): void {
  const byteLength = textEncoder.encode(source).byteLength;
  if (byteLength > KOREADER_MAX_FILE_BYTES) {
    throw new EreaderImportError(
      'file-too-large',
      `KOReader file exceeds maximum supported size of ${KOREADER_MAX_FILE_BYTES} bytes.`
    );
  }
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
