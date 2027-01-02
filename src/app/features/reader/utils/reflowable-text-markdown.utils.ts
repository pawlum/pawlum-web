import {
  escapeHtml,
  markdownToSafeHtml,
  plainTextToSafeHtml,
} from '@features/books/utils/ebook-text-document.utils';
import type { AdaptedEpubSection, AdaptedTocNode } from './reflowable-document-adapter.utils';

export const MAX_TXT_CHUNK_BYTES = 25_000;

const TXT_CHAPTER_HEADING_RE =
  /^(?:chapter|cap[ií]tulo|part|parte|book|libro|act|acto|section|secci[oó]n|prologue|pr[oó]logo|epilogue|ep[ií]logo)\b.*$/i;

const UTF8_ENCODER = new TextEncoder();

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

export function makeTocHierarchy(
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
