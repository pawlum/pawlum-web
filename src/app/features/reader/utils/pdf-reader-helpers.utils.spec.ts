import type { PDFDocumentProxy } from 'pdfjs-dist';
import { describe, expect, it, vi } from 'vitest';
import {
  buildPdfSearchExcerpt,
  clampPdfPage,
  clampPdfZoom,
  classifyPdfLoadError,
  computePdfProgressFraction,
  computePdfScale,
  encodePdfPageCfi,
  flattenPdfOutline,
  isPdfDocument,
  parsePdfPageCfi,
  pdfPageFromFraction,
  resolvePdfThemeFilter,
  searchPdfDocument,
} from './pdf-reader-helpers.utils';

describe('pdf-reader-helpers.utils', () => {
  it('detects PDF documents by format, mime type, or file extension', () => {
    expect(isPdfDocument('novel.bin', null, 'pdf')).toBe(true);
    expect(isPdfDocument('novel.bin', 'application/pdf', null)).toBe(true);
    expect(isPdfDocument('MyBook.PDF', null, null)).toBe(true);
    expect(isPdfDocument('novel.epub', 'application/epub+zip', 'epub')).toBe(false);
  });

  it('encodes, parses, and clamps PDF page CFIs and progress fractions', () => {
    expect(encodePdfPageCfi(3)).toBe('pdf-page:3');
    expect(encodePdfPageCfi(0)).toBe('pdf-page:1');
    expect(parsePdfPageCfi('pdf-page:7')).toBe(7);
    expect(parsePdfPageCfi('12')).toBe(12);
    expect(parsePdfPageCfi(4)).toBe(4);
    expect(parsePdfPageCfi('epubcfi(/6/2)')).toBeNull();
    expect(parsePdfPageCfi('')).toBeNull();

    expect(clampPdfPage(0, 5)).toBe(1);
    expect(clampPdfPage(9, 5)).toBe(5);
    expect(computePdfProgressFraction(1, 1)).toBe(0);
    expect(computePdfProgressFraction(1, 5)).toBe(0);
    expect(computePdfProgressFraction(3, 5)).toBe(0.5);
    expect(computePdfProgressFraction(5, 5)).toBe(1);
    expect(pdfPageFromFraction(0, 5)).toBe(1);
    expect(pdfPageFromFraction(0.5, 5)).toBe(3);
    expect(pdfPageFromFraction(1, 5)).toBe(5);
  });

  it('computes fit-width, fit-page, and custom zoom scales safely', () => {
    expect(clampPdfZoom(0.1)).toBe(0.5);
    expect(clampPdfZoom(4)).toBe(2.5);
    expect(
      computePdfScale({
        mode: 'fit-width',
        customZoom: 1,
        baseWidth: 600,
        baseHeight: 800,
        containerWidth: 924,
        containerHeight: 700,
      })
    ).toBe(1.5);
    expect(
      computePdfScale({
        mode: 'fit-page',
        customZoom: 1,
        baseWidth: 600,
        baseHeight: 800,
        containerWidth: 1000,
        containerHeight: 424,
      })
    ).toBe(0.5);
    expect(
      computePdfScale({
        mode: 'custom',
        customZoom: 1.75,
        baseWidth: 600,
        baseHeight: 800,
        containerWidth: 1000,
        containerHeight: 800,
      })
    ).toBe(1.75);
  });

  it('maps reader themes to expected CSS filters', () => {
    expect(resolvePdfThemeFilter('paper', false)).toBe('none');
    expect(resolvePdfThemeFilter('auto', false)).toBe('none');
    expect(resolvePdfThemeFilter('sepia', false)).toContain('sepia(');
    expect(resolvePdfThemeFilter('night', false)).toContain('invert(');
    expect(resolvePdfThemeFilter('auto', true)).toContain('invert(');
    expect(resolvePdfThemeFilter('midnight', true)).toContain('invert(0.96)');
  });

  it('classifies password errors as DRM_PROTECTED', () => {
    const err = new Error('Password required');
    err.name = 'PasswordException';
    expect(classifyPdfLoadError(err).code).toBe('DRM_PROTECTED');
    expect(classifyPdfLoadError(new Error('Corrupt stream')).code).toBe('RENDER_FAILED');
  });

  it('flattens nested PDF outlines into pdf-page ReaderTocItems', async () => {
    const pdfMock = {
      numPages: 10,
      getOutline: vi.fn().mockResolvedValue([
        {
          title: 'Part I',
          dest: 'named-part-1',
          items: [{ title: 'Chapter 1', dest: [{ num: 4, gen: 0 }] }],
        },
        { title: 'Epilogue', dest: [8] },
      ]),
      getDestination: vi.fn().mockResolvedValue([{ num: 1, gen: 0 }]),
      getPageIndex: vi.fn().mockImplementation(async (ref: { num: number }) => ref.num),
    } as unknown as PDFDocumentProxy;

    const toc = await flattenPdfOutline(pdfMock);
    expect(toc).toEqual([
      {
        label: 'Part I',
        href: 'pdf-page:2',
        subitems: [{ label: 'Chapter 1', href: 'pdf-page:5' }],
      },
      {
        label: 'Epilogue',
        href: 'pdf-page:9',
      },
    ]);
  });

  it('searches PDF pages case-insensitively and honors abort signals', async () => {
    expect(buildPdfSearchExcerpt('Hello brave new world of reading', 6, 5, 5)).toBe(
      '…ello brave new…'
    );

    const pdfMock = {
      numPages: 2,
      getPage: vi.fn().mockImplementation(async (num: number) => ({
        getTextContent: vi.fn().mockResolvedValue({
          items:
            num === 1
              ? [{ str: 'Opening chapter about Pawlum reader.' }]
              : [{ str: 'Second page mentions PAWLUM search and bookmarks.' }],
        }),
      })),
    } as unknown as PDFDocumentProxy;

    const allMatches = [];
    for await (const batch of searchPdfDocument(pdfMock, 'pawlum')) {
      allMatches.push(...batch);
    }
    expect(allMatches).toHaveLength(2);
    expect(allMatches[0].cfi).toBe('pdf-page:1');
    expect(allMatches[1].cfi).toBe('pdf-page:2');

    const controller = new AbortController();
    controller.abort();
    const abortedMatches = [];
    for await (const batch of searchPdfDocument(pdfMock, 'pawlum', controller.signal)) {
      abortedMatches.push(...batch);
    }
    expect(abortedMatches).toHaveLength(0);
  });
});
