export const CONVERTER_IFRAME_CSP =
  "default-src 'none'; script-src 'none'; style-src 'unsafe-inline' blob:; img-src blob: data:; font-src blob: data:; media-src blob: data:;";

export const MAX_TXT_CHUNK_BYTES = 25_000;

const TXT_CHAPTER_HEADING_RE =
  /^(?:chapter|cap[ií]tulo|part|parte|book|libro|act|acto|section|secci[oó]n|prologue|pr[oó]logo|epilogue|ep[ií]logo)\b.*$/i;

const UTF8_ENCODER = new TextEncoder();

export interface PureTextSection {
  id: string;
  title: string;
  bodyXhtml: string;
}

export function escapeConverterHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function stripTextExtension(fileName: string): string {
  return fileName
    .trim()
    .replace(/\.(?:markdown|html|htm|txt|md)$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugifyId(label: string, index: number): string {
  const slug = label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug ? `${slug}-${index}` : `section-${index}`;
}

function formatInlineMd(raw: string): string {
  let result = escapeConverterHtml(raw);
  const codeSpans: string[] = [];
  result = result.replace(/`([^`]+)`/g, (_m, code: string) => {
    const token = `\u0000CODE${codeSpans.length}\u0000`;
    codeSpans.push(`<code>${code}</code>`);
    return token;
  });
  result = result.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, text: string, href: string) => {
    const unescaped = href.replace(/&amp;/g, '&').trim();
    if (/^(https?:\/\/|#)/i.test(unescaped)) {
      return `<a href="${escapeConverterHtml(unescaped)}" rel="noopener noreferrer">${text}</a>`;
    }
    return text;
  });
  result = result.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  result = result.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  result = result.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  result = result.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  result = result.replace(/(^|\s)_([^_]+)_(?=\s|$|[.,;:!?])/g, '$1<em>$2</em>');
  for (let i = 0; i < codeSpans.length; i++) {
    result = result.replace(`\u0000CODE${i}\u0000`, codeSpans[i]);
  }
  return result;
}

function markdownChunkToHtml(markdown: string): { html: string; title?: string } {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const parts: string[] = [];
  let title: string | undefined;
  let inCode = false;
  let codeLines: string[] = [];
  let paraLines: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let quoteLines: string[] = [];
  let headingIdx = 0;

  const flushPara = (): void => {
    if (paraLines.length > 0) {
      parts.push(`<p>${paraLines.map(formatInlineMd).join(' ')}</p>`);
      paraLines = [];
    }
  };
  const flushList = (): void => {
    if (listType) {
      parts.push(`</${listType}>`);
      listType = null;
    }
  };
  const flushQuote = (): void => {
    if (quoteLines.length > 0) {
      parts.push(`<blockquote><p>${quoteLines.map(formatInlineMd).join(' ')}</p></blockquote>`);
      quoteLines = [];
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/^```/.test(trimmed)) {
      flushPara();
      flushList();
      flushQuote();
      if (inCode) {
        parts.push(`<pre><code>${escapeConverterHtml(codeLines.join('\n'))}</code></pre>`);
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }
    if (trimmed.length === 0) {
      flushPara();
      flushList();
      flushQuote();
      continue;
    }
    const hMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (hMatch) {
      flushPara();
      flushList();
      flushQuote();
      const level = hMatch[1].length;
      const text = hMatch[2].replace(/\s+#+$/, '').trim();
      const id = slugifyId(text, ++headingIdx);
      if (level === 1 && !title) {
        title = text;
      }
      parts.push(`<h${level} id="${id}">${formatInlineMd(text)}</h${level}>`);
      continue;
    }
    const qMatch = /^>\s?(.*)$/.exec(trimmed);
    if (qMatch) {
      flushPara();
      flushList();
      quoteLines.push(qMatch[1]);
      continue;
    }
    const ulMatch = /^[-*+]\s+(.+)$/.exec(trimmed);
    if (ulMatch) {
      flushPara();
      flushQuote();
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
        parts.push('<ul>');
      }
      parts.push(`<li>${formatInlineMd(ulMatch[1])}</li>`);
      continue;
    }
    const olMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (olMatch) {
      flushPara();
      flushQuote();
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
        parts.push('<ol>');
      }
      parts.push(`<li>${formatInlineMd(olMatch[1])}</li>`);
      continue;
    }
    if (/^([-*_]){3,}$/.test(trimmed)) {
      flushPara();
      flushList();
      flushQuote();
      parts.push('<hr />');
      continue;
    }
    flushList();
    flushQuote();
    paraLines.push(trimmed);
  }

  if (inCode && codeLines.length > 0) {
    parts.push(`<pre><code>${escapeConverterHtml(codeLines.join('\n'))}</code></pre>`);
  }
  flushPara();
  flushList();
  flushQuote();
  return { html: parts.join('\n'), ...(title ? { title } : {}) };
}

function chunkParagraphsByBytes(paragraphs: string[], maxBytes: number): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  let currentBytes = 0;
  for (const para of paragraphs) {
    const paraBytes = UTF8_ENCODER.encode(para).byteLength + 2;
    if (current.length > 0 && currentBytes + paraBytes > maxBytes) {
      chunks.push(current);
      current = [];
      currentBytes = 0;
    }
    current.push(para);
    currentBytes += paraBytes;
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

export function splitPureTxtSections(rawText: string, fallbackTitle: string): PureTextSection[] {
  const blocks = rawText
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length === 0) {
    return [{ id: 'section-1', title: fallbackTitle || 'Document', bodyXhtml: '<p></p>' }];
  }

  const groups: Array<{ title: string; blocks: string[]; isDetected: boolean }> = [];
  for (const block of blocks) {
    const lines = block.split('\n');
    const first = lines[0].trim();
    if (first.length > 0 && first.length <= 120 && TXT_CHAPTER_HEADING_RE.test(first)) {
      const rest = lines.slice(1).join('\n').trim();
      groups.push({ title: first, blocks: rest ? [rest] : [], isDetected: true });
    } else if (groups.length === 0) {
      groups.push({ title: fallbackTitle || 'Document', blocks: [block], isDetected: false });
    } else {
      groups[groups.length - 1].blocks.push(block);
    }
  }

  const sections: PureTextSection[] = [];
  let idx = 0;
  for (const group of groups) {
    const chunks =
      group.blocks.length > 0 ? chunkParagraphsByBytes(group.blocks, MAX_TXT_CHUNK_BYTES) : [[]];
    chunks.forEach((chunk, cIdx) => {
      idx += 1;
      const heading =
        group.isDetected && cIdx === 0 ? `<h1>${escapeConverterHtml(group.title)}</h1>\n` : '';
      const body =
        chunk.length > 0
          ? chunk.map((b) => `<p>${escapeConverterHtml(b).replace(/\n/g, '<br />')}</p>`).join('\n')
          : '<p></p>';
      const label =
        group.isDetected || chunks.length === 1
          ? cIdx > 0
            ? `${group.title} (${cIdx + 1})`
            : group.title
          : `${fallbackTitle || 'Section'} ${idx}`;
      sections.push({ id: `section-${idx}`, title: label, bodyXhtml: `${heading}${body}` });
    });
  }
  return sections;
}

export function splitPureMarkdownSections(
  markdown: string,
  fallbackTitle: string
): { title?: string; sections: PureTextSection[]; rawChunks: string[] } {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const rawChunks: Array<{ headingText: string; lines: string[] }> = [];
  let inCode = false;
  let fence = '';

  for (const line of lines) {
    const trimmed = line.trim();
    const fMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fMatch) {
      if (!inCode) {
        inCode = true;
        fence = fMatch[1][0];
      } else if (trimmed[0] === fence) {
        inCode = false;
        fence = '';
      }
    }
    const hMatch = !inCode ? /^(#{1,2})\s+(.+)$/.exec(trimmed) : null;
    if (hMatch) {
      rawChunks.push({
        headingText: hMatch[2].replace(/\s+#+$/, '').trim(),
        lines: [line],
      });
    } else if (rawChunks.length === 0) {
      rawChunks.push({ headingText: fallbackTitle || 'Document', lines: [line] });
    } else {
      rawChunks[rawChunks.length - 1].lines.push(line);
    }
  }

  let docTitle: string | undefined;
  const sections = rawChunks.map((chunk, idx) => {
    const parsed = markdownChunkToHtml(chunk.lines.join('\n'));
    if (!docTitle && parsed.title) {
      docTitle = parsed.title;
    }
    return {
      id: `section-${idx + 1}`,
      title: chunk.headingText,
      bodyXhtml: parsed.html || '<p></p>',
    };
  });

  return {
    ...(docTitle ? { title: docTitle } : {}),
    sections:
      sections.length > 0
        ? sections
        : [{ id: 'section-1', title: fallbackTitle || 'Document', bodyXhtml: '<p></p>' }],
    rawChunks: rawChunks.map((c) => c.lines.join('\n').trim()),
  };
}
