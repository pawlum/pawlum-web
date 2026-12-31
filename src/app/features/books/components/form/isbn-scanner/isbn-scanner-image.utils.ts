import type { ImageFileDecodeResult } from '../../../services/barcode-decoder.service';

interface ScannerImageCallbacks {
  prepare(): void;
  decode(file: File): Promise<ImageFileDecodeResult>;
  isDestroyed(): boolean;
  onIsbn(isbn: string): void;
  onError(invalid: boolean): void;
}

export async function decodeScannerImage(
  event: Event,
  callbacks: ScannerImageCallbacks
): Promise<void> {
  const input = event.target as HTMLInputElement | null;
  const file = input?.files?.[0];
  if (input) input.value = '';
  if (!file) return;
  callbacks.prepare();
  try {
    const result = await callbacks.decode(file);
    if (callbacks.isDestroyed()) return;
    if (result.status === 'isbn') callbacks.onIsbn(result.isbn);
    else callbacks.onError(result.status === 'invalid-barcode');
  } catch {
    if (!callbacks.isDestroyed()) callbacks.onError(false);
  }
}
