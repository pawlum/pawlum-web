import { Injectable, inject } from '@angular/core';
import type {
  FoliateBook,
  FoliateContributor,
  FoliateSeriesEntry,
  FoliateTocItem,
} from 'foliate-js/view.js';
import {
  EbookExtractedMetadata,
  EbookExtractorError,
  EbookFormat,
  EbookTocItem,
} from '@domain/books/models/ebook.model';
import { detectEbookFormat, estimateVirtualPages } from '../utils/ebook-metadata-merge.utils';
import { extractTextDocumentMetadata } from '../utils/ebook-text-document.utils';
import { extractPdfMetadata } from '../utils/pdf-metadata.utils';
import { normalizeIsbn } from '../utils/isbn.utils';
import { normalizeGenreList } from '@domain/books/utils/tag-normalization.utils';
import { isValidPublicationYear } from '../utils/temporal-bounds.utils';
import { ImageOptimizerService } from './image-optimizer.service';

const ALLOWED_FONT_OBFUSCATION_ALGORITHMS = new Set<string>([
  'http://www.idpf.org/2008/embedding',
  'http://ns.adobe.com/pdf/enc#RC',
]);

const MAX_TOC_PREVIEW_ITEMS = 60;
const MAX_DESCRIPTION_LENGTH = 4000;

@Injectable({ providedIn: 'root' })
export class EbookMetadataExtractorService {
  private readonly imageOptimizer = inject(ImageOptimizerService);

  /**
   * Lazily loads `foliate-js` on demand to detect DRM, extract normalized book metadata,
   * optimize the embedded cover image, and estimate virtual page counts 100% locally.
   */
  async extract(file: File): Promise<EbookExtractedMetadata> {
    const format = detectEbookFormat(file);

    if (format === 'pdf') {
      return extractPdfMetadata(file, this.imageOptimizer);
    }

    if (format === 'txt' || format === 'md' || format === 'html') {
      try {
        return await extractTextDocumentMetadata(file, format);
      } catch (error: unknown) {
        if (error instanceof EbookExtractorError) {
          throw error;
        }
        const message =
          error instanceof Error ? error.message : 'Failed to parse text document metadata.';
        throw new EbookExtractorError('EXTRACTION_FAILED', message);
      }
    }

    await this.assertDrmFree(file, format);

    let book: FoliateBook | undefined;
    try {
      const { makeBook } = await import('foliate-js/view.js');
      book = await makeBook(file);

      const meta = book.metadata ?? {};
      const title = this.extractLocalizedText(meta.title);
      const author = this.extractAuthors(meta.author);
      const publisher = this.extractContributorName(meta.publisher);
      const publicationYear = this.extractPublicationYear(meta.published);
      const isbn = this.extractIsbn(meta.identifier, meta.altIdentifier);
      const language = this.extractLanguage(meta.language);
      const description = this.sanitizeDescription(meta.description);
      const genres = this.extractGenres(meta.subject);
      const series = this.extractSeries(meta.belongsTo?.series);
      const coverDataUrl = await this.extractCoverDataUrl(book);
      const estimatedPages = estimateVirtualPages(book, format);
      const toc = this.extractTocPreview(book.toc);
      const totalChapters =
        book.toc?.length ??
        book.sections?.filter((section) => Boolean(section)).length ??
        undefined;

      return {
        format,
        ...(title ? { title } : {}),
        ...(author ? { author } : {}),
        ...(publisher ? { publisher } : {}),
        ...(publicationYear !== undefined ? { publicationYear } : {}),
        ...(isbn ? { isbn } : {}),
        ...(language ? { language } : {}),
        ...(description ? { description } : {}),
        ...(genres.length > 0 ? { genres } : {}),
        ...(series?.name ? { seriesName: series.name } : {}),
        ...(series?.volume !== undefined ? { seriesVolume: series.volume } : {}),
        ...(coverDataUrl ? { coverDataUrl } : {}),
        estimatedPages,
        ...(totalChapters !== undefined ? { totalChapters } : {}),
        ...(toc.length > 0 ? { toc } : {}),
      };
    } catch (error: unknown) {
      if (error instanceof EbookExtractorError) {
        throw error;
      }
      const message = error instanceof Error ? error.message : 'Failed to parse eBook metadata.';
      throw new EbookExtractorError('EXTRACTION_FAILED', message);
    } finally {
      book?.destroy?.();
    }
  }

  private async assertDrmFree(file: File, format: EbookFormat): Promise<void> {
    if (format === 'epub') {
      await this.assertEpubDrmFree(file);
      return;
    }

    if (format === 'mobi' || format === 'azw3' || format === 'kf8' || format === 'azw') {
      await this.assertMobiDrmFree(file);
    }
  }

  private async assertEpubDrmFree(file: File): Promise<void> {
    const { configure, ZipReader, BlobReader, TextWriter } =
      await import('foliate-js/vendor/zip.js');
    configure({ useWebWorkers: false });

    const reader = new ZipReader(new BlobReader(file));
    try {
      const entries = await reader.getEntries();
      const rightsEntry = entries.find(
        (entry) => entry.filename.toLowerCase() === 'meta-inf/rights.xml'
      );
      if (rightsEntry) {
        const rightsXml = await rightsEntry.getData(new TextWriter());
        if (/adept|encryptedkey|license|rights/i.test(rightsXml)) {
          throw new EbookExtractorError(
            'DRM_PROTECTED',
            'This EPUB file is protected by DRM. Only DRM-free eBooks are supported.'
          );
        }
      }

      const encryptionEntry = entries.find(
        (entry) => entry.filename.toLowerCase() === 'meta-inf/encryption.xml'
      );
      if (!encryptionEntry) {
        return;
      }

      const encryptionXml = await encryptionEntry.getData(new TextWriter());
      const doc = new DOMParser().parseFromString(encryptionXml, 'application/xml');
      const encryptedDataNodes = Array.from(doc.getElementsByTagName('*')).filter(
        (el) => el.localName === 'EncryptedData'
      );

      for (const node of encryptedDataNodes) {
        const methodEl = Array.from(node.getElementsByTagName('*')).find(
          (el) => el.localName === 'EncryptionMethod'
        );
        const algorithm = methodEl?.getAttribute('Algorithm')?.trim() ?? '';
        if (!ALLOWED_FONT_OBFUSCATION_ALGORITHMS.has(algorithm)) {
          throw new EbookExtractorError(
            'DRM_PROTECTED',
            'This EPUB file contains encrypted content (DRM). Only DRM-free eBooks are supported.'
          );
        }
      }
    } finally {
      await reader.close?.();
    }
  }

  private async assertMobiDrmFree(file: File): Promise<void> {
    if (file.size < 84) {
      return;
    }

    const headerBuffer = await file.slice(0, Math.min(file.size, 4096)).arrayBuffer();
    const view = new DataView(headerBuffer);
    const numRecords = view.getUint16(76, false);
    if (numRecords < 1 || headerBuffer.byteLength < 82) {
      return;
    }

    const record0Offset = view.getUint32(78, false);
    if (record0Offset + 14 > headerBuffer.byteLength) {
      return;
    }

    // PALMDOC_HEADER.encryption is uint16 BE at offset 12 within record 0
    const encryptionFlag = view.getUint16(record0Offset + 12, false);
    if (encryptionFlag !== 0) {
      throw new EbookExtractorError(
        'DRM_PROTECTED',
        'This MOBI/AZW3 file is protected by DRM. Only DRM-free eBooks are supported.'
      );
    }
  }

  private extractLocalizedText(value?: string | Record<string, string>): string | undefined {
    if (!value) {
      return undefined;
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      return trimmed || undefined;
    }
    const firstNonEmpty = Object.values(value).find(
      (entry) => typeof entry === 'string' && entry.trim().length > 0
    );
    return firstNonEmpty?.trim();
  }

  private extractContributorName(value?: string | FoliateContributor): string | undefined {
    if (!value) {
      return undefined;
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      return trimmed || undefined;
    }
    return this.extractLocalizedText(value.name);
  }

  private extractAuthors(
    author?: string | FoliateContributor | Array<string | FoliateContributor>
  ): string | undefined {
    if (!author) {
      return undefined;
    }
    const list = Array.isArray(author) ? author : [author];
    const names = list
      .map((item) => this.extractContributorName(item))
      .filter((name): name is string => Boolean(name));

    if (names.length === 0) {
      return undefined;
    }
    return Array.from(new Set(names)).join(', ');
  }

  private extractPublicationYear(published?: string): number | undefined {
    if (!published) {
      return undefined;
    }
    const match = published.match(/\b(\d{4})\b/);
    if (!match) {
      return undefined;
    }
    const year = Number.parseInt(match[1], 10);
    return isValidPublicationYear(year) ? year : undefined;
  }

  private extractIsbn(
    identifier?: string,
    altIdentifiers?: Array<string | { value?: string }>
  ): string | undefined {
    const candidates: string[] = [];
    if (identifier) {
      candidates.push(identifier);
    }
    if (Array.isArray(altIdentifiers)) {
      for (const alt of altIdentifiers) {
        if (typeof alt === 'string') {
          candidates.push(alt);
        } else if (alt?.value) {
          candidates.push(alt.value);
        }
      }
    }

    for (const candidate of candidates) {
      const normalized = normalizeIsbn(candidate);
      if (normalized) {
        return normalized;
      }
    }

    return undefined;
  }

  private extractLanguage(language?: string | string[]): string | undefined {
    const raw = Array.isArray(language) ? language[0] : language;
    const trimmed = raw?.trim();
    return trimmed || undefined;
  }

  private sanitizeDescription(raw?: string): string | undefined {
    if (!raw || !raw.trim()) {
      return undefined;
    }
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    const text = (doc.body?.textContent ?? '').replace(/\s+/g, ' ').trim();

    if (!text) {
      return undefined;
    }
    return text.slice(0, MAX_DESCRIPTION_LENGTH);
  }

  private extractGenres(subjects?: Array<string | FoliateContributor>): string[] {
    if (!Array.isArray(subjects) || subjects.length === 0) {
      return [];
    }
    const rawNames = subjects
      .map((subject) => this.extractContributorName(subject))
      .filter((name): name is string => Boolean(name));
    return normalizeGenreList(rawNames);
  }

  private extractSeries(
    seriesInput?: FoliateSeriesEntry | FoliateSeriesEntry[] | null
  ): { name: string; volume?: number } | undefined {
    if (!seriesInput) {
      return undefined;
    }
    const entry = Array.isArray(seriesInput) ? seriesInput[0] : seriesInput;
    if (!entry) {
      return undefined;
    }
    const name = this.extractLocalizedText(entry.name);
    if (!name) {
      return undefined;
    }
    const volume =
      typeof entry.position === 'number' && Number.isFinite(entry.position) && entry.position > 0
        ? entry.position
        : undefined;
    return { name, ...(volume !== undefined ? { volume } : {}) };
  }

  private async extractCoverDataUrl(book: FoliateBook): Promise<string | undefined> {
    if (typeof book.getCover !== 'function') {
      return undefined;
    }
    try {
      const blob = await book.getCover();
      if (!blob || blob.size === 0) {
        return undefined;
      }
      const mimeType = blob.type || 'image/jpeg';
      const coverFile = new File([blob], 'cover.jpg', { type: mimeType });
      const optimized = await this.imageOptimizer.optimize(coverFile);
      return optimized || undefined;
    } catch {
      return undefined;
    }
  }

  private extractTocPreview(toc?: FoliateTocItem[] | null): EbookTocItem[] {
    if (!Array.isArray(toc) || toc.length === 0) {
      return [];
    }
    return toc.slice(0, MAX_TOC_PREVIEW_ITEMS).map((item) => ({
      label: (item.label ?? '').trim() || 'Untitled',
      ...(item.href ? { href: item.href } : {}),
    }));
  }
}
