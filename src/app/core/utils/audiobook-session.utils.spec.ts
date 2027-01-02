import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUDIOBOOK_PLAYER_STATE_KEY,
  hasPersistedAudiobookSession,
} from './audiobook-session.utils';

describe('hasPersistedAudiobookSession', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });
  it('detects the actual persisted player key', () => {
    expect(hasPersistedAudiobookSession()).toBe(false);
    localStorage.setItem(AUDIOBOOK_PLAYER_STATE_KEY, '{}');
    expect(hasPersistedAudiobookSession()).toBe(true);
    localStorage.removeItem(AUDIOBOOK_PLAYER_STATE_KEY);
    expect(hasPersistedAudiobookSession()).toBe(false);
  });
  it('fails closed when storage access is denied', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(hasPersistedAudiobookSession()).toBe(false);
  });
});
