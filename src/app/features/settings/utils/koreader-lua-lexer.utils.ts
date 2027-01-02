import { EreaderImportError } from '../models/ereader-import.model';

const MAX_TOKENS = 250_000;

export interface Token {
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

export function tokenizeLua(source: string): Token[] {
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
