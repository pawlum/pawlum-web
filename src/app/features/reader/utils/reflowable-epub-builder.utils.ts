import { escapeHtml } from '@features/books/utils/ebook-text-document.utils';
import { createZipArchive, type ZipEntryInput } from '@features/settings/utils/zip-archive.utils';
import { EBOOK_IFRAME_CSP } from './foliate-sanitizer.utils';
import type { AdaptedEpubSection, AdaptedTocNode } from './reflowable-document-adapter.utils';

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

export function buildReflowableEpub(
  baseTitle: string,
  rawText: string,
  title: string,
  author: string | undefined,
  language: string,
  sections: AdaptedEpubSection[],
  toc: AdaptedTocNode[]
): File {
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
