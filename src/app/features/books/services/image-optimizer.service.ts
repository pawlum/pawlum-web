import { Injectable, inject } from '@angular/core';
import { AppPreferencesService } from '../../../core/services/app-preferences.service';
import { isSafeCoverUrl } from '@domain/books/schemas/book.schema';

export type OptimizedImageMimeType = 'image/webp' | 'image/jpeg';

export interface RemoteCoverOptimizationOptions {
  timeoutMs?: number;
  minWidth?: number;
  minHeight?: number;
}

export type RemoteCoverFailureReason =
  'offline' | 'invalid_url' | 'fetch_failed' | 'invalid_mime' | 'undersized' | 'render_failed';

export type RemoteCoverOptimizationResult =
  { ok: true; dataUrl: string } | { ok: false; reason: RemoteCoverFailureReason };

type RemoteCoverFetchResult =
  | { ok: true; file: File; minWidth?: number; minHeight?: number }
  | { ok: false; reason: Exclude<RemoteCoverFailureReason, 'undersized' | 'render_failed'> };

@Injectable({ providedIn: 'root' })
export class ImageOptimizerService {
  private readonly appPreferences = inject(AppPreferencesService);
  private readonly maxInputSizeBytes = 10 * 1024 * 1024;
  private readonly allowedMimeTypes = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
  ]);

  async optimize(
    file: File,
    options?: Pick<RemoteCoverOptimizationOptions, 'minWidth' | 'minHeight'>
  ): Promise<string> {
    const rendered = await this.renderToCanvas(file, options);
    if (!rendered) {
      return '';
    }

    const { canvas, targetFormat } = rendered;
    const quality = this.appPreferences.coverQuality();
    const dataUrl = canvas.toDataURL(targetFormat, quality);
    if (!dataUrl || dataUrl === 'data:,') {
      const fallbackFormat: OptimizedImageMimeType = 'image/jpeg';
      return canvas.toDataURL(fallbackFormat, quality);
    }

    return dataUrl;
  }

  async optimizeToBlob(
    file: File,
    options?: Pick<RemoteCoverOptimizationOptions, 'minWidth' | 'minHeight'>
  ): Promise<Blob | null> {
    const rendered = await this.renderToCanvas(file, options);
    if (!rendered) {
      return null;
    }

    const { canvas, targetFormat } = rendered;
    const quality = this.appPreferences.coverQuality();
    const primaryBlob = await this.canvasToBlob(canvas, targetFormat, quality);
    if (primaryBlob) {
      return primaryBlob;
    }

    return this.canvasToBlob(canvas, 'image/jpeg', quality);
  }

  /**
   * Fetches a remote HTTPS cover image without credentials or referrer and optimizes it
   * into a local compressed WebP/JPEG data URL. Returns an empty string on timeout,
   * invalid MIME type (e.g. SVG), undersized placeholder dimensions, CORS, or network errors
   * so persisted covers remain self-contained.
   */
  async optimizeRemoteUrl(
    remoteUrl: string,
    optionsOrTimeout: number | RemoteCoverOptimizationOptions = 6000
  ): Promise<string> {
    if (!remoteUrl.trim().startsWith('https://')) {
      throw new Error('Remote cover URL must use HTTPS.');
    }
    const result = await this.optimizeRemoteUrlDetailed(remoteUrl, optionsOrTimeout);
    return result.ok ? result.dataUrl : '';
  }

  /**
   * Fetches and optimizes a remote HTTPS cover image while preserving the failure reason
   * so callers can distinguish CORS/network fetch failures (eligible for safe HTTPS fallback)
   * from undersized placeholder images (which must remain rejected).
   */
  async optimizeRemoteUrlDetailed(
    remoteUrl: string,
    optionsOrTimeout: number | RemoteCoverOptimizationOptions = 6000
  ): Promise<RemoteCoverOptimizationResult> {
    const fetchResult = await this.fetchRemoteCoverFile(remoteUrl, optionsOrTimeout);
    if (!fetchResult.ok) {
      return { ok: false, reason: fetchResult.reason };
    }

    const { file, minWidth, minHeight } = fetchResult;
    try {
      const dataUrl =
        minWidth !== undefined || minHeight !== undefined
          ? await this.optimize(file, { minWidth, minHeight })
          : await this.optimize(file);
      return dataUrl ? { ok: true, dataUrl } : { ok: false, reason: 'undersized' };
    } catch {
      return { ok: false, reason: 'render_failed' };
    }
  }

  async optimizeRemoteUrlToBlob(
    remoteUrl: string,
    optionsOrTimeout: number | RemoteCoverOptimizationOptions = 6000
  ): Promise<Blob | null> {
    if (!remoteUrl.trim().startsWith('https://')) {
      throw new Error('Remote cover URL must use HTTPS.');
    }
    const fetchResult = await this.fetchRemoteCoverFile(remoteUrl, optionsOrTimeout);
    if (!fetchResult.ok) {
      return null;
    }

    const { file, minWidth, minHeight } = fetchResult;
    try {
      return minWidth !== undefined || minHeight !== undefined
        ? await this.optimizeToBlob(file, { minWidth, minHeight })
        : await this.optimizeToBlob(file);
    } catch {
      return null;
    }
  }

  private async fetchRemoteCoverFile(
    remoteUrl: string,
    optionsOrTimeout: number | RemoteCoverOptimizationOptions = 6000
  ): Promise<RemoteCoverFetchResult> {
    if (this.appPreferences.offlineMode()) {
      return { ok: false, reason: 'offline' };
    }

    const trimmed = remoteUrl.trim();
    if (!trimmed.startsWith('https://') || !isSafeCoverUrl(trimmed)) {
      return { ok: false, reason: 'invalid_url' };
    }

    const {
      timeoutMs = 6000,
      minWidth,
      minHeight,
    } = typeof optionsOrTimeout === 'number' ? { timeoutMs: optionsOrTimeout } : optionsOrTimeout;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(trimmed, {
        mode: 'cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
      });

      if (!response.ok) {
        return { ok: false, reason: 'fetch_failed' };
      }

      const contentLengthHeader = response.headers?.get('content-length') ?? null;
      if (contentLengthHeader !== null) {
        const contentLength = Number(contentLengthHeader);
        if (Number.isFinite(contentLength) && contentLength > this.maxInputSizeBytes) {
          return { ok: false, reason: 'fetch_failed' };
        }
      }

      const blob = await response.blob();
      if (blob.size > this.maxInputSizeBytes) {
        return { ok: false, reason: 'fetch_failed' };
      }
      const mimeType = blob.type.toLowerCase();
      if (!mimeType.startsWith('image/') || mimeType === 'image/svg+xml') {
        return { ok: false, reason: 'invalid_mime' };
      }

      return {
        ok: true,
        file: new File([blob], 'remote-cover', { type: mimeType }),
        minWidth,
        minHeight,
      };
    } catch {
      return { ok: false, reason: 'fetch_failed' };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private async renderToCanvas(
    file: File,
    options?: Pick<RemoteCoverOptimizationOptions, 'minWidth' | 'minHeight'>
  ): Promise<{ canvas: HTMLCanvasElement; targetFormat: OptimizedImageMimeType } | null> {
    this.validateFile(file);

    const image = await this.loadImage(file);
    const naturalWidth = image.naturalWidth || image.width;
    const naturalHeight = image.naturalHeight || image.height;

    if (
      (options?.minWidth !== undefined && naturalWidth < options.minWidth) ||
      (options?.minHeight !== undefined && naturalHeight < options.minHeight)
    ) {
      return null;
    }

    const targetFormat = this.getPreferredOutputFormat(file.type);
    const { width, height } = this.calculateScaledDimensions(naturalWidth, naturalHeight);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context for cover optimization.');
    }

    context.drawImage(image, 0, 0, width, height);
    return { canvas, targetFormat };
  }

  private canvasToBlob(
    canvas: HTMLCanvasElement,
    mimeType: OptimizedImageMimeType,
    quality: number
  ): Promise<Blob | null> {
    return new Promise((resolve) => {
      if (typeof canvas.toBlob !== 'function') {
        resolve(null);
        return;
      }
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    });
  }

  private validateFile(file: File): void {
    if (!(file instanceof File)) {
      throw new Error('The provided file is not valid.');
    }

    const lowerName = file.name.trim().toLowerCase();
    if (lowerName.endsWith('.svg') || lowerName.endsWith('.svgz')) {
      throw new Error('Unsupported image format. Use JPEG, PNG, WebP, or AVIF.');
    }

    if (!this.allowedMimeTypes.has(file.type)) {
      throw new Error('Unsupported image format. Use JPEG, PNG, WebP, or AVIF.');
    }

    if (file.size > this.maxInputSizeBytes) {
      throw new Error('Image exceeds the maximum allowed size of 10MB.');
    }
  }

  private async loadImage(file: File): Promise<HTMLImageElement> {
    const objectUrl = URL.createObjectURL(file);

    return new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();

      image.onload = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(image);
      };

      image.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Could not load image for optimization.'));
      };

      image.src = objectUrl;
    });
  }

  private calculateScaledDimensions(
    width: number,
    height: number
  ): { width: number; height: number } {
    const maxDimension = this.appPreferences.coverMaxDimension();
    const scale = Math.min(1, maxDimension / Math.max(width, height));

    return {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)),
    };
  }

  private getPreferredOutputFormat(mimeType: string): OptimizedImageMimeType {
    if (mimeType === 'image/png' || mimeType === 'image/webp' || mimeType === 'image/avif') {
      return 'image/webp';
    }

    return 'image/jpeg';
  }
}
