import { Book } from '@domain/books/models/book.model';
import { AudiobookAttachConfirmEvent } from '../components/modals/audiobook-attach-modal/audiobook-attach-modal';

/** Maps selected audio metadata to the saved book and the open form. */
export function buildAudiobookMetadataPatches(
  event: Pick<AudiobookAttachConfirmEvent, 'selectedFields' | 'extracted'>
): {
  mergedPatch: Partial<Book>;
  formPatch: Record<string, unknown>;
  approvedYear?: number;
} {
  const mergedPatch: Partial<Book> = {};
  const formPatch: Record<string, unknown> = {};
  let approvedYear: number | undefined;
  for (const key of event.selectedFields) {
    if (key === 'coverUrl' && event.extracted.coverDataUrl) {
      mergedPatch.coverUrl = event.extracted.coverDataUrl;
      formPatch['coverUrl'] = event.extracted.coverDataUrl;
    } else if (key === 'title' && event.extracted.title) {
      mergedPatch.title = event.extracted.title;
      formPatch['title'] = event.extracted.title;
    } else if (key === 'author' && event.extracted.author) {
      mergedPatch.author = event.extracted.author;
      formPatch['author'] = event.extracted.author;
    } else if (key === 'publicationYear' && event.extracted.publicationYear !== undefined) {
      mergedPatch.publicationYear = event.extracted.publicationYear;
      formPatch['publicationYear'] = String(event.extracted.publicationYear);
      approvedYear = event.extracted.publicationYear;
    }
  }
  return { mergedPatch, formPatch, approvedYear };
}
