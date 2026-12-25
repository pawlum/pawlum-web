export interface MediaSessionMetadataInput {
  title: string;
  author: string;
  narrator?: string;
  sagaName?: string;
  artworkUrl?: string;
}

export interface MediaSessionPositionInput {
  durationSeconds: number;
  positionSeconds: number;
  playbackRate: number;
}

export interface MediaSessionActionHandlers {
  play?: () => void;
  pause?: () => void;
  seekbackward?: (details: MediaSessionActionDetails) => void;
  seekforward?: (details: MediaSessionActionDetails) => void;
  previoustrack?: () => void;
  nexttrack?: () => void;
  seekto?: (details: MediaSessionActionDetails) => void;
}

const SUPPORTED_ACTIONS: readonly MediaSessionAction[] = [
  'play',
  'pause',
  'seekbackward',
  'seekforward',
  'previoustrack',
  'nexttrack',
  'seekto',
];

function getMediaSession(): MediaSession | null {
  if (typeof navigator === 'undefined') {
    return null;
  }
  const session = navigator.mediaSession;
  return session ?? null;
}

function isLocalArtworkUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return lower.startsWith('blob:') || lower.startsWith('data:image/');
}

function isSafeArtworkUrl(url: string, allowRemoteArtwork: boolean): boolean {
  const trimmed = url.trim();
  if (!trimmed) {
    return false;
  }
  if (isLocalArtworkUrl(trimmed)) {
    return true;
  }
  if (!allowRemoteArtwork) {
    return false;
  }
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

/**
 * Returns true when the runtime exposes `navigator.mediaSession`.
 */
export function isMediaSessionSupported(): boolean {
  return getMediaSession() !== null;
}

/**
 * Updates lock-screen / OS notification metadata for the active audiobook.
 */
export function setMediaSessionMetadata(
  input: MediaSessionMetadataInput | null,
  allowRemoteArtwork = false
): void {
  const session = getMediaSession();
  if (!session) {
    return;
  }

  if (!input) {
    try {
      session.metadata = null;
    } catch {
      // Ignore browser errors when clearing metadata.
    }
    return;
  }

  if (typeof MediaMetadata !== 'function') {
    return;
  }

  const author = input.author.trim();
  const narrator = input.narrator?.trim();
  const artist =
    narrator && narrator.toLowerCase() !== author.toLowerCase()
      ? author
        ? `${author} · ${narrator}`
        : narrator
      : author;
  const album = input.sagaName?.trim() || input.title.trim();
  const artwork: MediaImage[] =
    input.artworkUrl && isSafeArtworkUrl(input.artworkUrl, allowRemoteArtwork)
      ? [{ src: input.artworkUrl.trim(), sizes: '512x512' }]
      : [];

  try {
    session.metadata = new MediaMetadata({
      title: input.title.trim(),
      artist,
      album,
      artwork,
    });
  } catch {
    // Ignore unsupported metadata fields in older browsers.
  }
}

/**
 * Updates `navigator.mediaSession.playbackState`.
 */
export function setMediaSessionPlaybackState(state: MediaSessionPlaybackState): void {
  const session = getMediaSession();
  if (!session) {
    return;
  }
  try {
    session.playbackState = state;
  } catch {
    // Ignore unsupported playbackState assignments.
  }
}

/**
 * Guards and applies `navigator.mediaSession.setPositionState` against invalid values
 * that throw `TypeError` in Chromium/Safari (`NaN`, `Infinity`, `duration <= 0`, `position > duration`).
 */
export function setMediaSessionPositionState(input: MediaSessionPositionInput): boolean {
  const session = getMediaSession();
  if (!session || typeof session.setPositionState !== 'function') {
    return false;
  }

  const { durationSeconds, positionSeconds, playbackRate } = input;
  if (
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0 ||
    !Number.isFinite(positionSeconds) ||
    !Number.isFinite(playbackRate) ||
    playbackRate <= 0
  ) {
    return false;
  }

  const clampedPosition = Math.min(durationSeconds, Math.max(0, positionSeconds));

  try {
    session.setPositionState({
      duration: durationSeconds,
      position: clampedPosition,
      playbackRate,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Registers Media Session hardware/lock-screen action handlers with per-action error guards.
 */
export function registerMediaSessionHandlers(handlers: MediaSessionActionHandlers): void {
  const session = getMediaSession();
  if (!session || typeof session.setActionHandler !== 'function') {
    return;
  }

  for (const action of SUPPORTED_ACTIONS) {
    const handler = handlers[action as keyof MediaSessionActionHandlers] ?? null;
    try {
      session.setActionHandler(
        action,
        handler ? (details: MediaSessionActionDetails) => handler(details) : null
      );
    } catch {
      // Ignore actions not supported by the current user agent.
    }
  }
}

/**
 * Clears metadata, resets playback state, and unregisters all Media Session action handlers.
 */
export function clearMediaSession(): void {
  const session = getMediaSession();
  if (!session) {
    return;
  }

  setMediaSessionMetadata(null);
  setMediaSessionPlaybackState('none');

  if (typeof session.setActionHandler !== 'function') {
    return;
  }
  for (const action of SUPPORTED_ACTIONS) {
    try {
      session.setActionHandler(action, null);
    } catch {
      // Ignore unsupported actions during teardown.
    }
  }
}
