import type { ConvertedImage } from '../models/ebook-converter.model';
import { parseImageDimensions } from './converter-parsers.utils';

export interface PdfImageXObject {
  name: string;
  objectId: number;
  width: number;
  height: number;
  colorSpace: '/DeviceRGB' | '/DeviceGray' | '/DeviceCMYK';
  bitsPerComponent: number;
  data: Uint8Array;
  filter?: '/DCTDecode';
  decode?: string;
}

function parseJpegComponents(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  while (offset + 9 < bytes.byteLength) {
    if (bytes[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = bytes[offset + 1];
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const segLen = view.getUint16(offset + 2, false);
    if (segLen < 2 || offset + 2 + segLen > bytes.byteLength) {
      break;
    }
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && offset + 9 < bytes.byteLength) {
      return bytes[offset + 9];
    }
    offset += 2 + segLen;
  }
  return 3;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) {
    return a;
  }
  return pb <= pc ? b : c;
}

async function inflateZlib(compressed: Uint8Array): Promise<Uint8Array> {
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(compressed));
      controller.close();
    },
  });
  const stream = source.pipeThrough(
    new DecompressionStream('deflate') as unknown as TransformStream<Uint8Array, Uint8Array>
  );
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

/**
 * Decodes non-interlaced 8-bit PNG images (Gray, RGB, Indexed, Gray+Alpha, RGBA) into raw RGB bytes
 * suitable for embedding as PDF `/Image` XObjects without external dependencies.
 */
export async function decodePngToRgbBytes(
  bytes: Uint8Array
): Promise<{ width: number; height: number; rgb: Uint8Array } | null> {
  if (
    bytes.byteLength < 33 ||
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47
  ) {
    return null;
  }
  if (typeof DecompressionStream === 'undefined' || typeof ReadableStream === 'undefined') {
    return null;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 2;
  let interlace = 0;
  let palette: Uint8Array | null = null;
  const idatChunks: Uint8Array[] = [];
  let offset = 8;

  while (offset + 12 <= bytes.byteLength) {
    const length = view.getUint32(offset, false);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7]
    );
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > bytes.byteLength) {
      break;
    }
    if (type === 'IHDR' && length >= 13) {
      width = view.getUint32(dataStart, false);
      height = view.getUint32(dataStart + 4, false);
      bitDepth = bytes[dataStart + 8];
      colorType = bytes[dataStart + 9];
      interlace = bytes[dataStart + 12];
    } else if (type === 'PLTE') {
      palette = bytes.subarray(dataStart, dataEnd);
    } else if (type === 'IDAT') {
      idatChunks.push(bytes.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (width <= 0 || height <= 0 || bitDepth !== 8 || interlace !== 0 || idatChunks.length === 0) {
    return null;
  }

  const channels =
    colorType === 0
      ? 1
      : colorType === 2
        ? 3
        : colorType === 3
          ? 1
          : colorType === 4
            ? 2
            : colorType === 6
              ? 4
              : 0;
  if (channels === 0) {
    return null;
  }

  const totalIdat = idatChunks.reduce((sum, c) => sum + c.byteLength, 0);
  const compressed = new Uint8Array(totalIdat);
  let writePos = 0;
  for (const chunk of idatChunks) {
    compressed.set(chunk, writePos);
    writePos += chunk.byteLength;
  }

  const inflated = await inflateZlib(compressed);
  const stride = width * channels;
  if (inflated.byteLength < height * (stride + 1)) {
    return null;
  }

  const raw = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = inflated[y * (stride + 1)];
    const srcOffset = y * (stride + 1) + 1;
    const dstOffset = y * stride;
    for (let x = 0; x < stride; x++) {
      const value = inflated[srcOffset + x];
      const left = x >= channels ? raw[dstOffset + x - channels] : 0;
      const up = y > 0 ? raw[dstOffset - stride + x] : 0;
      const upLeft = y > 0 && x >= channels ? raw[dstOffset - stride + x - channels] : 0;
      let recon = value;
      if (filter === 1) {
        recon = (value + left) & 0xff;
      } else if (filter === 2) {
        recon = (value + up) & 0xff;
      } else if (filter === 3) {
        recon = (value + ((left + up) >> 1)) & 0xff;
      } else if (filter === 4) {
        recon = (value + paethPredictor(left, up, upLeft)) & 0xff;
      }
      raw[dstOffset + x] = recon;
    }
  }

  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    const dst = i * 3;
    if (colorType === 2) {
      const src = i * 3;
      rgb[dst] = raw[src];
      rgb[dst + 1] = raw[src + 1];
      rgb[dst + 2] = raw[src + 2];
    } else if (colorType === 6) {
      const src = i * 4;
      const alpha = raw[src + 3] / 255;
      rgb[dst] = Math.round(raw[src] * alpha + 255 * (1 - alpha));
      rgb[dst + 1] = Math.round(raw[src + 1] * alpha + 255 * (1 - alpha));
      rgb[dst + 2] = Math.round(raw[src + 2] * alpha + 255 * (1 - alpha));
    } else if (colorType === 0) {
      rgb[dst] = raw[i];
      rgb[dst + 1] = raw[i];
      rgb[dst + 2] = raw[i];
    } else if (colorType === 4) {
      const src = i * 2;
      const alpha = raw[src + 1] / 255;
      const v = Math.round(raw[src] * alpha + 255 * (1 - alpha));
      rgb[dst] = v;
      rgb[dst + 1] = v;
      rgb[dst + 2] = v;
    } else if (colorType === 3 && palette) {
      const pIdx = raw[i] * 3;
      rgb[dst] = palette[pIdx] ?? 0;
      rgb[dst + 1] = palette[pIdx + 1] ?? 0;
      rgb[dst + 2] = palette[pIdx + 2] ?? 0;
    }
  }

  return { width, height, rgb };
}

/**
 * Prepares a JPEG or PNG `ConvertedImage` as a PDF Image XObject descriptor.
 */
export async function preparePdfImageXObject(
  img: ConvertedImage,
  index: number,
  allocateId: () => number
): Promise<PdfImageXObject | null> {
  if (img.mediaType === 'image/jpeg') {
    const dims =
      img.width && img.height
        ? { width: img.width, height: img.height }
        : parseImageDimensions(img.bytes, 'image/jpeg');
    if (!dims) {
      return null;
    }
    const components = parseJpegComponents(img.bytes);
    const colorSpace =
      components === 1 ? '/DeviceGray' : components === 4 ? '/DeviceCMYK' : '/DeviceRGB';
    return {
      name: `Im${index}`,
      objectId: allocateId(),
      width: dims.width,
      height: dims.height,
      colorSpace,
      bitsPerComponent: 8,
      data: img.bytes,
      filter: '/DCTDecode',
      ...(components === 4 ? { decode: '[1 0 1 0 1 0 1 0]' } : {}),
    };
  }

  if (img.mediaType === 'image/png') {
    const decoded = await decodePngToRgbBytes(img.bytes);
    if (!decoded) {
      return null;
    }
    return {
      name: `Im${index}`,
      objectId: allocateId(),
      width: decoded.width,
      height: decoded.height,
      colorSpace: '/DeviceRGB',
      bitsPerComponent: 8,
      data: decoded.rgb,
    };
  }

  return null;
}
