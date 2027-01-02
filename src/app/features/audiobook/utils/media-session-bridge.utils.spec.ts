import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearMediaSession,
  isMediaSessionSupported,
  registerMediaSessionHandlers,
  setMediaSessionMetadata,
  setMediaSessionPlaybackState,
  setMediaSessionPositionState,
} from './media-session-bridge.utils';

class MockMediaMetadata {
  constructor(readonly init: MediaMetadataInit) {}
}

describe('media-session-bridge.utils', () => {
  const originalMediaSessionDescriptor = Object.getOwnPropertyDescriptor(navigator, 'mediaSession');
  const originalMediaMetadata = (globalThis as { MediaMetadata?: unknown }).MediaMetadata;

  let setActionHandler: ReturnType<typeof vi.fn>;
  let setPositionState: ReturnType<typeof vi.fn>;
  let mockSession: {
    metadata: unknown;
    playbackState: MediaSessionPlaybackState;
    setActionHandler: ReturnType<typeof vi.fn>;
    setPositionState: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    setActionHandler = vi.fn();
    setPositionState = vi.fn();
    mockSession = {
      metadata: null,
      playbackState: 'none',
      setActionHandler,
      setPositionState,
    };
    Object.defineProperty(navigator, 'mediaSession', {
      configurable: true,
      value: mockSession,
    });
    (globalThis as { MediaMetadata?: unknown }).MediaMetadata = MockMediaMetadata;
  });

  afterEach(() => {
    if (originalMediaSessionDescriptor) {
      Object.defineProperty(navigator, 'mediaSession', originalMediaSessionDescriptor);
    } else {
      delete (navigator as { mediaSession?: unknown }).mediaSession;
    }
    (globalThis as { MediaMetadata?: unknown }).MediaMetadata = originalMediaMetadata;
    vi.restoreAllMocks();
  });

  it('sets MediaMetadata with author, narrator, saga, and offline-safe artwork filtering', () => {
    expect(isMediaSessionSupported()).toBe(true);

    setMediaSessionMetadata(
      {
        title: 'Dune',
        author: 'Frank Herbert',
        narrator: 'Scott Brick',
        sagaName: 'Dune Chronicles',
        artworkUrl: 'https://example.com/dune.jpg',
      },
      false
    );
    expect((mockSession.metadata as MockMediaMetadata).init).toEqual({
      title: 'Dune',
      artist: 'Frank Herbert · Scott Brick',
      album: 'Dune Chronicles',
      artwork: [],
    });

    setMediaSessionMetadata(
      {
        title: 'Dune',
        author: 'Frank Herbert',
        artworkUrl: 'blob:http://localhost/cover-1',
      },
      false
    );
    expect((mockSession.metadata as MockMediaMetadata).init.artwork).toEqual([
      { src: 'blob:http://localhost/cover-1', sizes: '512x512' },
    ]);

    setMediaSessionMetadata(
      {
        title: 'Dune',
        author: 'Frank Herbert',
        artworkUrl: 'https://example.com/dune.jpg',
      },
      true
    );
    expect((mockSession.metadata as MockMediaMetadata).init.artwork).toEqual([
      { src: 'https://example.com/dune.jpg', sizes: '512x512' },
    ]);
  });

  it('guards setPositionState against invalid durations, NaN, negative rates, and overflow', () => {
    expect(
      setMediaSessionPositionState({ durationSeconds: 0, positionSeconds: 0, playbackRate: 1 })
    ).toBe(false);
    expect(
      setMediaSessionPositionState({
        durationSeconds: Number.NaN,
        positionSeconds: 10,
        playbackRate: 1,
      })
    ).toBe(false);
    expect(
      setMediaSessionPositionState({ durationSeconds: 100, positionSeconds: 10, playbackRate: 0 })
    ).toBe(false);
    expect(setPositionState).not.toHaveBeenCalled();

    expect(
      setMediaSessionPositionState({
        durationSeconds: 100,
        positionSeconds: 150,
        playbackRate: 1.5,
      })
    ).toBe(true);
    expect(setPositionState).toHaveBeenCalledWith({
      duration: 100,
      position: 100,
      playbackRate: 1.5,
    });

    setPositionState.mockImplementationOnce(() => {
      throw new TypeError('unsupported');
    });
    expect(
      setMediaSessionPositionState({ durationSeconds: 100, positionSeconds: 20, playbackRate: 1 })
    ).toBe(false);
  });

  it('registers handlers, updates playbackState, and clears cleanly even when actions throw', () => {
    const play = vi.fn();
    const seekto = vi.fn();
    setActionHandler.mockImplementation((action: string) => {
      if (action === 'seekto') {
        throw new TypeError('Unsupported action');
      }
    });

    registerMediaSessionHandlers({ play, seekto });
    setMediaSessionPlaybackState('playing');
    expect(mockSession.playbackState).toBe('playing');
    expect(setActionHandler).toHaveBeenCalledWith('play', expect.any(Function));
    expect(setActionHandler).toHaveBeenCalledWith('pause', null);

    clearMediaSession();
    expect(mockSession.metadata).toBeNull();
    expect(mockSession.playbackState).toBe('none');
    expect(setActionHandler).toHaveBeenCalledWith('play', null);
  });

  it('no-ops gracefully when navigator.mediaSession is unavailable', () => {
    Object.defineProperty(navigator, 'mediaSession', {
      configurable: true,
      value: undefined,
    });

    expect(isMediaSessionSupported()).toBe(false);
    expect(() => setMediaSessionMetadata({ title: 'A', author: 'B' })).not.toThrow();
    expect(() => setMediaSessionPlaybackState('playing')).not.toThrow();
    expect(
      setMediaSessionPositionState({ durationSeconds: 100, positionSeconds: 10, playbackRate: 1 })
    ).toBe(false);
    expect(() => registerMediaSessionHandlers({ play: vi.fn() })).not.toThrow();
    expect(() => clearMediaSession()).not.toThrow();
  });
});
