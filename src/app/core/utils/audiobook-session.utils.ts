export const AUDIOBOOK_PLAYER_STATE_KEY = 'pawlum_audiobook_player_state';
export const AUDIOBOOK_SESSION_CHANGE_EVENT = 'pawlum:audiobook-session-change';

/**
 * Lightweight check used by the root shell to decide whether to mount the
 * lazy `@defer` audiobook mini-player without eagerly importing `AudiobookPlayerService`.
 */
export function hasPersistedAudiobookSession(): boolean {
  try {
    return (
      typeof localStorage !== 'undefined' &&
      localStorage.getItem(AUDIOBOOK_PLAYER_STATE_KEY) !== null
    );
  } catch {
    return false;
  }
}
