import { I18nService } from '../../../../../core/i18n/i18n.service';
import {
  EbookExtractorError,
  EbookMetadataFieldKey,
  EbookExtractedMetadata,
  EbookMetadataMergePlan,
  EbookMetadataDiffField,
} from '@domain/books/models/ebook.model';
type EbookAttachCopy = ReturnType<I18nService['t']>['ebookAttach'];
export function getFieldLabel(
  key: EbookMetadataFieldKey,
  labels: EbookAttachCopy['fieldLabels']
): string {
  switch (key) {
    case 'coverUrl':
      return labels.coverUrl;
    case 'title':
      return labels.title;
    case 'author':
      return labels.author;
    case 'totalPages':
      return labels.totalPages;
    case 'isbn':
      return labels.isbn;
    case 'publisher':
      return labels.publisher;
    case 'publicationYear':
      return labels.publicationYear;
    case 'genre':
      return labels.genres;
    case 'series':
      return labels.series;
    case 'synopsis':
    case 'notes':
      return labels.synopsis;
  }
}

export function formatFieldValue(value: unknown, emptyValue: string): string {
  if (value === null || value === undefined) {
    return emptyValue;
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(', ') : emptyValue;
  }
  const text = String(value).trim();
  return text.length > 0 ? text : emptyValue;
}

export function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  if (typeof value === 'number') {
    return value <= 0;
  }
  return String(value).trim().length === 0;
}

export function resolveExtractorError(error: unknown, t: EbookAttachCopy): string {
  if (error instanceof EbookExtractorError) {
    switch (error.code) {
      case 'UNSUPPORTED_FORMAT':
        return t.errorUnsupportedFormat;
      case 'DRM_PROTECTED':
        return t.errorDrmProtected;
      case 'EXTRACTION_FAILED':
        return t.errorExtractionFailed;
    }
  }
  return t.errorExtractionFailed;
}

import type {
  EbookAttachConfirmEvent,
  EbookAttachMode,
  EbookNewBookPageStrategy,
} from './ebook-attach-modal';

export function buildAttachConfirmation(
  file: File,
  extracted: EbookExtractedMetadata,
  plan: EbookMetadataMergePlan,
  fields: ReadonlySet<EbookMetadataFieldKey>,
  mode: EbookAttachMode,
  strategy: EbookNewBookPageStrategy,
  manualPages: string
): EbookAttachConfirmEvent {
  const selectedFields = Array.from(fields);
  if (mode === 'create') {
    if (strategy === 'ebook-estimate' && !selectedFields.includes('totalPages')) {
      selectedFields.push('totalPages');
    }
    const parsedManual = Number(manualPages);
    return {
      file,
      extracted,
      plan,
      selectedFields,
      pageStrategy: strategy,
      ...(strategy === 'manual-physical' && Number.isFinite(parsedManual) && parsedManual > 0
        ? { manualTotalPages: Math.round(parsedManual) }
        : {}),
    };
  }

  return {
    file,
    extracted,
    plan,
    selectedFields,
  };
}

export function defaultFields(
  plan: EbookMetadataMergePlan,
  mode: EbookAttachMode
): Set<EbookMetadataFieldKey> {
  return new Set(
    plan.fields
      .filter(
        (field) => field.selectedByDefault && !(mode === 'create' && field.key === 'totalPages')
      )
      .map((field) => field.key)
  );
}

export function emptyFields(fields: readonly EbookMetadataDiffField[]): Set<EbookMetadataFieldKey> {
  return new Set(
    fields
      .filter((field) => isEmptyValue(field.currentValue) && !field.preservePhysicalPagesBadge)
      .map((field) => field.key)
  );
}
