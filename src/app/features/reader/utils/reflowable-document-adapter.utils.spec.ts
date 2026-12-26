import { describe, expect, it } from 'vitest';
import { readZipArchive } from '@features/settings/utils/zip-archive.utils';
import {
  adaptReflowableDocumentToEpubFile,
  buildHtmlDocumentSections,
  MAX_TXT_CHUNK_BYTES,
  splitMarkdownIntoSections,
  splitPlainTextIntoSections,
} from './reflowable-document-adapter.utils';

const DECODER = new TextDecoder('utf-8');

describe('reflowable-document-adapter.utils', () => {
  it('splits plain text by chapter headings and preserves paragraphs', () => {
    const sample = [
      'Chapter 1: The Beginning',
      '',
      'First paragraph line one.\nLine two.',
      '',
      'Second paragraph.',
      '',
      'Capítulo 2: El Viaje',
      '',
      'Contenido del segundo capítulo.',
    ].join('\n');

    const result = splitPlainTextIntoSections(sample, 'My Novel');
    expect(result.sections).toHaveLength(2);
    expect(result.sections[0].title).toBe('Chapter 1: The Beginning');
    expect(result.sections[0].bodyXhtml).toContain('<h1>Chapter 1: The Beginning</h1>');
    expect(result.sections[0].bodyXhtml).toContain('Line two.');
    expect(result.sections[0].bodyXhtml).toContain('<br />');
    expect(result.sections[1].title).toBe('Capítulo 2: El Viaje');
    expect(result.toc.map((t) => t.label)).toEqual([
      'Chapter 1: The Beginning',
      'Capítulo 2: El Viaje',
    ]);
  });

  it('chunks large plain-text documents without chapter headings into bounded sections', () => {
    const paragraph = 'A'.repeat(2000);
    const largeText = Array.from({ length: 40 }, () => paragraph).join('\n\n'); // ~80 KB

    const result = splitPlainTextIntoSections(largeText, 'Big Text');
    expect(result.sections.length).toBeGreaterThanOrEqual(3);
    for (const sec of result.sections) {
      expect(sec.bodyXhtml.length).toBeLessThanOrEqual(MAX_TXT_CHUNK_BYTES + 2000);
    }
    expect(result.toc.length).toBe(result.sections.length);
  });

  it('converts Markdown into sections with hierarchical TOC and ignores fenced code headings', () => {
    const md = [
      '# Main Book',
      '',
      'Intro text with **bold** and `code` and <script>alert(1)</script>.',
      '',
      '```bash',
      '# Not a heading',
      'echo hi',
      '```',
      '',
      '## First Subchapter',
      '',
      'Paragraph inside subchapter.',
      '',
      '### Detail Section',
      '',
      'More details.',
    ].join('\n');

    const result = splitMarkdownIntoSections(md, 'Fallback');
    expect(result.title).toBe('Main Book');
    expect(result.sections).toHaveLength(2);
    expect(result.sections[0].bodyXhtml).toContain('<strong>bold</strong>');
    expect(result.sections[0].bodyXhtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(result.sections[0].bodyXhtml).not.toContain('<script>');
    expect(result.toc).toHaveLength(1);
    expect(result.toc[0].label).toBe('Main Book');
    expect(result.toc[0].subitems).toHaveLength(1);
    expect(result.toc[0].subitems[0].label).toBe('First Subchapter');
    expect(result.toc[0].subitems[0].subitems).toHaveLength(1);
    expect(result.toc[0].subitems[0].subitems[0].label).toBe('Detail Section');
  });

  it('sanitizes malicious HTML, extracts hierarchical TOC, and produces valid XHTML', () => {
    const dirtyHtml = `<!DOCTYPE html>
<html lang="en">
<head><title>Safe Doc</title><meta name="author" content="Ada" /></head>
<body>
  <h1>Heading One</h1>
  <script>alert('xss')</script>
  <iframe src="https://evil.example"></iframe>
  <applet code="Evil.class"></applet>
  <form action="javascript:alert(1)"><input name="x" /></form>
  <p onclick="alert(2)">Hello<br>World</p>
  <img src="cover.jpg" onerror="alert(3)" />
  <a href="java\tscript:alert(4)">Bad link</a>
  <a href="https://example.com">Good link</a>
  <h2>Subheading Two</h2>
  <hr>
  <h3>Deep Heading</h3>
</body>
</html>`;

    const result = buildHtmlDocumentSections(dirtyHtml, 'Fallback');
    expect(result.title).toBe('Safe Doc');
    expect(result.author).toBe('Ada');
    expect(result.language).toBe('en');

    const xhtml = result.sections[0].bodyXhtml;
    expect(xhtml).not.toContain('<script');
    expect(xhtml).not.toContain('<iframe');
    expect(xhtml).not.toContain('<applet');
    expect(xhtml).not.toContain('<form');
    expect(xhtml).not.toContain('onclick');
    expect(xhtml).not.toContain('onerror');
    expect(xhtml).not.toContain('javascript:');
    expect(xhtml).toContain('https://example.com');

    // Verify well-formed XML when wrapped as XHTML
    const xmlDoc = new DOMParser().parseFromString(
      `<div xmlns="http://www.w3.org/1999/xhtml">${xhtml}</div>`,
      'application/xhtml+xml'
    );
    expect(xmlDoc.querySelector('parsererror')).toBeNull();

    // Verify hierarchical TOC
    expect(result.toc).toHaveLength(1);
    expect(result.toc[0].label).toBe('Heading One');
    expect(result.toc[0].subitems[0].label).toBe('Subheading Two');
    expect(result.toc[0].subitems[0].subitems[0].label).toBe('Deep Heading');
  });

  it('builds a valid minimal EPUB 3 File with CSP meta tags in every section', async () => {
    const mdFile = new File(['# Chapter One\n\nHello **Pawlum**.'], 'sample.md', {
      type: 'text/markdown',
    });

    const epubFile = await adaptReflowableDocumentToEpubFile(mdFile, mdFile.name, 'md');
    expect(epubFile.name).toBe('sample.epub');
    expect(epubFile.type).toBe('application/epub+zip');

    const bytes = new Uint8Array(await epubFile.arrayBuffer());
    const entries = await readZipArchive(bytes);

    expect(DECODER.decode(entries.get('mimetype')!)).toBe('application/epub+zip');
    expect(entries.has('META-INF/container.xml')).toBe(true);
    expect(entries.has('OEBPS/content.opf')).toBe(true);
    expect(entries.has('OEBPS/nav.xhtml')).toBe(true);
    expect(entries.has('OEBPS/section-1.xhtml')).toBe(true);

    const sectionXml = DECODER.decode(entries.get('OEBPS/section-1.xhtml')!);
    expect(sectionXml).toContain('http-equiv="Content-Security-Policy"');
    expect(sectionXml).toContain('script-src &#39;none&#39;');
    expect(sectionXml).toContain('<strong>Pawlum</strong>');
  });
});
