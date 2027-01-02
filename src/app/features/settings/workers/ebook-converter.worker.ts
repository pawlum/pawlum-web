/// <reference lib="webworker" />

import {
  collectConverterTransferables,
  ConvertedDocument,
  ConverterWorkerRequest,
  ConverterWorkerResponse,
  ConvertibleTargetFormat,
  EbookConversionError,
  EbookConversionOptions,
  TARGET_FORMAT_MIME_TYPES,
} from '../models/ebook-converter.model';
import { parseWorkerSafeSource } from '../utils/converter-parsers.utils';
import { writeFb2Document, writeRtfDocument } from '../utils/converter-fb2-rtf-writers.utils';
import { writeMobiDocument } from '../utils/converter-mobi-writer.utils';
import { writePdfDocument } from '../utils/converter-pdf-writer.utils';
import {
  writeEpub3,
  writeHtmlDocument,
  writeMarkdownDocument,
  writePlainTextDocument,
} from '../utils/converter-writers.utils';

const cancelledIds = new Set<number>();

function assertNotCancelled(id: number): void {
  if (cancelledIds.has(id)) {
    throw new EbookConversionError('CANCELLED', 'Conversion was cancelled.');
  }
}

function postProgress(
  id: number,
  stage: 'reading' | 'parsing' | 'generating' | 'finalizing',
  percent: number
): void {
  const message: ConverterWorkerResponse = {
    id,
    type: 'progress',
    progress: { stage, percent },
  };
  postMessage(message);
}

function postError(id: number, err: unknown): void {
  const message: ConverterWorkerResponse =
    err instanceof EbookConversionError
      ? {
          id,
          type: 'error',
          error: { name: err.name, message: err.message, code: err.code },
        }
      : {
          id,
          type: 'error',
          error: {
            name: err instanceof Error ? err.name : 'Error',
            message: err instanceof Error ? err.message : String(err),
            code: 'CONVERSION_FAILED',
          },
        };
  postMessage(message);
}

async function generateTargetBytes(
  doc: ConvertedDocument,
  options: EbookConversionOptions
): Promise<{ bytes: Uint8Array; mimeType: string; targetFormat: ConvertibleTargetFormat }> {
  const target = options.targetFormat;
  let bytes: Uint8Array;
  switch (target) {
    case 'epub':
      bytes = writeEpub3(doc, options);
      break;
    case 'fb2':
      bytes = writeFb2Document(doc, options);
      break;
    case 'mobi':
      bytes = writeMobiDocument(doc, options);
      break;
    case 'html':
      bytes = writeHtmlDocument(doc, options);
      break;
    case 'md':
      bytes = writeMarkdownDocument(doc, options);
      break;
    case 'txt':
      bytes = writePlainTextDocument(doc, options);
      break;
    case 'rtf':
      bytes = writeRtfDocument(doc, options);
      break;
    case 'pdf':
      bytes = await writePdfDocument(doc, options);
      break;
  }
  return {
    bytes,
    mimeType: TARGET_FORMAT_MIME_TYPES[target],
    targetFormat: target,
  };
}

addEventListener('message', async ({ data }: MessageEvent<ConverterWorkerRequest>) => {
  if (data.action === 'cancel') {
    cancelledIds.add(data.targetId);
    return;
  }

  const requestId = data.id;
  try {
    assertNotCancelled(requestId);
    let doc: ConvertedDocument;

    if (data.action === 'convert') {
      doc = await parseWorkerSafeSource(data.sourceFormat, data.bytes, data.fileName, (p) =>
        postProgress(requestId, p.stage, p.percent)
      );
    } else {
      postProgress(requestId, 'parsing', 45);
      doc = data.doc;
    }

    assertNotCancelled(requestId);
    postProgress(requestId, 'generating', 65);

    const output = await generateTargetBytes(doc, data.options);

    assertNotCancelled(requestId);
    postProgress(requestId, 'finalizing', 95);

    const response: ConverterWorkerResponse = {
      id: requestId,
      type: 'success',
      bytes: output.bytes,
      mimeType: output.mimeType,
      targetFormat: output.targetFormat,
    };
    postMessage(response, collectConverterTransferables([output.bytes]));
  } catch (err: unknown) {
    postError(requestId, err);
  } finally {
    cancelledIds.delete(requestId);
  }
});
