import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import JSZip from 'jszip';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { ProjectFullData } from '../types/studio';
import { expandTimelineTicks } from './canvasMath';
import { compositeFrameToCanvas } from './compositor';

export interface ExportProgress {
  progress: number; // 0..1
  stage: string;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function sanitizeFilename(name: string): string {
  return (name || 'animate-x').replace(/[^a-zA-Z0-9_\-]+/g, '_').slice(0, 64);
}

/**
 * Exports a zero-watermark Transparent PNG Sequence as a ZIP file.
 */
export async function exportPngSequence(
  project: ProjectFullData,
  scale = 1,
  onProgress?: (p: ExportProgress) => void
): Promise<{ blob: Blob; filename: string }> {
  const { manifest, frames } = project;
  const outW = Math.max(64, Math.round(manifest.width * scale));
  const outH = Math.max(64, Math.round(manifest.height * scale));
  const fullCanvas = document.createElement('canvas');
  const scaledCanvas = document.createElement('canvas');
  scaledCanvas.width = outW;
  scaledCanvas.height = outH;
  const sCtx = scaledCanvas.getContext('2d')!;

  const zip = new JSZip();
  const baseName = sanitizeFilename(manifest.title);

  for (let i = 0; i < frames.length; i++) {
    onProgress?.({
      progress: i / frames.length,
      stage: `Rendering transparent frame ${i + 1} of ${frames.length}`,
    });
    await compositeFrameToCanvas(fullCanvas, frames[i], manifest, {
      includeBackground: false,
    });
    sCtx.clearRect(0, 0, outW, outH);
    sCtx.drawImage(fullCanvas, 0, 0, outW, outH);
    const pngBlob = await new Promise<Blob>((resolve) =>
      scaledCanvas.toBlob((b) => resolve(b!), 'image/png')
    );
    const padded = String(i + 1).padStart(4, '0');
    zip.file(`${baseName}_frame_${padded}.png`, pngBlob);
  }

  onProgress?.({ progress: 0.95, stage: 'Packing ZIP archive' });
  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, filename: `${baseName}_png_sequence.zip` };
}

/**
 * Exports a zero-watermark Animated GIF completely client-side using gifenc.
 */
export async function exportAnimatedGif(
  project: ProjectFullData,
  scale = 1,
  onProgress?: (p: ExportProgress) => void
): Promise<{ blob: Blob; filename: string }> {
  const { manifest, frames } = project;
  const outW = Math.max(64, Math.round(manifest.width * scale));
  const outH = Math.max(64, Math.round(manifest.height * scale));
  const fullCanvas = document.createElement('canvas');
  const scaledCanvas = document.createElement('canvas');
  scaledCanvas.width = outW;
  scaledCanvas.height = outH;
  const sCtx = scaledCanvas.getContext('2d')!;

  const gif = GIFEncoder();
  const frameDurationMs = Math.round(1000 / Math.max(1, manifest.fps));

  for (let i = 0; i < frames.length; i++) {
    onProgress?.({
      progress: i / frames.length,
      stage: `Encoding GIF frame ${i + 1} of ${frames.length}`,
    });
    await compositeFrameToCanvas(fullCanvas, frames[i], manifest, {
      includeBackground: true,
    });
    sCtx.clearRect(0, 0, outW, outH);
    sCtx.drawImage(fullCanvas, 0, 0, outW, outH);
    const imgData = sCtx.getImageData(0, 0, outW, outH).data;
    const palette = quantize(imgData, 256);
    const index = applyPalette(imgData, palette);
    const delay = Math.max(20, frameDurationMs * Math.max(1, frames[i].holdCount || 1));
    gif.writeFrame(index, outW, outH, { palette, delay });
  }

  gif.finish();
  const bytes = gif.bytes();
  const blob = new Blob([bytes.slice().buffer], { type: 'image/gif' });
  return { blob, filename: `${sanitizeFilename(manifest.title)}.gif` };
}

/**
 * Renders an offline AudioBuffer containing all active audio tracks aligned to the timeline.
 */
async function renderMixedAudioBuffer(
  project: ProjectFullData,
  totalDurationSec: number
): Promise<AudioBuffer | null> {
  const lanes = project.audioLanes || [];
  const activeTracks = project.audioTracks.filter((t) => {
    const lane = lanes[t.trackIndex ?? 0];
    if (lane?.muted) return false;
    const effectiveVol = t.volume * (lane ? lane.volume : 1);
    return !t.muted && effectiveVol > 0;
  });
  if (activeTracks.length === 0 || totalDurationSec <= 0) return null;

  const sampleRate = 48000;
  const totalSamples = Math.max(1, Math.ceil(totalDurationSec * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

  for (const track of activeTracks) {
    try {
      const lane = lanes[track.trackIndex ?? 0];
      const effectiveVol = track.volume * (lane ? lane.volume : 1);
      const resp = await fetch(track.dataUrl);
      const arr = await resp.arrayBuffer();
      const decoded = await offline.decodeAudioData(arr);
      const source = offline.createBufferSource();
      source.buffer = decoded;
      const gain = offline.createGain();
      gain.gain.value = effectiveVol;
      source.connect(gain);
      gain.connect(offline.destination);
      const startSec = Math.max(
        0,
        track.startTimeSec ?? track.startFrame / Math.max(1, project.manifest.fps)
      );
      source.start(startSec);
    } catch {
      // Skip unreadable track
    }
  }

  return offline.startRendering();
}

/**
 * Exports a zero-watermark MP4 video (with audio) using WebCodecs + mp4-muxer when available,
 * and seamlessly falls back to MediaRecorder WebM (with audio) when WebCodecs H.264 isn't supported.
 */
export async function exportVideoWithAudio(
  project: ProjectFullData,
  scale = 1,
  onProgress?: (p: ExportProgress) => void
): Promise<{ blob: Blob; filename: string; codecLabel: string }> {
  const { manifest, frames } = project;
  // H.264 requires even width/height
  const rawW = Math.max(64, Math.round(manifest.width * scale));
  const rawH = Math.max(64, Math.round(manifest.height * scale));
  const outW = rawW % 2 === 0 ? rawW : rawW - 1;
  const outH = rawH % 2 === 0 ? rawH : rawH - 1;

  const ticks = expandTimelineTicks(frames);
  const fps = Math.max(1, manifest.fps);
  const totalDurationSec = ticks.length / fps;
  const baseName = sanitizeFilename(manifest.title);

  // Pre-composite unique frames once
  const renderedFrames: HTMLCanvasElement[] = [];
  for (let i = 0; i < frames.length; i++) {
    onProgress?.({
      progress: (i / frames.length) * 0.35,
      stage: `Compositing frame ${i + 1} of ${frames.length}`,
    });
    const full = document.createElement('canvas');
    await compositeFrameToCanvas(full, frames[i], manifest, { includeBackground: true });
    const scaled = document.createElement('canvas');
    scaled.width = outW;
    scaled.height = outH;
    scaled.getContext('2d')!.drawImage(full, 0, 0, outW, outH);
    renderedFrames.push(scaled);
  }

  const mixedAudio = await renderMixedAudioBuffer(project, totalDurationSec);

  // Attempt WebCodecs H.264 + AAC MP4 path
  const canTryWebCodecs =
    typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

  if (canTryWebCodecs) {
    try {
      const videoConfig: VideoEncoderConfig = {
        codec: 'avc1.42001f',
        width: outW,
        height: outH,
        bitrate: 4_000_000,
        framerate: fps,
      };
      const support = await VideoEncoder.isConfigSupported(videoConfig);
      if (support.supported) {
        const hasAudioEncoder =
          mixedAudio !== null && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined';

        const muxer = new Muxer({
          target: new ArrayBufferTarget(),
          video: { codec: 'avc', width: outW, height: outH },
          audio: hasAudioEncoder
            ? { codec: 'aac', numberOfChannels: 2, sampleRate: mixedAudio!.sampleRate }
            : undefined,
          fastStart: 'in-memory',
        });

        const videoEncoder = new VideoEncoder({
          output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
          error: (e) => console.error('VideoEncoder error', e),
        });
        videoEncoder.configure(videoConfig);

        const frameDurationUs = Math.round(1_000_000 / fps);
        for (let t = 0; t < ticks.length; t++) {
          onProgress?.({
            progress: 0.35 + (t / ticks.length) * 0.5,
            stage: `Encoding MP4 frame ${t + 1} of ${ticks.length}`,
          });
          const frameCanvas = renderedFrames[ticks[t].frameIndex];
          const vf = new VideoFrame(frameCanvas, {
            timestamp: t * frameDurationUs,
            duration: frameDurationUs,
          });
          videoEncoder.encode(vf, { keyFrame: t % fps === 0 });
          vf.close();
        }
        await videoEncoder.flush();

        if (hasAudioEncoder && mixedAudio) {
          onProgress?.({ progress: 0.88, stage: 'Encoding AAC audio track' });
          const audioEncoder = new AudioEncoder({
            output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
            error: (e) => console.error('AudioEncoder error', e),
          });
          audioEncoder.configure({
            codec: 'mp4a.40.2',
            numberOfChannels: 2,
            sampleRate: mixedAudio.sampleRate,
            bitrate: 128_000,
          });

          const ch0 = mixedAudio.getChannelData(0);
          const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;
          const chunkFrames = 1024;
          for (let offset = 0; offset < mixedAudio.length; offset += chunkFrames) {
            const len = Math.min(chunkFrames, mixedAudio.length - offset);
            const planar = new Float32Array(len * 2);
            planar.set(ch0.subarray(offset, offset + len), 0);
            planar.set(ch1.subarray(offset, offset + len), len);
            const audioData = new AudioData({
              format: 'f32-planar',
              sampleRate: mixedAudio.sampleRate,
              numberOfFrames: len,
              numberOfChannels: 2,
              timestamp: Math.round((offset / mixedAudio.sampleRate) * 1_000_000),
              data: planar,
            });
            audioEncoder.encode(audioData);
            audioData.close();
          }
          await audioEncoder.flush();
        }

        muxer.finalize();
        const { buffer } = muxer.target;
        const blob = new Blob([buffer], { type: 'video/mp4' });
        return { blob, filename: `${baseName}.mp4`, codecLabel: 'MP4 (H.264)' };
      }
    } catch {
      // Fall through cleanly to MediaRecorder WebM fallback
    }
  }

  // Universal browser fallback: MediaRecorder WebM (with Audio)
  onProgress?.({ progress: 0.4, stage: 'Recording video stream' });
  const recCanvas = document.createElement('canvas');
  recCanvas.width = outW;
  recCanvas.height = outH;
  const rCtx = recCanvas.getContext('2d')!;
  rCtx.drawImage(renderedFrames[0], 0, 0);

  const canvasStream = recCanvas.captureStream(fps);
  let audioCtx: AudioContext | null = null;
  if (mixedAudio) {
    audioCtx = new AudioContext();
    const dest = audioCtx.createMediaStreamDestination();
    const src = audioCtx.createBufferSource();
    src.buffer = mixedAudio;
    src.connect(dest);
    dest.stream.getAudioTracks().forEach((tr) => canvasStream.addTrack(tr));
    src.start();
  }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';

  const recorder = new MediaRecorder(canvasStream, { mimeType, videoBitsPerSecond: 4_000_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
  });

  recorder.start();
  const tickMs = 1000 / fps;
  for (let t = 0; t < ticks.length; t++) {
    onProgress?.({
      progress: 0.4 + (t / ticks.length) * 0.55,
      stage: `Recording frame ${t + 1} of ${ticks.length}`,
    });
    rCtx.clearRect(0, 0, outW, outH);
    rCtx.drawImage(renderedFrames[ticks[t].frameIndex], 0, 0);
    await new Promise((r) => setTimeout(r, tickMs));
  }
  recorder.stop();
  const blob = await done;
  if (audioCtx) {
    await audioCtx.close().catch(() => {});
  }
  return { blob, filename: `${baseName}.webm`, codecLabel: 'WebM Video' };
}
