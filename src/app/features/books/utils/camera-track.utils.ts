import type { ActiveCameraTrackSettings } from '../services/camera-stream.service';

export function readActiveTrackSettings(stream: MediaStream): ActiveCameraTrackSettings {
  const settings = stream.getVideoTracks()[0]?.getSettings?.();
  return {
    deviceId: settings?.deviceId ?? null,
    facingMode: settings?.facingMode ?? null,
    width: settings?.width ?? null,
    height: settings?.height ?? null,
  };
}
