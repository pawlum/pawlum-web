import {
  ConvertedDocument,
  EbookConversionError,
  EbookConversionOptions,
  PdfFontSize,
  PdfPageSize,
} from '../models/ebook-converter.model';
import {
  encodeWinAnsiStringLiteral,
  estimateTextWidth,
  extractPdfBlocksFromHtml,
  PDF_ASCII_ENCODER,
  PdfBinaryBuilder,
  wrapPdfText,
} from './converter-pdf-core.utils';
import { PdfImageXObject, preparePdfImageXObject } from './converter-pdf-images.utils';

const PAGE_DIMENSIONS: Readonly<Record<PdfPageSize, readonly [number, number]>> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

function finalizePdfFromPages(
  builder: PdfBinaryBuilder,
  pageStreams: string[],
  pageWidth: number,
  pageHeight: number,
  pageImages: Array<PdfImageXObject | null>
): Uint8Array {
  const f1Id = builder.allocateObjectId();
  const f2Id = builder.allocateObjectId();
  const f3Id = builder.allocateObjectId();
  const pagesId = builder.allocateObjectId();
  const catalogId = builder.allocateObjectId();

  builder.writeObject(
    f1Id,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  );
  builder.writeObject(
    f2Id,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  );
  builder.writeObject(
    f3Id,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'
  );

  const writtenImages = new Set<number>();
  for (const img of pageImages) {
    if (!img || writtenImages.has(img.objectId)) {
      continue;
    }
    writtenImages.add(img.objectId);
    const filterPart = img.filter ? `/Filter ${img.filter} ` : '';
    const decodePart = img.decode ? `/Decode ${img.decode} ` : '';
    builder.writeStreamObject(
      img.objectId,
      `/Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace ${img.colorSpace} /BitsPerComponent ${img.bitsPerComponent} ${filterPart}${decodePart}`.trim(),
      img.data
    );
  }

  const pageIds: number[] = [];
  for (let i = 0; i < pageStreams.length; i++) {
    const contentId = builder.allocateObjectId();
    const pageId = builder.allocateObjectId();
    builder.writeStreamObject(contentId, '', PDF_ASCII_ENCODER.encode(pageStreams[i]));
    const img = pageImages[i];
    const xobjPart = img ? ` /XObject << /${img.name} ${img.objectId} 0 R >>` : '';
    builder.writeObject(
      pageId,
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R /F3 ${f3Id} 0 R >>${xobjPart} >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  builder.writeObject(
    pagesId,
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`
  );
  builder.writeObject(catalogId, `<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  return builder.finalize(catalogId);
}

async function writeComicPdf(doc: ConvertedDocument, pageSize: PdfPageSize): Promise<Uint8Array> {
  const pages = doc.comicPages ?? [];
  if (pages.length === 0) {
    throw new EbookConversionError('CONVERSION_FAILED', 'No comic pages available for PDF export.');
  }
  const [pageWidth, pageHeight] = PAGE_DIMENSIONS[pageSize];
  const builder = new PdfBinaryBuilder();
  const pageStreams: string[] = [];
  const pageImages: Array<PdfImageXObject | null> = [];

  for (let i = 0; i < pages.length; i++) {
    const imgObj = await preparePdfImageXObject(pages[i], i + 1, () => builder.allocateObjectId());
    if (!imgObj) {
      continue;
    }
    const scale = Math.min(pageWidth / imgObj.width, pageHeight / imgObj.height);
    const drawW = imgObj.width * scale;
    const drawH = imgObj.height * scale;
    const drawX = (pageWidth - drawW) / 2;
    const drawY = (pageHeight - drawH) / 2;
    pageStreams.push(
      `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/${imgObj.name} Do\nQ\n`
    );
    pageImages.push(imgObj);
  }

  if (pageStreams.length === 0) {
    throw new EbookConversionError(
      'CONVERSION_FAILED',
      'None of the images in this CBZ archive could be embedded into PDF (JPEG/PNG supported).'
    );
  }
  return finalizePdfFromPages(builder, pageStreams, pageWidth, pageHeight, pageImages);
}

/**
 * Generates a pure-TypeScript, CSP-safe PDF 1.4 document for either reflowable books
 * (A4/Letter paginated typography with page numbers) or comic `.CBZ` archives (image-per-page).
 */
export async function writePdfDocument(
  doc: ConvertedDocument,
  options?: EbookConversionOptions
): Promise<Uint8Array> {
  const pageSize: PdfPageSize = options?.pdfPageSize ?? 'a4';
  if (doc.sourceFormat === 'cbz' || (doc.comicPages && doc.comicPages.length > 0)) {
    return writeComicPdf(doc, pageSize);
  }

  const baseFont: PdfFontSize = options?.pdfFontSize ?? 11;
  const [pageWidth, pageHeight] = PAGE_DIMENSIONS[pageSize];
  const margin = 56;
  const contentWidth = pageWidth - margin * 2;
  const minY = margin + 18;
  const topY = pageHeight - margin;
  const builder = new PdfBinaryBuilder();
  const title = options?.title?.trim() || doc.title.trim() || 'Untitled Book';
  const author = options?.author?.trim() || doc.author?.trim();
  const coverObj =
    doc.cover && doc.cover.bytes.byteLength > 0
      ? await preparePdfImageXObject(doc.cover, 1, () => builder.allocateObjectId())
      : null;

  const pageStreams: string[] = [];
  const pageImages: Array<PdfImageXObject | null> = [];

  const titleCmds: string[] = [];
  let titleY = pageHeight * 0.68;
  if (coverObj) {
    const scale = Math.min(
      (contentWidth * 0.55) / coverObj.width,
      (pageHeight * 0.42) / coverObj.height
    );
    const drawW = coverObj.width * scale;
    const drawH = coverObj.height * scale;
    const drawX = (pageWidth - drawW) / 2;
    const drawY = pageHeight * 0.44;
    titleCmds.push(
      `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/${coverObj.name} Do\nQ`
    );
    titleY = drawY - 38;
  }
  const titleSize = Math.min(28, Math.max(18, baseFont + 12));
  for (const line of wrapPdfText(title, contentWidth, titleSize, 'F2')) {
    const x = Math.max(margin, (pageWidth - estimateTextWidth(line, titleSize, 'F2')) / 2);
    titleCmds.push(
      `BT /F2 ${titleSize} Tf ${x.toFixed(2)} ${titleY.toFixed(2)} Td ${encodeWinAnsiStringLiteral(line)} Tj ET`
    );
    titleY -= titleSize * 1.35;
  }
  if (author) {
    titleY -= 12;
    const authorSize = baseFont + 2;
    for (const line of wrapPdfText(author, contentWidth, authorSize, 'F1')) {
      const x = Math.max(margin, (pageWidth - estimateTextWidth(line, authorSize, 'F1')) / 2);
      titleCmds.push(
        `BT /F1 ${authorSize} Tf ${x.toFixed(2)} ${titleY.toFixed(2)} Td ${encodeWinAnsiStringLiteral(line)} Tj ET`
      );
      titleY -= authorSize * 1.4;
    }
  }
  pageStreams.push(titleCmds.join('\n'));
  pageImages.push(coverObj);

  let cmds: string[] = [];
  let cursorY = topY;
  const flushPage = (): void => {
    if (cmds.length > 0) {
      pageStreams.push(cmds.join('\n'));
      pageImages.push(null);
      cmds = [];
    }
    cursorY = topY;
  };
  const ensureSpace = (needed: number): void => {
    if (cursorY - needed < minY) {
      flushPage();
    }
  };

  for (let sIdx = 0; sIdx < doc.sections.length; sIdx++) {
    const sec = doc.sections[sIdx];
    if (sIdx > 0 && cmds.length > 0) {
      flushPage();
    }
    for (const block of extractPdfBlocksFromHtml(sec.html || `<p>${sec.plainText}</p>`)) {
      if (block.kind === 'hr') {
        ensureSpace(20);
        cursorY -= 8;
        cmds.push(
          `0.75 G 0.5 w ${margin.toFixed(2)} ${cursorY.toFixed(2)} m ${(pageWidth - margin).toFixed(2)} ${cursorY.toFixed(2)} l S 0 G`
        );
        cursorY -= 12;
        continue;
      }
      const fontKey: 'F1' | 'F2' | 'F3' =
        block.kind === 'h1' || block.kind === 'h2' || block.kind === 'h3'
          ? 'F2'
          : block.kind === 'code'
            ? 'F3'
            : 'F1';
      const fontSize =
        block.kind === 'h1'
          ? baseFont + 8
          : block.kind === 'h2'
            ? baseFont + 5
            : block.kind === 'h3'
              ? baseFont + 2
              : block.kind === 'code'
                ? Math.max(8, baseFont - 1.5)
                : baseFont;
      const lineHeight = fontSize * (block.kind === 'code' ? 1.3 : 1.48);
      const indent =
        block.kind === 'quote' || block.kind === 'li' ? 18 : block.kind === 'code' ? 10 : 0;
      const spaceBefore = block.kind === 'h1' ? 10 : block.kind === 'h2' ? 8 : 0;
      const spaceAfter =
        block.kind === 'h1' ? 10 : block.kind === 'h2' || block.kind === 'h3' ? 6 : 7;
      if (spaceBefore > 0) {
        ensureSpace(spaceBefore + lineHeight);
        cursorY -= spaceBefore;
      }
      for (const line of wrapPdfText(block.text, contentWidth - indent, fontSize, fontKey)) {
        ensureSpace(lineHeight);
        if (line.length > 0) {
          if (block.kind === 'quote') {
            cmds.push(
              `0.65 G 1.5 w ${(margin + 6).toFixed(2)} ${(cursorY - 2).toFixed(2)} m ${(margin + 6).toFixed(2)} ${(cursorY + fontSize).toFixed(2)} l S 0 G`
            );
          }
          cmds.push(
            `BT /${fontKey} ${fontSize.toFixed(1)} Tf ${(margin + indent).toFixed(2)} ${cursorY.toFixed(2)} Td ${encodeWinAnsiStringLiteral(line)} Tj ET`
          );
        }
        cursorY -= lineHeight;
      }
      cursorY -= spaceAfter;
    }
  }
  flushPage();

  const totalPages = pageStreams.length;
  for (let i = 1; i < totalPages; i++) {
    const label = `${i} / ${totalPages - 1}`;
    const x = (pageWidth - estimateTextWidth(label, 9, 'F1')) / 2;
    pageStreams[i] +=
      `\nBT /F1 9 Tf ${x.toFixed(2)} ${(margin - 26).toFixed(2)} Td ${encodeWinAnsiStringLiteral(label)} Tj ET`;
  }

  return finalizePdfFromPages(builder, pageStreams, pageWidth, pageHeight, pageImages);
}
