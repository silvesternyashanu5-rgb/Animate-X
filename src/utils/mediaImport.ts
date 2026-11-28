/**
 * Helpers for importing photos, camera snapshots, and video frames when creating projects.
 */

export type VideoFitMode = 'cover' | 'contain';

export function computeVideoSampleTimestamps(
  durationSec: number,
  fps: number,
  maxFrames = 24,
  startSec = 0,
  endSec?: number
): number[] {
  const safeDuration = Math.max(0.1, Number.isFinite(durationSec) ? durationSec : 1);
  const safeStart = Math.max(0, Math.min(safeDuration - 0.05, Number.isFinite(startSec) ? startSec : 0));
  const safeEnd =
    endSec !== undefined && Number.isFinite(endSec)
      ? Math.max(safeStart + 0.05, Math.min(safeDuration, endSec))
      : safeDuration;
  const span = Math.max(0.05, safeEnd - safeStart);
  const safeFps = Math.max(1, Math.min(60, Math.round(fps)));
  const cap = Math.max(1, Math.round(maxFrames));

  const idealCount = Math.max(1, Math.round(span * safeFps));
  const count = Math.min(cap, idealCount);
  if (count === 1) return [Math.round(safeStart * 1000) / 1000];

  const step = span / count;
  const times: number[] = [];
  for (let i = 0; i < count; i++) {
    times.push(Math.min(safeEnd - 0.01, Math.round((safeStart + i * step) * 1000) / 1000));
  }
  return times;
}

export async function readImageFileAsDataUrl(file: File, maxEdge = 1600): Promise<string> {
  const rawUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = rawUrl;
    });

    const scale = Math.min(1, maxEdge / Math.max(img.width, img.height, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(rawUrl);
  }
}

export interface LoadedVideoMetadata {
  objectUrl: string;
  durationSec: number;
  videoWidth: number;
  videoHeight: number;
}

export function loadVideoMetadata(file: File): Promise<LoadedVideoMetadata> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  return new Promise((resolve, reject) => {
    const onReady = () => {
      cleanup();
      resolve({
        objectUrl,
        durationSec: Math.max(0.2, Number.isFinite(video.duration) ? video.duration : 2),
        videoWidth: video.videoWidth || 1280,
        videoHeight: video.videoHeight || 720,
      });
    };
    const onError = () => {
      cleanup();
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not load this video file. Try MP4 or WebM.'));
    };
    const cleanup = () => {
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('loadeddata', onReady);
    video.addEventListener('error', onError);
  });
}

export async function extractFramesFromLoadedVideo(params: {
  objectUrl: string;
  startSec: number;
  endSec: number;
  fps: number;
  targetWidth: number;
  targetHeight: number;
  frameCount: number;
  fitMode: VideoFitMode;
  onProgress?: (current: number, total: number) => void;
}): Promise<string[]> {
  const {
    objectUrl,
    startSec,
    endSec,
    fps,
    targetWidth,
    targetHeight,
    frameCount,
    fitMode,
    onProgress,
  } = params;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  await new Promise<void>((resolve, reject) => {
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Could not read video stream.'));
    };
    const cleanup = () => {
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('loadeddata', onReady);
    video.addEventListener('error', onError);
  });

  const times = computeVideoSampleTimestamps(
    video.duration || endSec,
    fps,
    frameCount,
    startSec,
    endSec
  );
  // If user requested explicit frame count smaller/larger within span, spread evenly across [startSec, endSec]
  const safeCount = Math.max(1, Math.min(36, Math.round(frameCount)));
  const span = Math.max(0.05, endSec - startSec);
  const sampleTimes =
    safeCount > times.length
      ? Array.from({ length: safeCount }, (_, i) =>
          Math.min(endSec - 0.01, Math.round((startSec + (i / safeCount) * span) * 1000) / 1000)
        )
      : times.slice(0, safeCount);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetWidth;
  outCanvas.height = targetHeight;
  const ctx = outCanvas.getContext('2d')!;

  const frames: string[] = [];
  for (let i = 0; i < sampleTimes.length; i++) {
    const t = sampleTimes[i];
    await new Promise<void>((resolve) => {
      const onSeeked = () => {
        video.removeEventListener('seeked', onSeeked);
        resolve();
      };
      video.addEventListener('seeked', onSeeked);
      video.currentTime = t;
      if (Math.abs(video.currentTime - t) < 0.005 && video.readyState >= 2) {
        setTimeout(() => {
          video.removeEventListener('seeked', onSeeked);
          resolve();
        }, 30);
      }
    });

    const vw = video.videoWidth || targetWidth;
    const vh = video.videoHeight || targetHeight;
    const scale =
      fitMode === 'contain'
        ? Math.min(targetWidth / vw, targetHeight / vh)
        : Math.max(targetWidth / vw, targetHeight / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(video, (targetWidth - dw) / 2, (targetHeight - dh) / 2, dw, dh);
    frames.push(outCanvas.toDataURL('image/jpeg', 0.84));
    onProgress?.(i + 1, sampleTimes.length);
  }

  return frames;
}
