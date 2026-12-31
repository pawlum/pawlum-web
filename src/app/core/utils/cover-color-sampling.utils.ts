import { WritableSignal } from '@angular/core';
import '../zod-config';
import * as z from 'zod';

const COVER_TINT_STORAGE_KEY = 'bookstack_cover_tints_v1';
const MAX_PERSISTED_ENTRIES = 500;
const CoverTintCacheSchema = z.array(z.tuple([z.string(), z.string()]));

/**
 * Curated muted editorial hues used as O(1) deterministic fallbacks
 * when a book has no cover image or pixel extraction is blocked.
 */
const EDITORIAL_FALLBACK_PALETTE: readonly string[] = [
  '#8c5a3c', // Warm Terracotta
  '#5b7065', // Editorial Sage
  '#4c5b7a', // Dusty Slate Indigo
  '#946b3b', // Ochre Bronze
  '#755269', // Muted Plum
  '#3f6b72', // Deep Teal
  '#6c6257', // Warm Umber
  '#4f6f52', // Forest Moss
  '#844c54', // Burgundy Rose
  '#556b82', // Nordic Blue
];

export function getFallbackTint(title: string, author = ''): string {
  const seed = `${title.trim().toLowerCase()}|${author.trim().toLowerCase()}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = (hash >>> 0) % EDITORIAL_FALLBACK_PALETTE.length;
  return EDITORIAL_FALLBACK_PALETTE[index];
}

export function computeMutedHexFromPixels(pixels: Uint8ClampedArray): string | null {
  let weightedR = 0;
  let weightedG = 0;
  let weightedB = 0;
  let totalWeight = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const a = pixels[i + 3];

    if (a < 128) continue;
    if (r > 240 && g > 240 && b > 240) continue;
    if (r < 18 && g < 18 && b < 18) continue;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = (max - min) / 255;
    const weight = 0.25 + chroma * 1.75;

    weightedR += r * weight;
    weightedG += g * weight;
    weightedB += b * weight;
    totalWeight += weight;
  }

  if (totalWeight <= 0) {
    return null;
  }

  const avgR = Math.round(weightedR / totalWeight);
  const avgG = Math.round(weightedG / totalWeight);
  const avgB = Math.round(weightedB / totalWeight);

  return normalizeToEditorialHex(avgR, avgG, avgB);
}

function normalizeToEditorialHex(r: number, g: number, b: number): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta > 0) {
    if (max === rn) {
      h = ((gn - bn) / delta) % 6;
    } else if (max === gn) {
      h = (bn - rn) / delta + 2;
    } else {
      h = (rn - gn) / delta + 4;
    }
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }

  const l = (max + min) / 2;
  const rawS = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

  // Clamp saturation and lightness so tints stay tasteful and editorial.
  const clampedS = rawS < 0.08 ? 0.14 : Math.min(0.56, Math.max(0.24, rawS));
  const clampedL = Math.min(0.54, Math.max(0.36, l));

  return hslToHex(h, clampedS, clampedL);
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let rPrime = 0;
  let gPrime = 0;
  let bPrime = 0;

  if (h < 60) {
    rPrime = c;
    gPrime = x;
  } else if (h < 120) {
    rPrime = x;
    gPrime = c;
  } else if (h < 180) {
    gPrime = c;
    bPrime = x;
  } else if (h < 240) {
    gPrime = x;
    bPrime = c;
  } else if (h < 300) {
    rPrime = x;
    bPrime = c;
  } else {
    rPrime = c;
    bPrime = x;
  }

  const toHex = (value: number): string =>
    Math.round((value + m) * 255)
      .toString(16)
      .padStart(2, '0');

  return `#${toHex(rPrime)}${toHex(gPrime)}${toHex(bPrime)}`;
}

const EXTRACTION_TIMEOUT_MS = 5_000;

export function loadCoverImage(
  coverUrl: string,
  isBrowser: boolean,
  offlineMode: boolean
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!isBrowser || typeof Image === 'undefined') {
      resolve(null);
      return;
    }

    const trimmedUrl = coverUrl.trim();
    if (offlineMode && /^https?:/i.test(trimmedUrl)) {
      resolve(null);
      return;
    }

    const img = new Image();
    if (!trimmedUrl.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }

    let settled = false;
    const finish = (value: HTMLImageElement | null): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      img.onload = null;
      img.onerror = null;
      resolve(value);
    };

    const timeoutId = setTimeout(() => {
      img.src = '';
      finish(null);
    }, EXTRACTION_TIMEOUT_MS);

    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = trimmedUrl;
  });
}

const CANVAS_SAMPLE_SIZE = 16;

export function sampleCoverImage(
  image: HTMLImageElement,
  canvas: HTMLCanvasElement | null
): string | null {
  try {
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.clearRect?.(0, 0, CANVAS_SAMPLE_SIZE, CANVAS_SAMPLE_SIZE);
    ctx.drawImage(image, 0, 0, CANVAS_SAMPLE_SIZE, CANVAS_SAMPLE_SIZE);
    const { data } = ctx.getImageData(0, 0, CANVAS_SAMPLE_SIZE, CANVAS_SAMPLE_SIZE);
    return computeMutedHexFromPixels(data);
  } catch {
    // CORS-tainted canvas or unsupported context falls back cleanly.
    return null;
  }
}

export function hydrateCoverTintCache(
  isBrowser: boolean,
  cache: Map<string, string>,
  resolvedKeys: Set<string>
): void {
  if (!isBrowser) return;
  try {
    const raw = localStorage.getItem(COVER_TINT_STORAGE_KEY);
    if (!raw) return;
    const parsed = CoverTintCacheSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return;

    for (const [key, value] of parsed.data.slice(-MAX_PERSISTED_ENTRIES)) {
      cache.set(key, value);
      resolvedKeys.add(key);
    }
  } catch {
    // Ignore malformed or inaccessible storage.
  }
}

export function persistCoverTintCache(cache: Map<string, string>): void {
  try {
    const entries = Array.from(cache.entries()).slice(-MAX_PERSISTED_ENTRIES);
    localStorage.setItem(COVER_TINT_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore QuotaExceededError or private mode errors.
  }
}

export function pruneOrphanCoverTints(
  validBookIds: ReadonlySet<string>,
  cache: Map<string, string>,
  entrySignals: Map<string, WritableSignal<string>>,
  resolvedKeys: Set<string>
): number {
  let removedCount = 0;
  for (const key of Array.from(cache.keys())) {
    const separatorIdx = key.indexOf(':');
    const bookId = separatorIdx >= 0 ? key.slice(0, separatorIdx) : key;
    if (!validBookIds.has(bookId)) {
      cache.delete(key);
      entrySignals.delete(key);
      resolvedKeys.delete(key);
      removedCount++;
    }
  }
  return removedCount;
}

export function buildCoverTintCacheKey(book: { id: string; coverUrl?: string }): string {
  const cover = book.coverUrl?.trim() ?? '';
  if (!cover) {
    return `${book.id}:fallback`;
  }
  const signature = `${cover.length}:${cover.slice(0, 24)}:${cover.slice(-16)}`;
  return `${book.id}:${signature}`;
}

export function clearPersistedCoverTints(isBrowser: boolean): void {
  if (!isBrowser) return;
  try {
    localStorage.removeItem(COVER_TINT_STORAGE_KEY);
  } catch {
    /* Storage may be unavailable. */
  }
}
