import { downsampleAudioPeaks } from './canvasMath';

export interface AudioLibraryItem {
  id: string;
  name: string;
  category: 'sfx' | 'music';
  durationSec: number;
}

export const AUDIO_LIBRARY_ITEMS: AudioLibraryItem[] = [
  { id: 'boing', name: 'Cartoon Boing', category: 'sfx', durationSec: 0.7 },
  { id: 'pop', name: 'Bubble Pop', category: 'sfx', durationSec: 0.25 },
  { id: 'whoosh', name: 'Action Whoosh', category: 'sfx', durationSec: 0.45 },
  { id: 'impact', name: 'Heavy Impact', category: 'sfx', durationSec: 0.5 },
  { id: 'laser', name: 'Laser Zap', category: 'sfx', durationSec: 0.4 },
  { id: 'chime', name: 'Magic Chime', category: 'sfx', durationSec: 1.0 },
  { id: 'jump', name: '8-Bit Jump', category: 'sfx', durationSec: 0.35 },
  { id: 'footstep', name: 'Footstep Thud', category: 'sfx', durationSec: 0.25 },
  { id: 'beat', name: '120 BPM Drum Beat', category: 'music', durationSec: 2.0 },
  { id: 'lofi', name: 'Lo-Fi Synth Chord', category: 'music', durationSec: 2.5 },
];

export type VoiceMakerStyle = 'narrator' | 'chipmunk' | 'deep' | 'robot' | 'alien';

/**
 * Formats seconds into `m:ss.mmm` (e.g. `0:00.033`) matching frame-accurate timeline timecodes.
 */
export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  const adjustedSecs = ms === 1000 ? secs + 1 : secs;
  const adjustedMs = ms === 1000 ? 0 : ms;
  return `${mins}:${String(adjustedSecs).padStart(2, '0')}.${String(adjustedMs).padStart(3, '0')}`;
}

/**
 * Formats ruler labels into `mm:ss` (e.g. `00:00`, `00:01`).
 */
export function formatRulerTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Encodes mono Float32 PCM samples into a standard 16-bit WAV Blob.
 */
export function encodeMonoPcmToWavBlob(samples: Float32Array, sampleRate = 44100): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Synthesizes crisp, zero-dependency PCM audio samples for built-in library SFX & loops.
 */
export function generateLibrarySamples(
  presetId: string,
  sampleRate = 44100
): { samples: Float32Array; durationSec: number } {
  const item = AUDIO_LIBRARY_ITEMS.find((i) => i.id === presetId) || AUDIO_LIBRARY_ITEMS[0];
  const totalSamples = Math.floor(item.durationSec * sampleRate);
  const out = new Float32Array(totalSamples);

  let phase = 0;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const progress = t / item.durationSec;
    let val = 0;

    if (presetId === 'boing') {
      const freq = 180 + Math.sin(t * 28) * 90 + progress * 240;
      phase += (2 * Math.PI * freq) / sampleRate;
      val = Math.sin(phase) * Math.exp(-progress * 3.2) * 0.85;
    } else if (presetId === 'pop') {
      const freq = 320 + progress * 720;
      phase += (2 * Math.PI * freq) / sampleRate;
      val = Math.sin(phase) * Math.exp(-progress * 9) * 0.9;
    } else if (presetId === 'whoosh') {
      const env = Math.sin(progress * Math.PI);
      const noise = Math.sin(i * 12.9898) * 43758.5453;
      const rand = (noise - Math.floor(noise)) * 2 - 1;
      const sweep = Math.sin(2 * Math.PI * (140 + progress * 260) * t) * 0.25;
      val = (rand * 0.55 + sweep) * env * 0.75;
    } else if (presetId === 'impact') {
      const freq = 135 * Math.exp(-progress * 6) + 42;
      phase += (2 * Math.PI * freq) / sampleRate;
      const noise = Math.sin(i * 78.233) * 43758.5453;
      const rand = ((noise - Math.floor(noise)) * 2 - 1) * Math.exp(-progress * 10);
      val = (Math.sin(phase) * 0.8 + rand * 0.5) * Math.exp(-progress * 4.5);
    } else if (presetId === 'laser') {
      const freq = 1200 * Math.exp(-progress * 4.2) + 180;
      phase += (2 * Math.PI * freq) / sampleRate;
      val = (Math.sin(phase) + 0.3 * Math.sin(phase * 2)) * (1 - progress) * 0.7;
    } else if (presetId === 'chime') {
      const env = Math.exp(-progress * 3.5);
      val =
        (Math.sin(2 * Math.PI * 523.25 * t) * 0.4 +
          Math.sin(2 * Math.PI * 659.25 * t) * 0.35 +
          Math.sin(2 * Math.PI * 783.99 * t) * 0.3 +
          Math.sin(2 * Math.PI * 1046.5 * t) * 0.25) *
        env *
        0.7;
    } else if (presetId === 'jump') {
      const freq = 260 + progress * 540;
      phase += (2 * Math.PI * freq) / sampleRate;
      val = (Math.sin(phase) >= 0 ? 0.55 : -0.55) * (1 - progress * 0.85);
    } else if (presetId === 'footstep') {
      const freq = 95 * Math.exp(-progress * 8) + 45;
      phase += (2 * Math.PI * freq) / sampleRate;
      val = Math.sin(phase) * Math.exp(-progress * 7) * 0.9;
    } else if (presetId === 'beat') {
      const beatPos = (t * 2) % 1; // 120 BPM
      const kick = Math.sin(2 * Math.PI * (120 * Math.exp(-beatPos * 12) + 45) * beatPos) * Math.exp(-beatPos * 8);
      const hatPos = (t * 4) % 1;
      const noise = Math.sin(i * 91.13) * 43758.5453;
      const hat = ((noise - Math.floor(noise)) * 2 - 1) * Math.exp(-hatPos * 22) * 0.28;
      val = (kick * 0.75 + hat) * 0.85;
    } else {
      // Lo-Fi Synth Chord
      const env = Math.sin(Math.min(1, progress * 6) * (Math.PI / 2)) * (1 - Math.pow(progress, 2));
      val =
        (Math.sin(2 * Math.PI * 220 * t) * 0.35 +
          Math.sin(2 * Math.PI * 261.63 * t) * 0.3 +
          Math.sin(2 * Math.PI * 329.63 * t) * 0.25 +
          Math.sin(2 * Math.PI * 392.0 * t) * 0.2) *
        env *
        0.75;
    }

    out[i] = Math.max(-1, Math.min(1, val));
  }

  return { samples: out, durationSec: item.durationSec };
}

/**
 * Generates an expressive speech-cadence WAV clip for Voice Maker text input.
 * Each syllable/word modulates vowel formants and pitch contour cleanly offline.
 */
export function generateVoiceMakerSamples(
  text: string,
  style: VoiceMakerStyle,
  sampleRate = 44100
): { samples: Float32Array; durationSec: number } {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const safeWords = words.length > 0 ? words : ['Hey'];
  const durationSec = Math.min(8, Math.max(0.6, safeWords.length * 0.36));
  const totalSamples = Math.floor(durationSec * sampleRate);
  const out = new Float32Array(totalSamples);

  const baseFreq =
    style === 'chipmunk'
      ? 340
      : style === 'deep'
        ? 98
        : style === 'robot'
          ? 145
          : style === 'alien'
            ? 240
            : 185;

  let phase = 0;
  const wordDur = durationSec / safeWords.length;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const wordIdx = Math.min(safeWords.length - 1, Math.floor(t / wordDur));
    const localT = (t % wordDur) / wordDur;
    const word = safeWords[wordIdx];
    const charCode = word.charCodeAt(Math.floor(localT * word.length) % word.length) || 65;

    // Speech envelope per word with crisp syllable pauses
    const env = Math.sin(Math.min(1, localT) * Math.PI) * (localT < 0.86 ? 1 : 0.15);

    const pitchMod =
      style === 'robot'
        ? 1
        : style === 'alien'
          ? 1 + 0.35 * Math.sin(t * 24)
          : 1 + 0.14 * Math.sin(localT * Math.PI * 2 + wordIdx) + ((charCode % 7) - 3) * 0.02;

    const freq = baseFreq * pitchMod;
    phase += (2 * Math.PI * freq) / sampleRate;

    // Formant harmonics approximating vocal timbre
    const f1 = Math.sin(phase);
    const f2 = Math.sin(phase * 2.1 + (charCode % 5)) * 0.45;
    const f3 = Math.sin(phase * 3.4) * 0.2;
    const ring = style === 'robot' ? (Math.sin(2 * Math.PI * 55 * t) >= 0 ? 1 : 0.45) : 1;

    out[i] = Math.max(-1, Math.min(1, (f1 + f2 + f3) * env * ring * 0.55));
  }

  return { samples: out, durationSec };
}

export async function createAudioTrackFromSamples(
  samples: Float32Array,
  durationSec: number,
  sampleRate = 44100
): Promise<{ dataUrl: string; peaks: number[]; durationSec: number }> {
  const wavBlob = encodeMonoPcmToWavBlob(samples, sampleRate);
  const dataUrl = await blobToDataUrl(wavBlob);
  const peaks = downsampleAudioPeaks(samples, 96);
  return { dataUrl, peaks, durationSec };
}

export interface ClipSplitTiming {
  leftStartSec: number;
  leftDurationSec: number;
  rightStartSec: number;
  rightDurationSec: number;
  splitFraction: number;
}

/**
 * Computes frame-safe split timings for cutting an audio clip into two segments.
 */
export function computeClipSplitTiming(
  startTimeSec: number,
  durationSec: number,
  splitFraction: number
): ClipSplitTiming {
  const safeStart = Math.max(0, Number.isFinite(startTimeSec) ? startTimeSec : 0);
  const safeDur = Math.max(0.1, Number.isFinite(durationSec) ? durationSec : 0.5);
  const clampedFrac = Math.min(0.9, Math.max(0.1, Number.isFinite(splitFraction) ? splitFraction : 0.5));
  const leftDurationSec = Math.round(safeDur * clampedFrac * 1000) / 1000;
  const rightDurationSec = Math.max(0.05, Math.round((safeDur - leftDurationSec) * 1000) / 1000);
  return {
    leftStartSec: safeStart,
    leftDurationSec,
    rightStartSec: Math.round((safeStart + leftDurationSec) * 1000) / 1000,
    rightDurationSec,
    splitFraction: clampedFrac,
  };
}

/**
 * Splits a normalized waveform peak array proportionally and resamples both halves smoothly.
 */
export function splitAudioPeaks(peaks: number[], splitFraction: number): [number[], number[]] {
  const safePeaks = peaks.length > 0 ? peaks : Array(48).fill(0.2);
  const clampedFrac = Math.min(0.9, Math.max(0.1, splitFraction));
  const cutIdx = Math.max(1, Math.min(safePeaks.length - 1, Math.round(safePeaks.length * clampedFrac)));
  return [safePeaks.slice(0, cutIdx), safePeaks.slice(cutIdx)];
}

/**
 * Splits an AudioTrackData clip into two real playable WAV clips at `splitFraction` (0.1..0.9).
 */
export async function splitAudioClipData<
  T extends {
    id: string;
    name: string;
    startFrame: number;
    startTimeSec?: number;
    durationSec: number;
    dataUrl: string;
    waveformPeaks: number[];
  },
>(track: T, splitFraction: number, fps: number): Promise<[T, T]> {
  const safeFps = Math.max(1, fps);
  const origStartSec = track.startTimeSec ?? track.startFrame / safeFps;
  const timing = computeClipSplitTiming(origStartSec, track.durationSec, splitFraction);

  let leftDataUrl = track.dataUrl;
  let rightDataUrl = track.dataUrl;
  let [leftPeaks, rightPeaks] = splitAudioPeaks(track.waveformPeaks, timing.splitFraction);

  try {
    const response = await fetch(track.dataUrl);
    const arrayBuffer = await response.arrayBuffer();
    const ctx = new AudioContext();
    try {
      const decoded = await ctx.decodeAudioData(arrayBuffer);
      const sampleRate = decoded.sampleRate || 44100;
      const mono = decoded.getChannelData(0);
      const splitSample = Math.max(
        Math.min(mono.length - 1, Math.floor(sampleRate * 0.05)),
        Math.min(mono.length - 1, Math.round(mono.length * timing.splitFraction))
      );

      if (splitSample > 0 && splitSample < mono.length) {
        const leftSamples = mono.slice(0, splitSample);
        const rightSamples = mono.slice(splitSample);
        const leftRes = await createAudioTrackFromSamples(
          leftSamples,
          leftSamples.length / sampleRate,
          sampleRate
        );
        const rightRes = await createAudioTrackFromSamples(
          rightSamples,
          rightSamples.length / sampleRate,
          sampleRate
        );
        leftDataUrl = leftRes.dataUrl;
        leftPeaks = leftRes.peaks;
        rightDataUrl = rightRes.dataUrl;
        rightPeaks = rightRes.peaks;
      }
    } finally {
      await ctx.close();
    }
  } catch {
    // Fallback preserves timing & peak split if AudioContext decoding fails
  }

  const baseName = track.name.replace(/\s*\([12]\)$/, '');
  const leftClip: T = {
    ...track,
    name: `${baseName} (1)`,
    startTimeSec: timing.leftStartSec,
    startFrame: Math.round(timing.leftStartSec * safeFps),
    durationSec: timing.leftDurationSec,
    dataUrl: leftDataUrl,
    waveformPeaks: leftPeaks,
  };

  const rightClip: T = {
    ...track,
    id: `audio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${baseName} (2)`,
    startTimeSec: timing.rightStartSec,
    startFrame: Math.round(timing.rightStartSec * safeFps),
    durationSec: timing.rightDurationSec,
    dataUrl: rightDataUrl,
    waveformPeaks: rightPeaks,
  };

  return [leftClip, rightClip];
}

