import { AUDIOBOOK_SESSION_CHANGE_EVENT } from '@core/utils/audiobook-session.utils';
import { CoverBlobService } from '@core/services/cover-blob.service';
import { extractIdbCoverBookId, isIdbCoverUrl } from '@core/utils/cover-blob.utils';
import { AudiobookBookmark, AudiobookMetadataRecord } from '@domain/books/models/audiobook.model';
import { Book, BookStatus } from '@domain/books/models/book.model';
import { AudiobookStorageService } from '@domain/books/services/audiobook-storage.service';
import { BooksService } from '@domain/books/services/books.service';
import {
  applyAudiobookProgressToBook,
  computeListeningFraction,
} from '@domain/books/utils/audiobook-sync.utils';
import {
  PLAYER_STATE_STORAGE_KEY,
  PersistedAudiobookPlayerState,
  PersistedAudiobookPlayerStateSchema,
} from '@features/audiobook/models/audiobook-player.model';
import { buildAudiobookSummaryFromMetadata } from '@features/audiobook/utils/audiobook-playback.utils';

/**
 * Synchronously writes the compact playback snapshot to `localStorage` so `pagehide`
 * and sudden tab closes never lose the latest listening position.
 */
export function savePersistedPlayerState(snapshot: PersistedAudiobookPlayerState): boolean {
  if (typeof localStorage === 'undefined') {
    return false;
  }
  const parsed = PersistedAudiobookPlayerStateSchema.safeParse(snapshot);
  if (!parsed.success) {
    return false;
  }
  try {
    localStorage.setItem(PLAYER_STATE_STORAGE_KEY, JSON.stringify(parsed.data));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(AUDIOBOOK_SESSION_CHANGE_EVENT));
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Reads and validates the compact playback snapshot from `localStorage`.
 */
export function loadPersistedPlayerState(): PersistedAudiobookPlayerState | null {
  if (typeof localStorage === 'undefined') {
    return null;
  }
  try {
    const raw = localStorage.getItem(PLAYER_STATE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const decoded: unknown = JSON.parse(raw);
    const parsed = PersistedAudiobookPlayerStateSchema.safeParse(decoded);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Removes the compact playback snapshot from `localStorage`.
 */
export function clearPersistedPlayerState(): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.removeItem(PLAYER_STATE_STORAGE_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(AUDIOBOOK_SESSION_CHANGE_EVENT));
    }
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
}

/**
 * Resolves cover artwork URL for an audiobook while respecting `offlineMode`
 * and retaining `idb-cover://` Blob ObjectURLs in `CoverBlobService`.
 */
export async function resolveAudiobookCoverArtwork(params: {
  bookId: string;
  coverUrl: string | undefined;
  offlineMode: boolean;
  coverBlob: CoverBlobService;
  isStillCurrent: () => boolean;
}): Promise<{ artworkUrl: string; retainedBookId: string | null }> {
  const trimmed = params.coverUrl?.trim() ?? '';
  if (!trimmed) {
    return { artworkUrl: '', retainedBookId: null };
  }
  if (isIdbCoverUrl(trimmed)) {
    const coverBookId = extractIdbCoverBookId(trimmed) ?? params.bookId;
    params.coverBlob.retainCover(coverBookId);
    const objectUrl = await params.coverBlob.getObjectUrl(coverBookId);
    if (!params.isStillCurrent()) {
      params.coverBlob.releaseCover(coverBookId);
      return { artworkUrl: '', retainedBookId: null };
    }
    return { artworkUrl: objectUrl, retainedBookId: coverBookId };
  }
  if (trimmed.startsWith('data:image/')) {
    return { artworkUrl: trimmed, retainedBookId: null };
  }
  return { artworkUrl: params.offlineMode ? '' : trimmed, retainedBookId: null };
}

/**
 * Persists playback position, speed, and bookmarks into both `audiobookMetadata`
 * and the lightweight `Book.audiobook` summary without creating undo stack entries.
 */
export async function persistAudiobookPlaybackSnapshot(params: {
  metadata: AudiobookMetadataRecord;
  positionSeconds: number;
  playbackRate: number;
  bookmarks: AudiobookBookmark[];
  audiobookStorage: AudiobookStorageService;
  booksService: BooksService;
  syncWithEbook?: boolean;
  allowStatusTransition?: boolean;
  hasStartedPlayback?: boolean;
  markCompleted?: boolean;
  onBookTransitioned?: (event: {
    updatedBook: Book;
    previousStatus: BookStatus;
    transitionedToCompleted: boolean;
  }) => void;
}): Promise<AudiobookMetadataRecord> {
  const roundedPosition = Math.round(params.positionSeconds * 100) / 100;
  const updatedMeta: AudiobookMetadataRecord = {
    ...params.metadata,
    positionSeconds: roundedPosition,
    progressFraction: computeListeningFraction(
      roundedPosition,
      params.metadata.totalDurationSeconds
    ),
    playbackRate: params.playbackRate,
    bookmarks: params.bookmarks,
    updatedAt: new Date().toISOString(),
  };

  try {
    await params.audiobookStorage.updateMetadata(updatedMeta);
    const book = await params.booksService.getById(updatedMeta.bookId);
    if (book) {
      const progressResult = applyAudiobookProgressToBook(
        book,
        updatedMeta.positionSeconds,
        updatedMeta.totalDurationSeconds,
        {
          syncWithEbook: params.syncWithEbook === true,
          allowStatusTransition: params.allowStatusTransition === true,
          hasStartedPlayback: params.hasStartedPlayback === true,
          markCompleted: params.markCompleted === true,
          syncedAtIso: updatedMeta.updatedAt,
        }
      );
      const nextBook: Book = {
        ...progressResult.updatedBook,
        audiobook: buildAudiobookSummaryFromMetadata(updatedMeta),
        updatedAt: updatedMeta.updatedAt,
      };
      await params.booksService.update(updatedMeta.bookId, nextBook, {
        source: 'reader',
        skipUndo: true,
      });
      if (progressResult.transitionedToCompleted && params.onBookTransitioned) {
        params.onBookTransitioned({
          updatedBook: nextBook,
          previousStatus: book.status,
          transitionedToCompleted: true,
        });
      }
    }
  } catch (err: unknown) {
    console.error('[AudiobookPlayerService] Failed to persist playback metadata:', err);
  }

  return updatedMeta;
}
