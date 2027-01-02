import type { Book } from '@domain/books/models/book.model';
import type { ReaderLocationState, ReaderTextSelection } from '../models/reader.model';
import type { ReaderPersistenceService } from '../services/reader-persistence.service';

/** Saves the selected text and dismisses it only after persistence succeeds. */
export async function saveReaderSelection(
  persistence: ReaderPersistenceService,
  book: Book | null,
  location: ReaderLocationState,
  selection: ReaderTextSelection,
  type: 'quote' | 'note' | 'bookmark',
  dismiss: () => void,
  commentary?: string
): Promise<void> {
  await persistence.saveSelectionAnnotation(book, location, selection, type, commentary);
  dismiss();
}
