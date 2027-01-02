import { EbookExtractedMetadata, EbookTocItem } from '@domain/books/models/ebook.model';

export const TEXT_VIRTUAL_PAGE_CHARS = 1800;
const MAX_TOC_PREVIEW_ITEMS = 60;
const MAX_DESCRIPTION_LENGTH = 4000;

const FORBIDDEN_HTML_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'link',
  'base',
  'form',
  'noscript',
]);

export interface ParsedTextDocumentResult {
  html: string;
  title?: string;
  author?: string;
  description?: string;
  language?: string;
  toc: EbookTocItem[];
}

export function estimateTextVirtualPages(text: string): number {
  const normalizedLength = text.replace(/\s+/g, ' ').trim().length;
  if (normalizedLength === 0) {
    return 1;
  }
  return Math.max(1, Math.round(normalizedLength / TEXT_VIRTUAL_PAGE_CHARS));
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function stripFileExtension(fileName: string): string {
  return fileName
    .trim()
    .replace(/\.(?:markdown|html|htm|txt|md)$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugifyHeadingId(label: string, index: number): string {
  const slug = label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug ? `${slug}-${index}` : `section-${index}`;
}

function formatInlineMarkdown(raw: string): string {
  let result = escapeHtml(raw);
  // Inline code first using placeholder tokens to avoid nested formatting
  const codeSpans: string[] = [];
  result = result.replace(/`([^`]+)`/g, (_match, code: string) => {
    const token = `\u0000CODE${codeSpans.length}\u0000`;
    codeSpans.push(`<code>${code}</code>`);
    return token;
  });

  // Safe links (http/https or relative fragment)
  result = result.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, text: string, href: string) => {
    const unescapedHref = href.replace(/&amp;/g, '&').trim();
    if (/^(https?:\/\/|#)/i.test(unescapedHref)) {
      return `<a href="${escapeHtml(unescapedHref)}" rel="noopener noreferrer">${text}</a>`;
    }
    return text;
  });

  // Bold + italic, bold, italic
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

/**
 * Converts Markdown into sanitized, self-contained HTML and extracts a heading-based TOC.
 */
export function markdownToSafeHtml(markdown: string): ParsedTextDocumentResult {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const htmlParts: string[] = [];
  const toc: EbookTocItem[] = [];
  let title: string | undefined;

  let inCodeBlock = false;
  let codeLines: string[] = [];
  let paragraphLines: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let quoteLines: string[] = [];
  let headingIndex = 0;

  const flushParagraph = (): void => {
    if (paragraphLines.length === 0) {
      return;
    }
    htmlParts.push(`<p>${paragraphLines.map(formatInlineMarkdown).join(' ')}</p>`);
    paragraphLines = [];
  };

  const flushList = (): void => {
    if (!listType) {
      return;
    }
    htmlParts.push(`</${listType}>`);
    listType = null;
  };

  const flushQuote = (): void => {
    if (quoteLines.length === 0) {
      return;
    }
    htmlParts.push(
      `<blockquote><p>${quoteLines.map(formatInlineMarkdown).join(' ')}</p></blockquote>`
    );
    quoteLines = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (/^```/.test(trimmed)) {
      flushParagraph();
      flushList();
      flushQuote();
      if (inCodeBlock) {
        htmlParts.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        codeLines = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(rawLine);
      continue;
    }

    if (trimmed.length === 0) {
      flushParagraph();
      flushList();
      flushQuote();
      continue;
    }

    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      flushParagraph();
      flushList();
      flushQuote();
      const level = headingMatch[1].length;
      const rawText = headingMatch[2].replace(/\s+#+$/, '').trim();
      const id = slugifyHeadingId(rawText, ++headingIndex);
      if (level === 1 && !title) {
        title = rawText;
      }
      if (level <= 3 && toc.length < MAX_TOC_PREVIEW_ITEMS) {
        toc.push({ label: rawText, href: `#${id}` });
      }
      htmlParts.push(`<h${level} id="${id}">${formatInlineMarkdown(rawText)}</h${level}>`);
      continue;
    }

    const quoteMatch = /^>\s?(.*)$/.exec(trimmed);
    if (quoteMatch) {
      flushParagraph();
      flushList();
      quoteLines.push(quoteMatch[1]);
      continue;
    }

    const ulMatch = /^[-*+]\s+(.+)$/.exec(trimmed);
    if (ulMatch) {
      flushParagraph();
      flushQuote();
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
        htmlParts.push('<ul>');
      }
      htmlParts.push(`<li>${formatInlineMarkdown(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (olMatch) {
      flushParagraph();
      flushQuote();
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
        htmlParts.push('<ol>');
      }
      htmlParts.push(`<li>${formatInlineMarkdown(olMatch[1])}</li>`);
      continue;
    }

    if (/^([-*_]){3,}$/.test(trimmed)) {
      flushParagraph();
      flushList();
      flushQuote();
      htmlParts.push('<hr />');
      continue;
    }

    flushList();
    flushQuote();
    paragraphLines.push(trimmed);
  }

  if (inCodeBlock && codeLines.length > 0) {
    htmlParts.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }
  flushParagraph();
  flushList();
  flushQuote();

  return {
    html: htmlParts.join('\n'),
    ...(title ? { title } : {}),
    toc,
  };
}

/**
 * Converts plain text into escaped HTML paragraphs.
 */
export function plainTextToSafeHtml(text: string): ParsedTextDocumentResult {
  const blocks = text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);

  const html = blocks
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br />')}</p>`)
    .join('\n');

  return { html, toc: [] };
}

/**
 * Sanitizes an HTML document, removes dangerous elements/attributes, and extracts metadata + TOC.
 */
export function sanitizeHtmlDocumentContent(rawHtml: string): ParsedTextDocumentResult {
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  const title = doc.querySelector('title')?.textContent?.trim() || undefined;
  const author =
    doc.querySelector('meta[name="author" i]')?.getAttribute('content')?.trim() || undefined;
  const rawDescription =
    doc.querySelector('meta[name="description" i]')?.getAttribute('content')?.trim() || undefined;
  const description = rawDescription ? rawDescription.slice(0, MAX_DESCRIPTION_LENGTH) : undefined;
  const language = doc.documentElement?.getAttribute('lang')?.trim() || undefined;

  const body = doc.body;
  if (!body) {
    return {
      html: '',
      ...(title ? { title } : {}),
      ...(author ? { author } : {}),
      ...(description ? { description } : {}),
      ...(language ? { language } : {}),
      toc: [],
    };
  }

  for (const tagName of FORBIDDEN_HTML_TAGS) {
    const nodes = Array.from(body.getElementsByTagName(tagName));
    for (const node of nodes) {
      node.remove();
    }
  }

  const allElements = Array.from(body.getElementsByTagName('*'));
  for (const el of allElements) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (
        (name === 'href' || name === 'src' || name === 'xlink:href') &&
        (value.startsWith('javascript:') ||
          value.startsWith('vbscript:') ||
          value.startsWith('data:text/html'))
      ) {
        el.removeAttribute(attr.name);
      }
    }
  }

  const toc: EbookTocItem[] = [];
  const headings = Array.from(body.querySelectorAll('h1, h2, h3'));
  headings.forEach((heading, index) => {
    const label = heading.textContent?.replace(/\s+/g, ' ').trim();
    if (!label || toc.length >= MAX_TOC_PREVIEW_ITEMS) {
      return;
    }
    const id = heading.getAttribute('id')?.trim() || slugifyHeadingId(label, index + 1);
    heading.setAttribute('id', id);
    toc.push({ label, href: `#${id}` });
  });

  return {
    html: body.innerHTML,
    ...(title ? { title } : {}),
    ...(author ? { author } : {}),
    ...(description ? { description } : {}),
    ...(language ? { language } : {}),
    toc,
  };
}

/**
 * Extracts normalized metadata, heading TOC, and virtual page count from `.txt`, `.md`, or `.html` files.
 */
export async function extractTextDocumentMetadata(
  file: File,
  format: 'txt' | 'md' | 'html'
): Promise<EbookExtractedMetadata> {
  const rawText = await file.text();
  const fallbackTitle = stripFileExtension(file.name);

  if (format === 'html') {
    const parsed = sanitizeHtmlDocumentContent(rawText);
    const plainContent =
      new DOMParser().parseFromString(parsed.html, 'text/html').body?.textContent ?? '';
    const title = parsed.title || fallbackTitle || undefined;
    return {
      format,
      ...(title ? { title } : {}),
      ...(parsed.author ? { author: parsed.author } : {}),
      ...(parsed.description ? { description: parsed.description } : {}),
      ...(parsed.language ? { language: parsed.language } : {}),
      estimatedPages: estimateTextVirtualPages(plainContent || rawText),
      ...(parsed.toc.length > 0 ? { totalChapters: parsed.toc.length, toc: parsed.toc } : {}),
    };
  }

  if (format === 'md') {
    const parsed = markdownToSafeHtml(rawText);
    const title = parsed.title || fallbackTitle || undefined;
    return {
      format,
      ...(title ? { title } : {}),
      estimatedPages: estimateTextVirtualPages(rawText),
      ...(parsed.toc.length > 0 ? { totalChapters: parsed.toc.length, toc: parsed.toc } : {}),
    };
  }

  return {
    format,
    ...(fallbackTitle ? { title: fallbackTitle } : {}),
    estimatedPages: estimateTextVirtualPages(rawText),
  };
}
