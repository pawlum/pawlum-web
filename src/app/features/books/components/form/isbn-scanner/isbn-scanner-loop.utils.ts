import type { StartCameraStreamOptions } from '../../../services/camera-stream.service';
import type { CameraSwitchPlan, ScannerCameraDevice } from '../../../utils/camera-selection.utils';

const LIVE_DECODE_INTERVAL_MS = 120;

/** Owns the live decode timer and invalidates results from stopped sessions. */
export class IsbnScannerLoop {
  private sessionToken = 0;
  private timerId: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly isActive: () => boolean,
    private readonly getVideo: () => HTMLVideoElement | undefined,
    private readonly decode: (
      video: HTMLVideoElement
    ) => Promise<{ normalizedIsbn: string } | null>,
    private readonly onDetected: (isbn: string) => void
  ) {}

  start(): void {
    this.stop();
    const token = ++this.sessionToken;
    this.schedule(token, 0);
  }

  stop(): void {
    this.sessionToken++;
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private schedule(token: number, delay: number): void {
    if (token !== this.sessionToken || !this.isActive()) return;
    this.timerId = setTimeout(() => {
      this.timerId = null;
      void this.tick(token);
    }, delay);
  }

  private async tick(token: number): Promise<void> {
    if (token !== this.sessionToken || !this.isActive()) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      this.schedule(token, LIVE_DECODE_INTERVAL_MS);
      return;
    }
    const video = this.getVideo();
    if (!video) {
      this.schedule(token, LIVE_DECODE_INTERVAL_MS);
      return;
    }
    try {
      const detection = await this.decode(video);
      if (detection && token === this.sessionToken && this.isActive()) {
        this.onDetected(detection.normalizedIsbn);
        return;
      }
    } catch {
      // Transient frame decode errors are ignored while live scanning continues.
    }
    this.schedule(token, LIVE_DECODE_INTERVAL_MS);
  }
}

const VIDEO_READY_TIMEOUT_MS = 1500;

export function isPermissionDeniedError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('name' in error)) {
    return false;
  }
  const name = (error as { name?: unknown }).name;
  return name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError';
}

export function waitForVideoReady(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let settled = false;
    const cleanup = () => {
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('canplay', onReady);
      video.removeEventListener('playing', onReady);
      clearTimeout(timeoutId);
    };
    const finish = () => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve();
    };
    const onReady = () => {
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
        finish();
      }
    };
    const timeoutId = setTimeout(finish, VIDEO_READY_TIMEOUT_MS);
    video.addEventListener('loadeddata', onReady);
    video.addEventListener('canplay', onReady);
    video.addEventListener('playing', onReady);
  });
}

export function resolveNextToggleFacing(
  plan: CameraSwitchPlan,
  currentFacing: 'rear' | 'front' | null,
  selectedCameraId: string
): 'rear' | 'front' | null {
  if (plan.mode !== 'facing-toggle' || !plan.rearCamera || !plan.frontCamera) {
    return null;
  }

  if (currentFacing === 'front') {
    return 'rear';
  }
  if (currentFacing === 'rear') {
    return 'front';
  }

  return selectedCameraId === plan.frontCamera.id ? 'rear' : 'front';
}

export function resolveCurrentFacing(
  requestedFacing: StartCameraStreamOptions['facingMode'],
  deviceId: string,
  trackFacing: string | null | undefined,
  cameras: readonly ScannerCameraDevice[]
): 'rear' | 'front' | null {
  if (requestedFacing === 'user') {
    return 'front';
  }
  if (requestedFacing === 'environment') {
    return 'rear';
  }

  if (trackFacing === 'user') {
    return 'front';
  }
  if (trackFacing === 'environment') {
    return 'rear';
  }

  const matched = cameras.find((camera) => camera.id === deviceId);
  if (matched?.facing === 'front' || matched?.facing === 'rear') {
    return matched.facing;
  }

  return null;
}
