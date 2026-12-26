import { describe, expect, it } from 'vitest';
import {
  TEXT_VIRTUAL_PAGE_CHARS,
  escapeHtml,
  estimateTextVirtualPages,
  extractTextDocumentMetadata,
  markdownToSafeHtml,
  plainTextToSafeHtml,
  sanitizeHtmlDocumentContent,
  stripFileExtension,
} from './ebook-text-document.utils';

describe('ebook-text-document.utils', () => {
  it('estimates virtual pages at ~1,800 chars/page with a floor of 1', () => {
    expect(estimateTextVirtualPages('')).toBe(1);
    expect(estimateTextVirtualPages('Short note')).toBe(1);
    expect(estimateTextVirtualPages('a'.repeat(TEXT_VIRTUAL_PAGE_CHARS * 3))).toBe(3);
  });

  it('escapes HTML entities and strips known extensions from filenames', () => {
    expect(escapeHtml('<script>"test" & \'x\'</script>')).toBe(
      '&lt;script&gt;&quot;test&quot; &amp; &#39;x&#39;&lt;/script&gt;'
    );
    expect(stripFileExtension('My_Book_Draft.markdown')).toBe('My Book Draft');
    expect(stripFileExtension('essay.htm')).toBe('essay');
  });

  it('converts Markdown to safe HTML with headings, lists, quotes, code blocks, and TOC', () => {
    const md = [
      '# The Great Essay',
      '',
      'Intro with **bold**, *italic*, `code`, and [link](https://example.com).',
      'And a [bad](javascript:alert(1)) link and <script>alert(2)</script>.',
      '',
      '## Chapter One',
      '- First item',
      '- Second item',
      '',
      '> A quote line',
      '',
      '```ts',
      'const x = 1 < 2;',
      '```',
      '',
      '### Section 1.1',
      '1. One',
      '2. Two',
    ].join('\n');

    const result = markdownToSafeHtml(md);

    expect(result.title).toBe('The Great Essay');
    expect(result.toc).toHaveLength(3);
    expect(result.toc.map((item) => item.label)).toEqual([
      'The Great Essay',
      'Chapter One',
      'Section 1.1',
    ]);
    expect(result.html).toContain('<strong>bold</strong>');
    expect(result.html).toContain('<em>italic</em>');
    expect(result.html).toContain('<code>code</code>');
    expect(result.html).toContain(
      '<a href="https://example.com" rel="noopener noreferrer">link</a>'
    );
    expect(result.html).not.toContain('javascript:alert');
    expect(result.html).not.toContain('<script>');
    expect(result.html).toContain('<ul>');
    expect(result.html).toContain('<ol>');
    expect(result.html).toContain('<blockquote>');
    expect(result.html).toContain('<pre><code>const x = 1 &lt; 2;</code></pre>');
  });

  it('converts plain text into escaped paragraph HTML', () => {
    const result = plainTextToSafeHtml('First paragraph\nline 2\n\n<img src=x onerror=alert(1)>');
    expect(result.toc).toEqual([]);
    expect(result.html).toContain('<p>First paragraph<br />line 2</p>');
    expect(result.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('sanitizes HTML documents and extracts metadata and heading TOC', () => {
    const rawHtml = `<!doctype html>
      <html lang="es">
        <head>
          <title>Cuento de Invierno</title>
          <meta name="author" content="Ana Pérez">
          <meta name="description" content="Una historia breve.">
        </head>
        <body>
          <script>window.evil = true;</script>
          <style>body { color: red; }</style>
          <iframe src="https://evil.example"></iframe>
          <h1 onclick="alert(1)">Inicio</h1>
          <p><a href="javascript:alert(2)">Peligro</a> Texto seguro.</p>
          <h2>Desenlace</h2>
        </body>
      </html>`;

    const parsed = sanitizeHtmlDocumentContent(rawHtml);

    expect(parsed.title).toBe('Cuento de Invierno');
    expect(parsed.author).toBe('Ana Pérez');
    expect(parsed.description).toBe('Una historia breve.');
    expect(parsed.language).toBe('es');
    expect(parsed.toc.map((t) => t.label)).toEqual(['Inicio', 'Desenlace']);
    expect(parsed.html).not.toContain('<script');
    expect(parsed.html).not.toContain('<style');
    expect(parsed.html).not.toContain('<iframe');
    expect(parsed.html).not.toContain('onclick=');
    expect(parsed.html).not.toContain('javascript:');
    expect(parsed.html).toContain('Texto seguro.');
  });

  it('extracts metadata from .txt, .md, and .html File objects', async () => {
    const txtFile = new File(['Hello world. '.repeat(200)], 'My_Notes.txt', { type: 'text/plain' });
    const txtMeta = await extractTextDocumentMetadata(txtFile, 'txt');
    expect(txtMeta.format).toBe('txt');
    expect(txtMeta.title).toBe('My Notes');
    expect(txtMeta.estimatedPages).toBeGreaterThanOrEqual(1);

    const mdFile = new File(['# Guide\n\n## Part A\nBody'], 'guide.md', { type: 'text/markdown' });
    const mdMeta = await extractTextDocumentMetadata(mdFile, 'md');
    expect(mdMeta.format).toBe('md');
    expect(mdMeta.title).toBe('Guide');
    expect(mdMeta.totalChapters).toBe(2);

    const htmlFile = new File(
      [
        '<html><head><title>Web Book</title><meta name="author" content="J. Doe"></head><body><h1>Ch 1</h1><p>Text</p></body></html>',
      ],
      'web.html',
      { type: 'text/html' }
    );
    const htmlMeta = await extractTextDocumentMetadata(htmlFile, 'html');
    expect(htmlMeta.format).toBe('html');
    expect(htmlMeta.title).toBe('Web Book');
    expect(htmlMeta.author).toBe('J. Doe');
    expect(htmlMeta.totalChapters).toBe(1);
  });
});
