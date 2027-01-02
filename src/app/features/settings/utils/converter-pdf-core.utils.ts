import { decodeHtmlEntities } from './converter-parsers.utils';

const WIN_ANSI_EXTENDED: Readonly<Record<number, number>> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};

export interface PdfBlock {
  kind: 'h1' | 'h2' | 'h3' | 'p' | 'quote' | 'li' | 'code' | 'hr';
  text: string;
}

export const PDF_ASCII_ENCODER = new TextEncoder();

export class PdfBinaryBuilder {
  private readonly chunks: Uint8Array[] = [];
  private readonly offsets: number[] = [0];
  private byteLength = 0;

  constructor() {
    this.pushBytes(
      new Uint8Array([
        0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a,
      ])
    );
  }

  allocateObjectId(): number {
    const id = this.offsets.length;
    this.offsets.push(0);
    return id;
  }

  writeObject(id: number, body: string): void {
    this.offsets[id] = this.byteLength;
    this.pushAscii(`${id} 0 obj\n${body}\nendobj\n`);
  }

  writeStreamObject(id: number, dictEntries: string, streamBytes: Uint8Array): void {
    this.offsets[id] = this.byteLength;
    this.pushAscii(`${id} 0 obj\n<< ${dictEntries} /Length ${streamBytes.byteLength} >>\nstream\n`);
    this.pushBytes(streamBytes);
    this.pushAscii('\nendstream\nendobj\n');
  }

  finalize(catalogId: number): Uint8Array {
    const xrefOffset = this.byteLength;
    const count = this.offsets.length;
    const lines: string[] = [`xref\n0 ${count}\n0000000000 65535 f \n`];
    for (let i = 1; i < count; i++) {
      lines.push(`${String(this.offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    lines.push(
      `trailer\n<< /Size ${count} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
    );
    this.pushAscii(lines.join(''));

    const output = new Uint8Array(this.byteLength);
    let cursor = 0;
    for (const chunk of this.chunks) {
      output.set(chunk, cursor);
      cursor += chunk.byteLength;
    }
    return output;
  }

  private pushAscii(text: string): void {
    this.pushBytes(PDF_ASCII_ENCODER.encode(text));
  }

  private pushBytes(bytes: Uint8Array): void {
    this.chunks.push(bytes);
    this.byteLength += bytes.byteLength;
  }
}

export function encodeWinAnsiStringLiteral(text: string): string {
  let out = '(';
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0x20;
    let byte = 0x3f;
    if (cp >= 0x20 && cp <= 0x7e) {
      byte = cp;
    } else if (cp >= 0xa0 && cp <= 0xff) {
      byte = cp;
    } else if (cp in WIN_ANSI_EXTENDED) {
      byte = WIN_ANSI_EXTENDED[cp];
    } else if (cp === 0x09) {
      byte = 0x20;
    } else {
      const folded = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const foldedCode = folded.codePointAt(0) ?? 0x3f;
      byte = foldedCode >= 0x20 && foldedCode <= 0x7e ? foldedCode : 0x3f;
    }

    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      out += `\\${String.fromCharCode(byte)}`;
    } else if (byte >= 0x20 && byte <= 0x7e) {
      out += String.fromCharCode(byte);
    } else {
      out += `\\${byte.toString(8).padStart(3, '0')}`;
    }
  }
  out += ')';
  return out;
}

export function estimateTextWidth(
  text: string,
  fontSize: number,
  fontKey: 'F1' | 'F2' | 'F3'
): number {
  let width = 0;
  const boost = fontKey === 'F2' ? 1.05 : 1;
  for (const ch of text) {
    if (fontKey === 'F3') {
      width += 0.6;
    } else if ("iljt.,:;'!| ".includes(ch)) {
      width += 0.27 * boost;
    } else if ('mwMW@'.includes(ch)) {
      width += 0.82 * boost;
    } else if (ch >= 'A' && ch <= 'Z') {
      width += 0.66 * boost;
    } else {
      width += 0.51 * boost;
    }
  }
  return width * fontSize;
}

export function wrapPdfText(
  text: string,
  maxWidth: number,
  fontSize: number,
  fontKey: 'F1' | 'F2' | 'F3'
): string[] {
  const lines: string[] = [];
  for (const rawPara of text.replace(/\r\n?/g, '\n').split('\n')) {
    const words = rawPara.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (estimateTextWidth(candidate, fontSize, fontKey) <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) {
      lines.push(current);
    }
  }
  return lines;
}

export function extractPdfBlocksFromHtml(html: string): PdfBlock[] {
  const blocks: PdfBlock[] = [];
  const cleaned = html.replace(
    /<\s*(?:script|style|noscript|iframe|object|embed)\b[^>]*>[\s\S]*?<\s*\/\s*(?:script|style|noscript|iframe|object|embed)\s*>/gi,
    ''
  );
  const blockRe =
    /<pre\b[^>]*>([\s\S]*?)<\/pre>|<(h[1-6]|p|blockquote|li)\b[^>]*>([\s\S]*?)<\/\2>|<hr\s*\/?>/gi;
  let match: RegExpExecArray | null;
  let foundAny = false;

  while ((match = blockRe.exec(cleaned)) !== null) {
    foundAny = true;
    if (match[1] !== undefined) {
      const code = decodeHtmlEntities(match[1].replace(/<[^>]+>/g, '')).replace(/\r\n?/g, '\n');
      if (code.trim()) {
        blocks.push({ kind: 'code', text: code.trimEnd() });
      }
      continue;
    }
    if (match[2] === undefined) {
      blocks.push({ kind: 'hr', text: '' });
      continue;
    }
    const tag = match[2].toLowerCase();
    const rawText = decodeHtmlEntities(
      match[3].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    )
      .replace(/[ \t]+/g, ' ')
      .trim();
    if (!rawText) {
      continue;
    }
    if (tag === 'h1') {
      blocks.push({ kind: 'h1', text: rawText });
    } else if (tag === 'h2') {
      blocks.push({ kind: 'h2', text: rawText });
    } else if (tag.startsWith('h')) {
      blocks.push({ kind: 'h3', text: rawText });
    } else if (tag === 'blockquote') {
      blocks.push({ kind: 'quote', text: rawText });
    } else if (tag === 'li') {
      blocks.push({ kind: 'li', text: `• ${rawText}` });
    } else {
      blocks.push({ kind: 'p', text: rawText });
    }
  }

  if (!foundAny) {
    const fallback = decodeHtmlEntities(cleaned.replace(/<[^>]+>/g, '')).trim();
    if (fallback) {
      blocks.push({ kind: 'p', text: fallback });
    }
  }
  return blocks;
}
