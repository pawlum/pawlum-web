import { EbookExtractedMetadata, EbookMetadataMergePlan } from '@domain/books/models/ebook.model';
import type { EbookAttachMode, EbookNewBookPageStrategy } from './ebook-attach-modal';

export function canConfirmAttach(
  file: File | null,
  metadata: EbookExtractedMetadata | null,
  plan: EbookMetadataMergePlan | null,
  extracting: boolean,
  mode: EbookAttachMode,
  strategy: EbookNewBookPageStrategy,
  manualPages: string
): boolean {
  if (!file || !metadata || !plan || extracting) return false;
  if (mode === 'create' && strategy === 'manual-physical') {
    const parsed = Number(manualPages);
    return Number.isFinite(parsed) && parsed > 0;
  }
  return true;
}

import { I18nService } from '../../../../../core/i18n/i18n.service';
type Copy = ReturnType<I18nService['t']>['ebookAttach'];
export function attachTitle(mode: EbookAttachMode, t: Copy): string {
  return mode === 'create' ? t.createTitle : mode === 'replace' ? t.replaceTitle : t.attachTitle;
}
export function attachButtonLabel(mode: EbookAttachMode, t: Copy): string {
  return mode === 'create'
    ? t.confirmCreateAction
    : mode === 'replace'
      ? t.confirmReplaceAction
      : t.confirmAttachAction;
}
