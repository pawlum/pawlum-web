import type {
  ActiveCameraTrackSettings,
  StartCameraStreamOptions,
} from '../services/camera-stream.service';
import {
  classifyCameraFacing,
  filterAndNormalizeCameras,
  isAuxiliaryCameraLabel,
  pickPrimaryDeviceId,
  type RawCameraDevice,
} from './camera-selection.utils';

export type CameraStreamErrorCode = 'unavailable' | 'stream-failed';

export class CameraStreamError extends Error {
  constructor(
    readonly code: CameraStreamErrorCode,
    message: string,
    cause?: unknown
  ) {
    super(message, { cause });
    this.name = 'CameraStreamError';
  }
}

function isPermissionError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('name' in error)) {
    return false;
  }
  const name = (error as { name?: unknown }).name;
  return name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError';
}

export function stopMediaTracks(stream: MediaStream | null | undefined): void {
  if (!stream) {
    return;
  }
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

interface CameraOpenContext {
  readPreferredRearDeviceId(): string | null;
  tryGetUserMediaWithTimeout(
    constraints: MediaStreamConstraints,
    token: number
  ): Promise<MediaStream>;
  refreshAvailableDevices(token: number): Promise<RawCameraDevice[]>;
  assertActiveSession(token: number, stream?: MediaStream): void;
}

export async function openByFacingMode(
  ctx: CameraOpenContext,
  facingMode: 'environment' | 'user',
  devices: readonly RawCameraDevice[],
  token: number
): Promise<MediaStream> {
  const targetFacing = facingMode === 'environment' ? 'rear' : 'front';
  const preferredId = facingMode === 'environment' ? ctx.readPreferredRearDeviceId() : null;

  const rankedIds = buildRankedDeviceCandidateIds(devices, targetFacing, preferredId);
  let lastError: unknown;

  for (const deviceId of rankedIds) {
    try {
      return await ctx.tryGetUserMediaWithTimeout(
        { video: { deviceId: { exact: deviceId } }, audio: false },
        token
      );
    } catch (error) {
      if (isPermissionError(error)) {
        throw error;
      }
      lastError = error;
    }
  }

  for (const constraints of [
    { video: { facingMode: { exact: facingMode } }, audio: false },
    { video: { facingMode }, audio: false },
  ] satisfies MediaStreamConstraints[]) {
    try {
      return await ctx.tryGetUserMediaWithTimeout(constraints, token);
    } catch (error) {
      if (isPermissionError(error)) {
        throw error;
      }
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new CameraStreamError('stream-failed', `Unable to open ${facingMode} camera.`, lastError);
}

export async function openAutoRearStream(
  ctx: CameraOpenContext,
  initialDevices: readonly RawCameraDevice[],
  token: number
): Promise<{ stream: MediaStream; attemptedRear: boolean }> {
  const preferredRearId = ctx.readPreferredRearDeviceId();
  const rankedRearIds = buildRankedDeviceCandidateIds(initialDevices, 'rear', preferredRearId);
  let lastError: unknown;

  // Steps 1 & 2: Try remembered preferredRearDeviceId first, then ranked Camera2 rear sensors.
  for (const rearId of rankedRearIds) {
    try {
      const stream = await ctx.tryGetUserMediaWithTimeout(
        { video: { deviceId: { exact: rearId } }, audio: false },
        token
      );
      return { stream, attemptedRear: true };
    } catch (error) {
      if (isPermissionError(error)) {
        throw error;
      }
      lastError = error;
    }
  }

  // Step 3a: First-time visit (or all known rear IDs failed) -> try ideal environment.
  try {
    const stream = await ctx.tryGetUserMediaWithTimeout(
      { video: { facingMode: { ideal: 'environment' } }, audio: false },
      token
    );
    return { stream, attemptedRear: true };
  } catch (error) {
    if (isPermissionError(error)) {
      throw error;
    }
    lastError = error;
  }

  // Step 3b: Unlock device labels via front camera, then immediately switch to camera 0 rear.
  try {
    const userStream = await ctx.tryGetUserMediaWithTimeout(
      { video: { facingMode: 'user' }, audio: false },
      token
    );
    const unlockedDevices = await ctx.refreshAvailableDevices(token);
    ctx.assertActiveSession(token, userStream);

    const discoveredRearId = pickPrimaryDeviceId(unlockedDevices, 'environment', preferredRearId);
    if (discoveredRearId) {
      stopMediaTracks(userStream);
      try {
        const rearStream = await ctx.tryGetUserMediaWithTimeout(
          { video: { deviceId: { exact: discoveredRearId } }, audio: false },
          token
        );
        return { stream: rearStream, attemptedRear: true };
      } catch (rearError) {
        if (isPermissionError(rearError)) {
          throw rearError;
        }
        lastError = rearError;
      }
    } else {
      return { stream: userStream, attemptedRear: false };
    }
  } catch (error) {
    if (isPermissionError(error)) {
      throw error;
    }
    lastError = error;
  }

  // Step 3c: Final fallback to any available video stream.
  try {
    const stream = await ctx.tryGetUserMediaWithTimeout({ video: true, audio: false }, token);
    return { stream, attemptedRear: false };
  } catch (error) {
    if (isPermissionError(error)) {
      throw error;
    }
    lastError = error;
  }

  throw lastError instanceof Error
    ? lastError
    : new CameraStreamError('stream-failed', 'Unable to start any camera stream.', lastError);
}

function buildRankedDeviceCandidateIds(
  devices: readonly RawCameraDevice[],
  facing: 'rear' | 'front',
  preferredId: string | null
): string[] {
  const ids: string[] = [];

  if (preferredId) {
    const preferredDevice = devices.find(
      (device) =>
        device.kind === 'videoinput' &&
        device.deviceId.trim() === preferredId &&
        !isAuxiliaryCameraLabel(device.label)
    );
    if (preferredDevice) {
      ids.push(preferredDevice.deviceId.trim());
    }
  }

  const ranked = filterAndNormalizeCameras(devices).filter((camera) => camera.facing === facing);
  for (const camera of ranked) {
    if (!ids.includes(camera.id)) {
      ids.push(camera.id);
    }
  }

  return ids;
}

export function shouldPersistRearDevice(
  settings: ActiveCameraTrackSettings,
  devices: readonly RawCameraDevice[],
  options: StartCameraStreamOptions | undefined,
  attemptedRear: boolean
): boolean {
  if (!settings.deviceId) {
    return false;
  }
  if (options?.facingMode === 'user' || settings.facingMode === 'user') {
    return false;
  }

  const matchedDevice = devices.find((device) => device.deviceId === settings.deviceId);
  const labelFacing = matchedDevice ? classifyCameraFacing(matchedDevice.label) : 'unknown';

  if (labelFacing === 'front') {
    return false;
  }

  return (
    settings.facingMode === 'environment' ||
    labelFacing === 'rear' ||
    options?.facingMode === 'environment' ||
    attemptedRear
  );
}
