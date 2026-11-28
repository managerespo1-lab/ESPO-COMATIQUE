import type { IScannerControls } from '@zxing/browser';

/**
 * Stops every live MediaStreamTrack on a stream without throwing
 * InvalidStateError when a track is already ended.
 */
export function safeStopMediaStream(
  stream: MediaStream | null | undefined
): void {
  if (!stream) return;
  try {
    for (const track of stream.getTracks()) {
      try {
        if (track.readyState !== 'ended') {
          track.stop();
        }
      } catch {
        // Ignore track stop errors
      }
    }
  } catch {
    // Ignore stream inspection errors
  }
}

/**
 * Safely stops @zxing/browser scanner controls and detaches the video element stream.
 *
 * `@zxing/browser` overrides `controls.stop()` on torch-capable cameras to call
 * `originalControls.stop()` (which stops the video tracks synchronously) and then
 * `await track.applyConstraints({ advanced: [{ torch: false }] })` — which rejects with
 * `DOMException: The associated Track is in an invalid state` because the track was
 * just stopped. Catching that returned promise prevents unhandled rejections.
 */
export function safeStopScanner(
  controls: IScannerControls | null | undefined,
  video?: HTMLVideoElement | null
): void {
  if (controls) {
    try {
      const result = controls.stop() as unknown;
      if (
        result !== null &&
        typeof result === 'object' &&
        typeof (result as Promise<unknown>).catch === 'function'
      ) {
        (result as Promise<unknown>).catch(() => {
          // Ignore InvalidStateError from @zxing/browser torch teardown on stopped tracks
        });
      }
    } catch {
      // Ignore synchronous stop errors
    }
  }

  if (video && video.srcObject) {
    safeStopMediaStream(video.srcObject as MediaStream);
    try {
      video.srcObject = null;
    } catch {
      // Ignore
    }
  }
}

/**
 * Resolves the active camera deviceId without mutating React state inside effects.
 */
export function pickPreferredVideoDevice(
  videoDevices: MediaDeviceInfo[],
  explicitDeviceId: string
): string {
  if (
    explicitDeviceId &&
    videoDevices.some((d) => d.deviceId === explicitDeviceId)
  ) {
    return explicitDeviceId;
  }
  return (
    videoDevices.find((d) => /back|rear|environnement/i.test(d.label))
      ?.deviceId ||
    videoDevices[0]?.deviceId ||
    ''
  );
}
