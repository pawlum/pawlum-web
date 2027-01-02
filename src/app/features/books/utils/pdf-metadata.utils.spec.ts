import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EbookExtractorError } from '@domain/books/models/ebook.model';
import { ImageOptimizerService } from '../services/image-optimizer.service';
import { PDF_WORKER_SRC, extractPdfMetadata, parsePdfDateYear } from './pdf-metadata.utils';

const mockGlobalWorkerOptions: { workerSrc: string } = { workerSrc: '' };
const getDocumentMock = vi.fn();

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: mockGlobalWorkerOptions,
  getDocument: (...args: unknown[]) => getDocumentMock(...args),
}));

describe('pdf-metadata.utils', () => {
  const mockImageOptimizer = {
    optimize: vi.fn().mockResolvedValue('data:image/webp;base64,pdfcover'),
  } as unknown as ImageOptimizerService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGlobalWorkerOptions.workerSrc = '';
  });

  it('parses PDF creation dates accurately', () => {
    expect(parsePdfDateYear("D:20240512123000+02'00'")).toBe(2024);
    expect(parsePdfDateYear('1999-03-01T00:00:00Z')).toBe(1999);
    expect(parsePdfDateYear('invalid')).toBeUndefined();
    expect(parsePdfDateYear(undefined)).toBeUndefined();
  });

  it('configures same-origin worker and extracts metadata + outline from a DRM-free PDF', async () => {
    const destroyTask = vi.fn().mockResolvedValue(undefined);

    getDocumentMock.mockReturnValue({
      promise: Promise.resolve({
        numPages: 42,
        getMetadata: vi.fn().mockResolvedValue({
          info: {
            Title: 'Local-First Architecture',
            Author: 'Ada Lovelace',
            Producer: 'Pawlum Press',
            CreationDate: 'D:20250115090000Z',
            Subject: 'A concise handbook.',
          },
        }),
        getOutline: vi
          .fn()
          .mockResolvedValue([
            { title: 'Introduction', items: [{ title: 'Motivation' }] },
            { title: 'Conclusion' },
          ]),
      }),
      destroy: destroyTask,
    });

    const pdfFile = new File(['%PDF-1.7'], 'arch.pdf', { type: 'application/pdf' });
    const result = await extractPdfMetadata(pdfFile, mockImageOptimizer);

    expect(mockGlobalWorkerOptions.workerSrc).toBe(PDF_WORKER_SRC);
    expect(getDocumentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        useSystemFonts: false,
        standardFontDataUrl: './assets/pdfjs/standard_fonts/',
      })
    );
    expect(result).toEqual({
      format: 'pdf',
      title: 'Local-First Architecture',
      author: 'Ada Lovelace',
      publisher: 'Pawlum Press',
      publicationYear: 2025,
      description: 'A concise handbook.',
      estimatedPages: 42,
      totalChapters: 3,
      toc: [{ label: 'Introduction' }, { label: 'Motivation' }, { label: 'Conclusion' }],
    });
    expect(destroyTask).toHaveBeenCalledTimes(1);
  });

  it('rejects password-protected PDFs with DRM_PROTECTED', async () => {
    const passwordErr = new Error('No password given');
    passwordErr.name = 'PasswordException';

    getDocumentMock.mockReturnValue({
      promise: Promise.reject(passwordErr),
      destroy: vi.fn().mockResolvedValue(undefined),
    });

    const pdfFile = new File(['%PDF-1.7'], 'locked.pdf', { type: 'application/pdf' });

    await expect(extractPdfMetadata(pdfFile, mockImageOptimizer)).rejects.toThrowError(
      EbookExtractorError
    );
    await expect(extractPdfMetadata(pdfFile, mockImageOptimizer)).rejects.toMatchObject({
      code: 'DRM_PROTECTED',
    });
  });

  it('maps generic parser errors to EXTRACTION_FAILED', async () => {
    getDocumentMock.mockReturnValue({
      promise: Promise.reject(new Error('Invalid PDF structure')),
      destroy: vi.fn().mockResolvedValue(undefined),
    });

    const pdfFile = new File(['bad'], 'corrupt.pdf', { type: 'application/pdf' });

    await expect(extractPdfMetadata(pdfFile, mockImageOptimizer)).rejects.toMatchObject({
      code: 'EXTRACTION_FAILED',
      message: 'Invalid PDF structure',
    });
  });
});
