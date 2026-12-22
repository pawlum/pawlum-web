export type WebShareStatus = 'shared' | 'cancelled' | 'unsupported' | 'failed';

/**
 * Checks whether the Web Share API is available in the current environment.
 */
export function canUseWebShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

/**
 * Checks whether sharing a list of files via the Web Share API is supported.
 */
export function canShareFiles(files?: File[]): boolean {
  if (!canUseWebShare() || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    if (files && files.length > 0) {
      return navigator.canShare({ files });
    }
    const probe = new File([''], 'probe.png', { type: 'image/png' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

/**
 * Checks whether sharing a specific MIME type and filename is supported via Web Share API.
 */
export function canShareFileType(mimeType: string, sampleFilename: string): boolean {
  try {
    const probe = new File(['x'], sampleFilename, {
      type: mimeType || 'application/octet-stream',
    });
    return canShareFiles([probe]);
  } catch {
    return false;
  }
}

/**
 * Checks whether writing PNG image blobs to the Clipboard API is supported.
 */
export function canCopyImageToClipboard(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof ClipboardItem === 'function'
  );
}

/**
 * Checks whether writing plain text to the Clipboard API is supported.
 */
export function canCopyTextToClipboard(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function';
}

/**
 * Shares a Blob as a file via the native Web Share API.
 * Treats AbortError (user dismissed the OS share sheet) as `'cancelled'`.
 */
export async function shareBlobFile(
  blob: Blob,
  filename: string,
  title: string,
  text?: string
): Promise<WebShareStatus> {
  if (!canUseWebShare()) {
    return 'unsupported';
  }

  const file = new File([blob], filename, { type: blob.type || 'image/png' });
  if (!canShareFiles([file])) {
    return 'unsupported';
  }

  const shareData: ShareData = {
    files: [file],
    title,
    ...(text ? { text } : {}),
  };

  try {
    await navigator.share(shareData);
    return 'shared';
  } catch (error) {
    if (isAbortError(error)) {
      return 'cancelled';
    }
    if (isNotAllowedError(error)) {
      return 'unsupported';
    }
    return 'failed';
  }
}

/**
 * Copies an image Blob to the system clipboard using ClipboardItem.
 */
export async function copyImageBlobToClipboard(blob: Blob): Promise<boolean> {
  if (!canCopyImageToClipboard()) {
    return false;
  }

  try {
    const mimeType = blob.type || 'image/png';
    const item = new ClipboardItem({ [mimeType]: blob });
    await navigator.clipboard.write([item]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Copies plain text to the system clipboard.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!canCopyTextToClipboard()) {
    return false;
  }

  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Triggers a browser file download for the given Blob and revokes the object URL safely.
 */
export function downloadBlobFile(blob: Blob, filename: string, doc: Document = document): boolean {
  if (typeof URL.createObjectURL !== 'function') {
    return false;
  }

  const objectUrl = URL.createObjectURL(blob);
  const link = doc.createElement('a');
  try {
    link.href = objectUrl;
    link.download = filename;
    doc.body?.appendChild(link);
    link.click();
    return true;
  } finally {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}

function isAbortError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  return 'name' in error && (error as { name?: unknown }).name === 'AbortError';
}

function isNotAllowedError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  return 'name' in error && (error as { name?: unknown }).name === 'NotAllowedError';
}
