import {
  escapeHtml,
  markdownToSafeHtml,
  plainTextToSafeHtml,
  stripFileExtension,
} from '@features/books/utils/ebook-text-document.utils';
import { createZipArchive, type ZipEntryInput } from '@features/settings/utils/zip-archive.utils';
import { EBOOK_IFRAME_CSP } from './foliate-sanitizer.utils';

export type ReflowableDocumentFormat = 'txt' | 'md' | 'html';

export interface AdaptedEpubSection {
  id: string;
  fileName: string;
  title: string;
  bodyXhtml: string;
}

export interface AdaptedTocNode {
  label: string;
  href: string;
  level: number;
  subitems: AdaptedTocNode[];
}

export const MAX_TXT_CHUNK_BYTES = 25_000;

const TXT_CHAPTER_HEADING_RE =
  /^(?:chapter|cap[ií]tulo|part|parte|book|libro|act|acto|section|secci[oó]n|prologue|pr[oó]logo|epilogue|ep[ií]logo)\b.*$/i;

const FORBIDDEN_HTML_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'applet',
  'base',
  'link',
  'form',
  'noscript',
]);

const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster', 'data']);
const DANGEROUS_URI_RE = /^(?:javascript|vbscript):|^data:text\/html/i;
const UTF8_ENCODER = new TextEncoder();

function isDangerousUri(rawValue: string): boolean {
  const collapsed = Array.from(rawValue)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code > 0x20 && code !== 0x7f;
    })
    .join('');
  return DANGEROUS_URI_RE.test(collapsed);
}

function byteLength(text: string): number {
  return UTF8_ENCODER.encode(text).byteLength;
}

function chunkParagraphsByBytes(paragraphs: string[], maxBytes: number): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  let currentBytes = 0;

  for (const para of paragraphs) {
    const paraBytes = byteLength(para) + 2;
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

function makeTocHierarchy(
  flat: Array<{ label: string; href: string; level: number }>
): AdaptedTocNode[] {
  const roots: AdaptedTocNode[] = [];
  const stack: AdaptedTocNode[] = [];

  for (const item of flat) {
    const node: AdaptedTocNode = {
      label: item.label,
      href: item.href,
      level: item.level,
      subitems: [],
    };
    while (stack.length > 0 && stack[stack.length - 1].level >= node.level) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].subitems.push(node);
    }
    stack.push(node);
  }
  return roots;
}

/**
 * Splits plain text into chapter-based or byte-chunked XHTML sections with TOC entries.
 */
export function splitPlainTextIntoSections(
  rawText: string,
  fallbackTitle: string
): { sections: AdaptedEpubSection[]; toc: AdaptedTocNode[] } {
  const normalized = rawText.replace(/\r\n?/g, '\n');
  const rawBlocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);

  if (rawBlocks.length === 0) {
    const safeTitle = fallbackTitle || 'Document';
    return {
      sections: [
        {
          id: 'section-1',
          fileName: 'section-1.xhtml',
          title: safeTitle,
          bodyXhtml: '<p></p>',
        },
      ],
      toc: [{ label: safeTitle, href: 'section-1.xhtml', level: 1, subitems: [] }],
    };
  }

  const chapterGroups: Array<{ title: string; blocks: string[]; isDetected: boolean }> = [];
  for (const block of rawBlocks) {
    const lines = block.split('\n');
    const firstLine = lines[0].trim();
    const isChapter =
      firstLine.length > 0 && firstLine.length <= 120 && TXT_CHAPTER_HEADING_RE.test(firstLine);

    if (isChapter) {
      const remainder = lines.slice(1).join('\n').trim();
      chapterGroups.push({
        title: firstLine,
        blocks: remainder ? [remainder] : [],
        isDetected: true,
      });
    } else if (chapterGroups.length === 0) {
      chapterGroups.push({
        title: fallbackTitle || 'Document',
        blocks: [block],
        isDetected: false,
      });
    } else {
      chapterGroups[chapterGroups.length - 1].blocks.push(block);
    }
  }

  const sections: AdaptedEpubSection[] = [];
  const toc: AdaptedTocNode[] = [];
  let sectionIndex = 0;

  for (const group of chapterGroups) {
    const chunks =
      group.blocks.length > 0 ? chunkParagraphsByBytes(group.blocks, MAX_TXT_CHUNK_BYTES) : [[]];

    chunks.forEach((chunk, chunkIdx) => {
      sectionIndex += 1;
      const id = `section-${sectionIndex}`;
      const fileName = `${id}.xhtml`;
      const isContinuation = chunkIdx > 0;
      const headingHtml =
        group.isDetected && !isContinuation ? `<h1>${escapeHtml(group.title)}</h1>\n` : '';
      const bodyHtml = chunk.length > 0 ? plainTextToSafeHtml(chunk.join('\n\n')).html : '<p></p>';
      const label =
        group.isDetected || chunks.length === 1
          ? isContinuation
            ? `${group.title} (${chunkIdx + 1})`
            : group.title
          : `${fallbackTitle || 'Section'} ${sectionIndex}`;

      sections.push({ id, fileName, title: label, bodyXhtml: `${headingHtml}${bodyHtml}` });
      if (!isContinuation || !group.isDetected) {
        toc.push({ label, href: fileName, level: 1, subitems: [] });
      }
    });
  }

  return { sections, toc };
}

/**
 * Splits Markdown into semantic XHTML sections on `#`/`##` headings with a hierarchical TOC.
 */
export function splitMarkdownIntoSections(
  markdown: string,
  fallbackTitle: string
): { title?: string; sections: AdaptedEpubSection[]; toc: AdaptedTocNode[] } {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const rawChunks: Array<{ headingLevel: number; headingText: string; lines: string[] }> = [];
  let inCodeFence = false;
  let fenceChar = '';

  for (const line of lines) {
    const trimmed = line.trim();
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fenceMatch) {
      if (!inCodeFence) {
        inCodeFence = true;
        fenceChar = fenceMatch[1][0];
      } else if (trimmed[0] === fenceChar) {
        inCodeFence = false;
        fenceChar = '';
      }
    }

    const headingMatch = !inCodeFence ? /^(#{1,2})\s+(.+)$/.exec(trimmed) : null;
    if (headingMatch) {
      rawChunks.push({
        headingLevel: headingMatch[1].length,
        headingText: headingMatch[2].replace(/\s+#+$/, '').trim(),
        lines: [line],
      });
    } else if (rawChunks.length === 0) {
      rawChunks.push({
        headingLevel: 1,
        headingText: fallbackTitle || 'Document',
        lines: [line],
      });
    } else {
      rawChunks[rawChunks.length - 1].lines.push(line);
    }
  }

  const sections: AdaptedEpubSection[] = [];
  const flatToc: Array<{ label: string; href: string; level: number }> = [];
  let docTitle: string | undefined;

  rawChunks.forEach((chunk, idx) => {
    const sectionIndex = idx + 1;
    const id = `section-${sectionIndex}`;
    const fileName = `${id}.xhtml`;
    const parsed = markdownToSafeHtml(chunk.lines.join('\n'));
    if (!docTitle && parsed.title) {
      docTitle = parsed.title;
    }

    sections.push({
      id,
      fileName,
      title: chunk.headingText,
      bodyXhtml: parsed.html || '<p></p>',
    });

    if (parsed.toc.length > 0) {
      const first = parsed.toc[0];
      flatToc.push({ label: first.label, href: fileName, level: chunk.headingLevel });
      for (let i = 1; i < parsed.toc.length; i++) {
        const sub = parsed.toc[i];
        flatToc.push({
          label: sub.label,
          href: `${fileName}${sub.href ?? ''}`,
          level: Math.min(3, chunk.headingLevel + 1),
        });
      }
    } else if (chunk.lines.some((l) => l.trim().length > 0)) {
      flatToc.push({ label: chunk.headingText, href: fileName, level: chunk.headingLevel });
    }
  });

  const safeSections =
    sections.length > 0
      ? sections
      : [
          {
            id: 'section-1',
            fileName: 'section-1.xhtml',
            title: fallbackTitle || 'Document',
            bodyXhtml: '<p></p>',
          },
        ];

  return {
    ...(docTitle ? { title: docTitle } : {}),
    sections: safeSections,
    toc:
      flatToc.length > 0
        ? makeTocHierarchy(flatToc)
        : [
            {
              label: safeSections[0].title,
              href: safeSections[0].fileName,
              level: 1,
              subitems: [],
            },
          ],
  };
}

function serializeSanitizedHtmlChildrenToXhtml(container: HTMLElement): string {
  const xhtmlDoc = document.implementation.createDocument(
    'http://www.w3.org/1999/xhtml',
    'body',
    null
  );
  const serializer = new XMLSerializer();
  const parts: string[] = [];

  for (const child of Array.from(container.childNodes)) {
    try {
      const imported = xhtmlDoc.importNode(child, true);
      parts.push(serializer.serializeToString(imported));
    } catch {
      const text = child.textContent ?? '';
      if (text) {
        parts.push(escapeHtml(text));
      }
    }
  }
  return parts.join('\n') || '<p></p>';
}

/**
 * Sanitizes an HTML document strictly, extracts a hierarchical TOC from headings,
 * and serializes its body into well-formed XHTML.
 */
export function buildHtmlDocumentSections(
  rawHtml: string,
  fallbackTitle: string
): {
  title?: string;
  author?: string;
  language?: string;
  sections: AdaptedEpubSection[];
  toc: AdaptedTocNode[];
} {
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  const title = doc.querySelector('title')?.textContent?.trim() || undefined;
  const author =
    doc.querySelector('meta[name="author" i]')?.getAttribute('content')?.trim() || undefined;
  const language = doc.documentElement?.getAttribute('lang')?.trim() || undefined;
  const body = doc.body;

  if (!body) {
    const label = title || fallbackTitle || 'Document';
    return {
      ...(title ? { title } : {}),
      ...(author ? { author } : {}),
      ...(language ? { language } : {}),
      sections: [
        { id: 'section-1', fileName: 'section-1.xhtml', title: label, bodyXhtml: '<p></p>' },
      ],
      toc: [{ label, href: 'section-1.xhtml', level: 1, subitems: [] }],
    };
  }

  for (const tag of FORBIDDEN_HTML_TAGS) {
    for (const el of Array.from(body.getElementsByTagName(tag))) {
      el.remove();
    }
  }

  for (const el of Array.from(body.getElementsByTagName('*'))) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || name === 'srcdoc') {
        el.removeAttribute(attr.name);
      } else if (URL_ATTRS.has(name) && isDangerousUri(attr.value)) {
        el.removeAttribute(attr.name);
      }
    }
  }

  const flatToc: Array<{ label: string; href: string; level: number }> = [];
  const headings = Array.from(body.querySelectorAll('h1, h2, h3'));
  headings.forEach((heading, index) => {
    const label = heading.textContent?.replace(/\s+/g, ' ').trim();
    if (!label) {
      return;
    }
    const id = heading.getAttribute('id')?.trim() || `heading-${index + 1}`;
    heading.setAttribute('id', id);
    const level = Number.parseInt(heading.tagName.slice(1), 10) || 1;
    flatToc.push({ label, href: `section-1.xhtml#${id}`, level });
  });

  const safeTitle = title || fallbackTitle || 'Document';
  const bodyXhtml = serializeSanitizedHtmlChildrenToXhtml(body);

  return {
    ...(title ? { title } : {}),
    ...(author ? { author } : {}),
    ...(language ? { language } : {}),
    sections: [{ id: 'section-1', fileName: 'section-1.xhtml', title: safeTitle, bodyXhtml }],
    toc:
      flatToc.length > 0
        ? makeTocHierarchy(flatToc)
        : [{ label: safeTitle, href: 'section-1.xhtml', level: 1, subitems: [] }],
  };
}

function renderNavList(nodes: readonly AdaptedTocNode[]): string {
  if (nodes.length === 0) {
    return '';
  }
  const items = nodes.map((node) => {
    const sub = node.subitems.length > 0 ? renderNavList(node.subitems) : '';
    return `<li><a href="${escapeHtml(node.href)}">${escapeHtml(node.label)}</a>${sub}</li>`;
  });
  return `<ol>${items.join('')}</ol>`;
}

function wrapSectionXhtml(title: string, language: string, bodyXhtml: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${escapeHtml(language)}" lang="${escapeHtml(language)}">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="${escapeHtml(EBOOK_IFRAME_CSP)}" />
  <title>${escapeHtml(title)}</title>
</head>
<body>
${bodyXhtml}
</body>
</html>`;
}

/**
 * Converts a `.txt`, `.md`, or `.html`/`.htm` `File`/`Blob` into a minimal, valid
 * in-memory EPUB 3 `File` consumable by `foliate-js`.
 */
export async function adaptReflowableDocumentToEpubFile(
  rawFile: File | Blob,
  name: string,
  format: ReflowableDocumentFormat
): Promise<File> {
  const rawText = await rawFile.text();
  const baseTitle = stripFileExtension(name) || 'Document';
  let title = baseTitle;
  let author: string | undefined;
  let language = 'es';
  let sections: AdaptedEpubSection[];
  let toc: AdaptedTocNode[];

  if (format === 'html') {
    const parsed = buildHtmlDocumentSections(rawText, baseTitle);
    title = parsed.title || baseTitle;
    author = parsed.author;
    language = parsed.language || 'es';
    sections = parsed.sections;
    toc = parsed.toc;
  } else if (format === 'md') {
    const parsed = splitMarkdownIntoSections(rawText, baseTitle);
    title = parsed.title || baseTitle;
    sections = parsed.sections;
    toc = parsed.toc;
  } else {
    const parsed = splitPlainTextIntoSections(rawText, baseTitle);
    sections = parsed.sections;
    toc = parsed.toc;
  }

  const bookId = `urn:pawlum:adapted:${encodeURIComponent(baseTitle)}:${rawText.length}`;
  const manifestItems = [
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" />`,
    ...sections.map(
      (sec) => `<item id="${sec.id}" href="${sec.fileName}" media-type="application/xhtml+xml" />`
    ),
  ].join('\n    ');
  const spineItems = sections.map((sec) => `<itemref idref="${sec.id}" />`).join('\n    ');

  const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml" />
  </rootfiles>
</container>`;

  const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${escapeHtml(bookId)}</dc:identifier>
    <dc:title>${escapeHtml(title)}</dc:title>
    <dc:language>${escapeHtml(language)}</dc:language>${
      author ? `\n    <dc:creator>${escapeHtml(author)}</dc:creator>` : ''
    }
    <meta property="dcterms:modified">2026-01-01T00:00:00Z</meta>
  </metadata>
  <manifest>
    ${manifestItems}
  </manifest>
  <spine>
    ${spineItems}
  </spine>
</package>`;

  const navXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeHtml(language)}" lang="${escapeHtml(language)}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>${escapeHtml(title)}</h1>
    ${renderNavList(toc)}
  </nav>
</body>
</html>`;

  const entries: ZipEntryInput[] = [
    { path: 'mimetype', data: 'application/epub+zip' },
    { path: 'META-INF/container.xml', data: containerXml },
    { path: 'OEBPS/content.opf', data: contentOpf },
    { path: 'OEBPS/nav.xhtml', data: navXhtml },
    ...sections.map((sec) => ({
      path: `OEBPS/${sec.fileName}`,
      data: wrapSectionXhtml(sec.title, language, sec.bodyXhtml),
    })),
  ];

  const zipBytes = createZipArchive(entries);
  const safeBaseName = baseTitle.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || 'book';
  return new File([zipBytes as BlobPart], `${safeBaseName}.epub`, {
    type: 'application/epub+zip',
  });
}
