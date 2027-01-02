import { escapeHtml, stripFileExtension } from '@features/books/utils/ebook-text-document.utils';
import { buildReflowableEpub } from './reflowable-epub-builder.utils';
import {
  makeTocHierarchy,
  splitMarkdownIntoSections,
  splitPlainTextIntoSections,
} from './reflowable-text-markdown.utils';
export {
  MAX_TXT_CHUNK_BYTES,
  splitMarkdownIntoSections,
  splitPlainTextIntoSections,
} from './reflowable-text-markdown.utils';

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
function isDangerousUri(rawValue: string): boolean {
  const collapsed = Array.from(rawValue)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code > 0x20 && code !== 0x7f;
    })
    .join('');
  return DANGEROUS_URI_RE.test(collapsed);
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

  return buildReflowableEpub(baseTitle, rawText, title, author, language, sections, toc);
}
