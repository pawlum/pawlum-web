import { CONVERTER_IFRAME_CSP, escapeConverterHtml as escapeHtml } from './converter-text.utils';
import {
  ConvertedDocument,
  ConvertedImage,
  EbookConversionOptions,
} from '../models/ebook-converter.model';
import { htmlToMarkdown, stripHtmlToPlainText } from './converter-parsers.utils';
import { binaryToDataUrl, createZipArchive, type ZipEntryInput } from './zip-archive.utils';

function resolveTitle(doc: ConvertedDocument, options?: EbookConversionOptions): string {
  return options?.title?.trim() || doc.title.trim() || 'Untitled Book';
}

function resolveAuthor(
  doc: ConvertedDocument,
  options?: EbookConversionOptions
): string | undefined {
  const candidate = options?.author?.trim() || doc.author?.trim();
  return candidate || undefined;
}

function imageExtFromMime(mimeType: string): string {
  if (mimeType === 'image/png') {
    return 'png';
  }
  if (mimeType === 'image/webp') {
    return 'webp';
  }
  return 'jpg';
}

function ensureXhtmlBody(rawHtml: string): string {
  const trimmed = rawHtml.trim();
  if (!trimmed) {
    return '<p></p>';
  }
  // Ensure void HTML tags are self-closed for strict XHTML parsers (EPUB 3)
  return trimmed
    .replace(/<br\s*(?!\/)>/gi, '<br />')
    .replace(/<hr\s*(?!\/)>/gi, '<hr />')
    .replace(/<(img\b[^>]*?)(?<!\/)>/gi, '<$1 />');
}

function buildSectionXhtml(title: string, language: string, bodyHtml: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${escapeHtml(language)}" lang="${escapeHtml(language)}">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="${escapeHtml(CONVERTER_IFRAME_CSP)}" />
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css" />
</head>
<body>
${ensureXhtmlBody(bodyHtml)}
</body>
</html>`;
}

function buildCoverXhtml(title: string, language: string, coverFileName: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${escapeHtml(language)}" lang="${escapeHtml(language)}">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="${escapeHtml(CONVERTER_IFRAME_CSP)}" />
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css" />
</head>
<body class="cover-page">
  <div class="cover-wrap"><img src="${escapeHtml(coverFileName)}" alt="${escapeHtml(title)}" /></div>
</body>
</html>`;
}

const EPUB_STYLES_CSS = `body {
  font-family: Georgia, "Times New Roman", serif;
  line-height: 1.65;
  margin: 0;
  padding: 0 0.5em;
}
h1, h2, h3 {
  line-height: 1.25;
  margin: 1.4em 0 0.6em;
}
p {
  margin: 0 0 0.9em;
}
blockquote {
  border-left: 3px solid #999;
  margin: 1em 0;
  padding: 0.2em 1em;
  font-style: italic;
}
pre {
  background: #f4f4f5;
  padding: 0.8em;
  overflow-x: auto;
  font-family: monospace;
  font-size: 0.9em;
}
code {
  font-family: monospace;
}
img {
  max-width: 100%;
  height: auto;
}
.cover-page {
  margin: 0;
  padding: 0;
  text-align: center;
}
.cover-wrap img {
  max-height: 100vh;
}`;

/**
 * Generates a valid, uncompressed-mimetype-first EPUB 3 archive from a normalized `ConvertedDocument`.
 */
export function writeEpub3(doc: ConvertedDocument, options?: EbookConversionOptions): Uint8Array {
  const title = resolveTitle(doc, options);
  const author = resolveAuthor(doc, options);
  const language = doc.language || 'es';
  const modifiedIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const bookId = `urn:pawlum:converted:${encodeURIComponent(title.slice(0, 48))}:${Date.now()}`;

  const sections =
    doc.sections.length > 0
      ? doc.sections
      : [
          {
            id: 'section-1',
            title,
            level: 1,
            html: `<p>${escapeHtml(doc.description || '')}</p>`,
            plainText: doc.description || '',
          },
        ];

  const hasCover: ConvertedImage | undefined =
    doc.cover && doc.cover.bytes.byteLength > 0 ? doc.cover : undefined;
  const coverExt = hasCover ? imageExtFromMime(hasCover.mediaType) : 'jpg';
  const coverFileName = `cover.${coverExt}`;

  const manifestEntries: string[] = [
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" />`,
    `<item id="styles" href="styles.css" media-type="text/css" />`,
  ];
  const spineEntries: string[] = [];

  if (hasCover) {
    manifestEntries.push(
      `<item id="cover-image" href="${coverFileName}" media-type="${escapeHtml(hasCover.mediaType)}" properties="cover-image" />`,
      `<item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml" />`
    );
    spineEntries.push(`<itemref idref="cover-page" />`);
  }

  sections.forEach((sec, idx) => {
    const num = idx + 1;
    const itemId = `chapter-${num}`;
    const fileName = `chapter-${num}.xhtml`;
    manifestEntries.push(
      `<item id="${itemId}" href="${fileName}" media-type="application/xhtml+xml" />`
    );
    spineEntries.push(`<itemref idref="${itemId}" />`);
  });

  const navItems = sections
    .map(
      (sec, idx) =>
        `<li><a href="chapter-${idx + 1}.xhtml">${escapeHtml(sec.title || `Chapter ${idx + 1}`)}</a></li>`
    )
    .join('\n      ');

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
    }${doc.description ? `\n    <dc:description>${escapeHtml(doc.description)}</dc:description>` : ''}
    <meta property="dcterms:modified">${modifiedIso}</meta>
  </metadata>
  <manifest>
    ${manifestEntries.join('\n    ')}
  </manifest>
  <spine>
    ${spineEntries.join('\n    ')}
  </spine>
</package>`;

  const navXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeHtml(language)}" lang="${escapeHtml(language)}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css" />
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>${escapeHtml(title)}</h1>
    <ol>
      ${navItems}
    </ol>
  </nav>
</body>
</html>`;

  const zipEntries: ZipEntryInput[] = [
    { path: 'mimetype', data: 'application/epub+zip' },
    { path: 'META-INF/container.xml', data: containerXml },
    { path: 'OEBPS/content.opf', data: contentOpf },
    { path: 'OEBPS/nav.xhtml', data: navXhtml },
    { path: 'OEBPS/styles.css', data: EPUB_STYLES_CSS },
  ];

  if (hasCover) {
    zipEntries.push(
      { path: `OEBPS/${coverFileName}`, data: hasCover.bytes },
      { path: 'OEBPS/cover.xhtml', data: buildCoverXhtml(title, language, coverFileName) }
    );
  }

  sections.forEach((sec, idx) => {
    zipEntries.push({
      path: `OEBPS/chapter-${idx + 1}.xhtml`,
      data: buildSectionXhtml(sec.title || `Chapter ${idx + 1}`, language, sec.html),
    });
  });

  return createZipArchive(zipEntries);
}

/**
 * Generates a self-contained responsive HTML5 document with TOC links and clean typography.
 */
export function writeHtmlDocument(
  doc: ConvertedDocument,
  options?: EbookConversionOptions
): Uint8Array {
  const title = resolveTitle(doc, options);
  const author = resolveAuthor(doc, options);
  const language = doc.language || 'es';
  const coverDataUrl =
    doc.cover && doc.cover.bytes.byteLength > 0
      ? binaryToDataUrl(doc.cover.bytes, doc.cover.mediaType)
      : null;

  const tocHtml =
    doc.sections.length > 1
      ? `<nav class="toc" aria-label="Table of contents"><h2>Contents</h2><ol>${doc.sections
          .map(
            (sec, idx) =>
              `<li><a href="#sec-${idx + 1}">${escapeHtml(sec.title || `Section ${idx + 1}`)}</a></li>`
          )
          .join('')}</ol></nav>`
      : '';

  const bodySections = doc.sections
    .map(
      (sec, idx) => `<section id="sec-${idx + 1}" class="chapter">
${sec.html}
</section>`
    )
    .join('\n<hr class="chapter-break" />\n');

  const html = `<!DOCTYPE html>
<html lang="${escapeHtml(language)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:;" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root { color-scheme: light dark; }
    body {
      max-width: 72ch;
      margin: 0 auto;
      padding: 2rem 1.25rem 4rem;
      font-family: Georgia, "Times New Roman", serif;
      font-size: 1.0625rem;
      line-height: 1.72;
      color: #1f2328;
      background: #fffdf9;
    }
    @media (prefers-color-scheme: dark) {
      body { color: #e6e4df; background: #141416; }
      .toc, pre { background: #1e1e22; border-color: #323238; }
      a { color: #9ec5fe; }
    }
    header.book-header { text-align: center; margin-bottom: 2.5rem; }
    header.book-header h1 { font-size: 2rem; margin: 0.5rem 0; }
    .author { font-style: italic; opacity: 0.8; margin: 0; }
    .cover { max-width: 280px; width: 100%; height: auto; border-radius: 6px; margin-bottom: 1.25rem; }
    .toc { padding: 1rem 1.5rem; border: 1px solid #e5e2dc; border-radius: 8px; background: #f8f5ef; margin-bottom: 2.5rem; }
    .toc h2 { margin-top: 0; font-size: 1.05rem; font-family: system-ui, sans-serif; }
    .toc ol { margin: 0; padding-left: 1.25rem; }
    .chapter-break { border: 0; border-top: 1px solid #ddd6c9; margin: 2.5rem 0; }
    blockquote { border-left: 3px solid #9c9487; margin: 1.25rem 0; padding: 0.25rem 1rem; font-style: italic; }
    pre { padding: 1rem; border-radius: 6px; background: #f4f1ea; overflow-x: auto; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.9em; }
    img { max-width: 100%; height: auto; }
  </style>
</head>
<body>
  <header class="book-header">
    ${coverDataUrl ? `<img class="cover" src="${coverDataUrl}" alt="${escapeHtml(title)}" />` : ''}
    <h1>${escapeHtml(title)}</h1>
    ${author ? `<p class="author">${escapeHtml(author)}</p>` : ''}
  </header>
  ${tocHtml}
  <main>
    ${bodySections}
  </main>
</body>
</html>`;

  return new TextEncoder().encode(html);
}

/**
 * Generates clean GitHub-flavored Markdown from a normalized `ConvertedDocument`.
 */
export function writeMarkdownDocument(
  doc: ConvertedDocument,
  options?: EbookConversionOptions
): Uint8Array {
  const title = resolveTitle(doc, options);
  const author = resolveAuthor(doc, options);
  const parts: string[] = [`# ${title}`];
  if (author) {
    parts.push(`*${author}*`);
  }

  for (const sec of doc.sections) {
    const content = (sec.markdown?.trim() || htmlToMarkdown(sec.html)).trim();
    if (!content) {
      continue;
    }
    const startsWithHeading = /^#{1,6}\s+/.test(content);
    if (!startsWithHeading && sec.title && sec.title !== title) {
      parts.push(`## ${sec.title}\n\n${content}`);
    } else {
      parts.push(content);
    }
  }

  return new TextEncoder().encode(`${parts.join('\n\n')}\n`);
}

/**
 * Generates clean UTF-8 plain text with readable chapter separators.
 */
export function writePlainTextDocument(
  doc: ConvertedDocument,
  options?: EbookConversionOptions
): Uint8Array {
  const title = resolveTitle(doc, options);
  const author = resolveAuthor(doc, options);
  const headerLines = [title];
  if (author) {
    headerLines.push(author);
  }
  headerLines.push('='.repeat(Math.min(48, Math.max(12, title.length))));

  const parts: string[] = [headerLines.join('\n')];
  for (const sec of doc.sections) {
    const body = (sec.plainText || stripHtmlToPlainText(sec.html)).trim();
    if (!body) {
      continue;
    }
    if (sec.title && sec.title !== title && !body.startsWith(sec.title)) {
      parts.push(
        `${sec.title}\n${'-'.repeat(Math.min(40, Math.max(8, sec.title.length)))}\n\n${body}`
      );
    } else {
      parts.push(body);
    }
  }

  return new TextEncoder().encode(`${parts.join('\n\n\n')}\n`);
}
