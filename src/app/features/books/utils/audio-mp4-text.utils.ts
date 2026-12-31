import { isValidPublicationYear } from './temporal-bounds.utils';

export function detectImageMime(data: Uint8Array): string | null {
  if (data.byteLength < 4) return null;
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) {
    return 'image/png';
  }
  if (
    data.byteLength >= 12 &&
    data[0] === 0x52 &&
    data[1] === 0x49 &&
    data[2] === 0x46 &&
    data[3] === 0x46 &&
    data[8] === 0x57 &&
    data[9] === 0x45 &&
    data[10] === 0x42 &&
    data[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function cleanText(raw: string): string {
  return raw.replace(/\0/g, '').trim();
}

export function parseYear(raw?: string): number | undefined {
  if (!raw) return undefined;
  const match = raw.match(/\b(\d{4})\b/);
  if (!match) return undefined;
  const year = Number.parseInt(match[1], 10);
  return isValidPublicationYear(year) ? year : undefined;
}
