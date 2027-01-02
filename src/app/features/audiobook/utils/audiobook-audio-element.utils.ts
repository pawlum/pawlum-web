import { applyPreservesPitch } from '@features/audiobook/utils/audiobook-playback.utils';

export interface ManagedAudioCallbacks {
  onTimeUpdate: () => void;
  onLoadedMetadata: () => void;
  onEnded: () => void;
  onPlay: () => void;
  onPause: () => void;
  onError: () => void;
  onWaiting: () => void;
  onCanPlay: () => void;
}

export interface ManagedAudioHandle {
  element: HTMLAudioElement;
  dispose: () => void;
}

/**
 * Creates a pitch-preserved `HTMLAudioElement` with bound listeners and a single `dispose()` teardown.
 */
export function createManagedAudioElement(
  doc: Document,
  callbacks: ManagedAudioCallbacks
): ManagedAudioHandle {
  const win = doc.defaultView as (Window & { Audio?: typeof Audio }) | null;
  const AudioCtor = win?.Audio ?? (typeof Audio === 'function' ? Audio : null);
  if (!AudioCtor) {
    throw new Error('HTMLAudioElement is unavailable in this environment.');
  }

  const element = new AudioCtor();
  element.preload = 'metadata';
  applyPreservesPitch(element);

  const listeners: Array<[string, EventListener]> = [
    ['timeupdate', () => callbacks.onTimeUpdate()],
    ['loadedmetadata', () => callbacks.onLoadedMetadata()],
    ['ended', () => callbacks.onEnded()],
    ['play', () => callbacks.onPlay()],
    ['pause', () => callbacks.onPause()],
    ['error', () => callbacks.onError()],
    ['waiting', () => callbacks.onWaiting()],
    ['canplay', () => callbacks.onCanPlay()],
  ];

  for (const [event, listener] of listeners) {
    element.addEventListener(event, listener);
  }

  return {
    element,
    dispose: () => {
      for (const [event, listener] of listeners) {
        element.removeEventListener(event, listener);
      }
      element.pause();
      element.removeAttribute('src');
      try {
        element.load();
      } catch {
        // Ignore load() errors in minimal DOM test doubles.
      }
    },
  };
}
