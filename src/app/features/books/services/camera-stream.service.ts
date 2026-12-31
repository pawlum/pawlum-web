import { readActiveTrackSettings } from '../utils/camera-track.utils';
import {
  CameraStreamError,
  openByFacingMode,
  openAutoRearStream,
  stopMediaTracks,
  shouldPersistRearDevice,
} from '../utils/camera-constraints.utils';
export { CameraStreamError } from '../utils/camera-constraints.utils';
export type { CameraStreamErrorCode } from '../utils/camera-constraints.utils';
import { Injectable, type OnDestroy, signal } from '@angular/core';
import type { RawCameraDevice } from '../utils/camera-selection.utils';

export const PREFERRED_REAR_DEVICE_KEY = 'bookstack.scanner.preferredRearDeviceId';
export const CAMERA_CONSENT_STORAGE_KEY = 'bookstack.scanner.cameraConsentAcknowledged';
export const CAMERA_ATTEMPT_TIMEOUT_MS = 2500;

export interface ActiveCameraTrackSettings {
  deviceId: string | null;
  facingMode: string | null;
  width: number | null;
  height: number | null;
}

export interface ExtendedMediaTrackCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  focusMode?: string[];
  width?: { min?: number; max?: number };
  height?: { min?: number; max?: number };
}

interface ExtendedMediaTrackConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
  focusMode?: string;
}

interface ExtendedMediaTrackConstraints extends MediaTrackConstraints {
  advanced?: ExtendedMediaTrackConstraintSet[];
  focusMode?: string;
}

export interface StartCameraStreamOptions {
  deviceId?: string;
  facingMode?: 'environment' | 'user';
}

@Injectable({ providedIn: 'root' })
export class CameraStreamService implements OnDestroy {
  private readonly _activeStream = signal<MediaStream | null>(null);
  readonly activeStream = this._activeStream.asReadonly();

  private readonly _activeTrackSettings = signal<ActiveCameraTrackSettings | null>(null);
  readonly activeTrackSettings = this._activeTrackSettings.asReadonly();

  private readonly _availableDevices = signal<RawCameraDevice[]>([]);
  readonly availableDevices = this._availableDevices.asReadonly();

  private readonly _torchSupported = signal<boolean>(false);
  readonly torchSupported = this._torchSupported.asReadonly();

  private readonly _torchEnabled = signal<boolean>(false);
  readonly torchEnabled = this._torchEnabled.asReadonly();

  private sessionToken = 0;

  ngOnDestroy(): void {
    this.stopStream();
  }

  getPreferredRearDeviceId(): string | null {
    return this.readPreferredRearDeviceId();
  }

  clearPreferredRearDeviceId(): void {
    try {
      globalThis.localStorage?.removeItem(PREFERRED_REAR_DEVICE_KEY);
    } catch {
      // Ignore storage errors in private browsing.
    }
  }

  hasCameraConsent(): boolean {
    try {
      return globalThis.localStorage?.getItem(CAMERA_CONSENT_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  grantCameraConsent(): void {
    try {
      globalThis.localStorage?.setItem(CAMERA_CONSENT_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage errors in private browsing.
    }
  }

  clearCameraConsent(): void {
    try {
      globalThis.localStorage?.removeItem(CAMERA_CONSENT_STORAGE_KEY);
    } catch {
      // Ignore storage errors in private browsing.
    }
  }

  /**
   * Starts a camera stream using preferred device memory, Camera2 primary-sensor ranking,
   * fast per-attempt timeouts, and progressive fallback.
   */
  async startStream(options?: StartCameraStreamOptions): Promise<MediaStream> {
    this.stopStream();
    const token = this.sessionToken;

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new CameraStreamError('unavailable', 'Camera mediaDevices API is unavailable.');
    }

    const initialDevices = await this.refreshAvailableDevices(token);
    this.assertActiveSession(token);

    let result: { stream: MediaStream; attemptedRear: boolean };

    if (options?.deviceId) {
      const stream = await this.tryGetUserMediaWithTimeout(
        { video: { deviceId: { exact: options.deviceId } }, audio: false },
        token
      );
      result = { stream, attemptedRear: false };
    } else if (options?.facingMode) {
      const stream = await openByFacingMode(
        this.openContext(),
        options.facingMode,
        initialDevices,
        token
      );
      result = { stream, attemptedRear: options.facingMode === 'environment' };
    } else {
      result = await openAutoRearStream(this.openContext(), initialDevices, token);
    }

    this.assertActiveSession(token, result.stream);

    const devicesAfterStart = initialDevices.some((device) => device.label.trim().length > 0)
      ? initialDevices
      : await this.refreshAvailableDevices(token);

    this.assertActiveSession(token, result.stream);

    const trackSettings = readActiveTrackSettings(result.stream);

    this._activeStream.set(result.stream);
    this._activeTrackSettings.set(trackSettings);
    this._torchSupported.set(false);
    this._torchEnabled.set(false);

    if (shouldPersistRearDevice(trackSettings, devicesAfterStart, options, result.attemptedRear)) {
      this.writePreferredRearDeviceId(trackSettings.deviceId!);
    }

    return result.stream;
  }

  /**
   * Inspects capabilities and applies continuous autofocus / HD resolution upgrades
   * after the first video frame is active, without blocking stream startup.
   */
  async enhanceActiveTrack(track: MediaStreamTrack): Promise<void> {
    const capabilities = track.getCapabilities?.() as ExtendedMediaTrackCapabilities | undefined;
    this._torchSupported.set(Boolean(capabilities?.torch));
    this._torchEnabled.set(false);

    if (!capabilities || !track.applyConstraints) {
      return;
    }

    const constraints: ExtendedMediaTrackConstraints = {};
    let hasUpgrade = false;

    if (capabilities.focusMode?.includes('continuous')) {
      constraints.focusMode = 'continuous';
      hasUpgrade = true;
    }

    if ((capabilities.width?.max ?? 0) >= 1280) {
      constraints.width = { ideal: 1280 };
      constraints.height = { ideal: 720 };
      hasUpgrade = true;
    }

    if (!hasUpgrade) {
      return;
    }

    try {
      await track.applyConstraints(constraints);
    } catch {
      // Non-fatal: some mobile drivers reject optional autofocus or HD upgrades mid-stream.
    }
  }

  /** Toggles the camera flashlight when supported by the active video track. */
  async toggleTorch(): Promise<boolean> {
    if (!this._torchSupported()) {
      return false;
    }

    const track = this._activeStream()?.getVideoTracks()[0];
    if (!track?.applyConstraints) {
      return false;
    }

    const nextState = !this._torchEnabled();
    const constraints: ExtendedMediaTrackConstraints = {
      advanced: [{ torch: nextState }],
    };

    try {
      await track.applyConstraints(constraints);
      this._torchEnabled.set(nextState);
      return nextState;
    } catch {
      return false;
    }
  }

  /** Stops all active tracks, invalidates in-flight startup attempts, and resets signals. */
  stopStream(): void {
    this.sessionToken += 1;
    stopMediaTracks(this._activeStream());
    this._activeStream.set(null);
    this._activeTrackSettings.set(null);
    this._torchSupported.set(false);
    this._torchEnabled.set(false);
  }

  private openContext() {
    return {
      readPreferredRearDeviceId: () => this.readPreferredRearDeviceId(),
      tryGetUserMediaWithTimeout: (constraints: MediaStreamConstraints, token: number) =>
        this.tryGetUserMediaWithTimeout(constraints, token),
      refreshAvailableDevices: (token: number) => this.refreshAvailableDevices(token),
      assertActiveSession: (token: number, stream?: MediaStream) =>
        this.assertActiveSession(token, stream),
    };
  }

  private async tryGetUserMediaWithTimeout(
    constraints: MediaStreamConstraints,
    token: number
  ): Promise<MediaStream> {
    this.assertActiveSession(token);

    return new Promise<MediaStream>((resolve, reject) => {
      let settled = false;

      const timerId = setTimeout(() => {
        if (settled) {
          return;
        }
        settled = true;
        reject(new CameraStreamError('stream-failed', 'Camera startup attempt timed out.'));
      }, CAMERA_ATTEMPT_TIMEOUT_MS);

      navigator.mediaDevices
        .getUserMedia(constraints)
        .then((stream) => {
          clearTimeout(timerId);
          if (settled || token !== this.sessionToken) {
            stopMediaTracks(stream);
            if (!settled) {
              settled = true;
              reject(new CameraStreamError('stream-failed', 'Camera startup was cancelled.'));
            }
            return;
          }
          settled = true;
          resolve(stream);
        })
        .catch((error: unknown) => {
          clearTimeout(timerId);
          if (settled) {
            return;
          }
          settled = true;
          reject(error);
        });
    });
  }

  private async refreshAvailableDevices(token: number): Promise<RawCameraDevice[]> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return [];
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (token !== this.sessionToken) {
        return [];
      }
      const videoDevices: RawCameraDevice[] = devices
        .filter((device) => device.kind === 'videoinput')
        .map((device) => ({
          deviceId: device.deviceId,
          kind: device.kind,
          label: device.label,
        }));
      this._availableDevices.set(videoDevices);
      return videoDevices;
    } catch {
      return [];
    }
  }

  private assertActiveSession(token: number, streamToStop?: MediaStream): void {
    if (token !== this.sessionToken) {
      stopMediaTracks(streamToStop);
      throw new CameraStreamError('stream-failed', 'Camera startup was cancelled.');
    }
  }

  private readPreferredRearDeviceId(): string | null {
    try {
      const value = globalThis.localStorage?.getItem(PREFERRED_REAR_DEVICE_KEY);
      const trimmed = value?.trim() ?? '';
      return trimmed.length > 0 ? trimmed : null;
    } catch {
      return null;
    }
  }

  private writePreferredRearDeviceId(deviceId: string): void {
    try {
      globalThis.localStorage?.setItem(PREFERRED_REAR_DEVICE_KEY, deviceId);
    } catch {
      // Ignore storage quota / private browsing errors.
    }
  }
}
