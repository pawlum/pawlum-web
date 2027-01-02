import type { AudiobookBookmark } from '@domain/books/models/audiobook.model';
import { formatTimestampLabel } from './audiobook-playback.utils';

export function createAudiobookBookmark(
  positionSeconds: number,
  trackIndex: number,
  chapterTitle?: string,
  label?: string,
  note?: string
): AudiobookBookmark {
  const pos = positionSeconds;
  const trimmedNote = note?.trim();
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const bookmark: AudiobookBookmark = {
    id: `bm-${id}`,
    positionSeconds: Math.round(pos * 100) / 100,
    trackIndex: trackIndex,
    label: (label?.trim() || chapterTitle || formatTimestampLabel(pos)).slice(0, 300),
    ...(trimmedNote ? { note: trimmedNote.slice(0, 1000) } : {}),
    createdAt: new Date().toISOString(),
  };
  return bookmark;
}
