import {
  MAX_ZIP_ENTRIES,
  MAX_ZIP_ENTRY_BYTES,
  MAX_ZIP_TOTAL_UNCOMPRESSED_BYTES,
  normalizeZipPath,
  ZipArchiveError,
  type ReadZipOptions,
} from './zip-archive-shared.utils';
import { computeCrc32 } from './zip-archive-writer.utils';

const LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50;
const CENTRAL_DIR_HEADER_SIGNATURE = 0x02014b50;
const EOCD_SIGNATURE = 0x06054b50;
const STORE_METHOD = 0;
const DEFLATE_METHOD = 8;

const UTF8_DECODER = new TextDecoder('utf-8');

/**
 * Unpacks a PKZIP archive into a map of normalized entry paths to raw bytes.
 * Supports Store (0) and Deflate (8, via native `DecompressionStream`) entries.
 */
export async function readZipArchive(
  zipBytes: Uint8Array,
  options: ReadZipOptions = {}
): Promise<Map<string, Uint8Array>> {
  const maxEntries = options.maxEntries ?? MAX_ZIP_ENTRIES;
  const maxEntryBytes = options.maxEntryBytes ?? MAX_ZIP_ENTRY_BYTES;
  const maxTotalUncompressedBytes =
    options.maxTotalUncompressedBytes ?? MAX_ZIP_TOTAL_UNCOMPRESSED_BYTES;

  if (zipBytes.length < 22) {
    throw new ZipArchiveError('INVALID_ZIP', 'Invalid ZIP archive: file is too small.');
  }

  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const eocdOffset = findEocdOffset(view, zipBytes.length);
  if (eocdOffset < 0) {
    throw new ZipArchiveError(
      'INVALID_ZIP',
      'Invalid ZIP archive: End of Central Directory not found.'
    );
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  if (totalEntries > maxEntries) {
    throw new ZipArchiveError(
      'ENTRY_LIMIT_EXCEEDED',
      `ZIP archive exceeds maximum entry limit (${totalEntries} > ${maxEntries}).`
    );
  }

  const centralDirOffset = view.getUint32(eocdOffset + 16, true);
  const entries = new Map<string, Uint8Array>();

  let cursor = centralDirOffset;
  let cumulativeUncompressedBytes = 0;

  for (let i = 0; i < totalEntries; i++) {
    if (
      cursor + 46 > zipBytes.length ||
      view.getUint32(cursor, true) !== CENTRAL_DIR_HEADER_SIGNATURE
    ) {
      throw new ZipArchiveError(
        'INVALID_ZIP',
        'Invalid ZIP archive: corrupted central directory header.'
      );
    }

    const compressionMethod = view.getUint16(cursor + 10, true);
    const expectedCrc = view.getUint32(cursor + 16, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    const nameBytes = zipBytes.subarray(cursor + 46, cursor + 46 + nameLen);
    const entryName = normalizeZipPath(UTF8_DECODER.decode(nameBytes));
    cursor += 46 + nameLen + extraLen + commentLen;

    if (entryName.endsWith('/') || entryName.length === 0) {
      continue;
    }

    if (
      localHeaderOffset + 30 > zipBytes.length ||
      view.getUint32(localHeaderOffset, true) !== LOCAL_FILE_HEADER_SIGNATURE
    ) {
      throw new ZipArchiveError(
        'INVALID_ZIP',
        `Invalid ZIP archive: corrupted local header for "${entryName}".`
      );
    }

    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > zipBytes.length) {
      throw new ZipArchiveError(
        'INVALID_ZIP',
        `Invalid ZIP archive: truncated data for "${entryName}".`
      );
    }

    const compressedSlice = zipBytes.subarray(dataStart, dataEnd);
    let entryBytes: Uint8Array;

    if (compressionMethod === STORE_METHOD) {
      if (compressedSize > maxEntryBytes) {
        throw new ZipArchiveError(
          'ENTRY_SIZE_EXCEEDED',
          `ZIP entry "${entryName}" exceeds max entry size (${compressedSize} > ${maxEntryBytes}).`
        );
      }
      if (cumulativeUncompressedBytes + compressedSize > maxTotalUncompressedBytes) {
        throw new ZipArchiveError(
          'TOTAL_SIZE_EXCEEDED',
          `ZIP archive exceeds max total uncompressed size (${maxTotalUncompressedBytes} bytes).`
        );
      }
      entryBytes = zipBytes.slice(dataStart, dataEnd);
    } else if (compressionMethod === DEFLATE_METHOD) {
      const remainingTotalBytes = maxTotalUncompressedBytes - cumulativeUncompressedBytes;
      if (remainingTotalBytes <= 0) {
        throw new ZipArchiveError(
          'TOTAL_SIZE_EXCEEDED',
          `ZIP archive exceeds max total uncompressed size (${maxTotalUncompressedBytes} bytes).`
        );
      }
      entryBytes = await inflateRawBytes(
        compressedSlice,
        maxEntryBytes,
        remainingTotalBytes,
        entryName
      );
    } else {
      throw new ZipArchiveError(
        'UNSUPPORTED_COMPRESSION',
        `Unsupported ZIP compression method (${compressionMethod}) for "${entryName}".`
      );
    }

    cumulativeUncompressedBytes += entryBytes.byteLength;

    if (computeCrc32(entryBytes) !== expectedCrc) {
      throw new ZipArchiveError(
        'CRC_MISMATCH',
        `Corrupted ZIP entry "${entryName}": CRC-32 checksum mismatch.`
      );
    }

    entries.set(entryName, entryBytes);
  }

  return entries;
}

function findEocdOffset(view: DataView, byteLength: number): number {
  const minOffset = Math.max(0, byteLength - 65_557);
  for (let offset = byteLength - 22; offset >= minOffset; offset--) {
    if (view.getUint32(offset, true) === EOCD_SIGNATURE) {
      return offset;
    }
  }
  return -1;
}

async function inflateRawBytes(
  compressed: Uint8Array,
  maxEntryBytes: number,
  maxTotalRemainingBytes: number,
  entryName: string
): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined' || typeof ReadableStream === 'undefined') {
    throw new ZipArchiveError(
      'UNSUPPORTED_COMPRESSION',
      'Deflate-compressed ZIP archives require browser DecompressionStream support.'
    );
  }

  const sourceStream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(compressed));
      controller.close();
    },
  });
  const stream = sourceStream.pipeThrough(
    new DecompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>
  );
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let totalLength = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    if (value) {
      totalLength += value.byteLength;
      if (totalLength > maxEntryBytes) {
        await reader.cancel();
        throw new ZipArchiveError(
          'ENTRY_SIZE_EXCEEDED',
          `ZIP entry "${entryName}" exceeds max uncompressed entry size (${maxEntryBytes} bytes).`
        );
      }
      if (totalLength > maxTotalRemainingBytes) {
        await reader.cancel();
        throw new ZipArchiveError(
          'TOTAL_SIZE_EXCEEDED',
          `ZIP archive exceeds max total uncompressed size while inflating "${entryName}".`
        );
      }
      chunks.push(value);
    }
  }

  const output = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}
