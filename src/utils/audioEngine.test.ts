import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeClipSplitTiming,
  encodeMonoPcmToWavBlob,
  formatRulerTime,
  formatTimecode,
  generateLibrarySamples,
  generateVoiceMakerSamples,
  splitAudioPeaks,
} from './audioEngine';

test('formatTimecode and formatRulerTime format frame-accurate timestamps', () => {
  assert.equal(formatTimecode(0), '0:00.000');
  assert.equal(formatTimecode(0.033), '0:00.033');
  assert.equal(formatTimecode(65.5), '1:05.500');
  assert.equal(formatRulerTime(0), '00:00');
  assert.equal(formatRulerTime(1), '00:01');
  assert.equal(formatRulerTime(72.9), '01:12');
});

test('generateLibrarySamples and encodeMonoPcmToWavBlob produce valid WAV headers', async () => {
  const { samples, durationSec } = generateLibrarySamples('boing', 44100);
  assert.equal(durationSec, 0.7);
  assert.equal(samples.length, Math.floor(0.7 * 44100));

  const wavBlob = encodeMonoPcmToWavBlob(samples, 44100);
  assert.equal(wavBlob.type, 'audio/wav');
  assert.equal(wavBlob.size, 44 + samples.length * 2);

  const headerBytes = new Uint8Array(await wavBlob.slice(0, 12).arrayBuffer());
  const riff = String.fromCharCode(...headerBytes.slice(0, 4));
  const wave = String.fromCharCode(...headerBytes.slice(8, 12));
  assert.equal(riff, 'RIFF');
  assert.equal(wave, 'WAVE');
});

test('generateVoiceMakerSamples scales duration by word count and stays bounded', () => {
  const shortClip = generateVoiceMakerSamples('Hello', 'narrator', 44100);
  const longerClip = generateVoiceMakerSamples(
    'Hello world animate x studio',
    'robot',
    44100
  );
  assert.ok(shortClip.durationSec >= 0.6);
  assert.ok(longerClip.durationSec > shortClip.durationSec);
  assert.ok(longerClip.samples.some((s) => Math.abs(s) > 0.05));
});

test('computeClipSplitTiming and splitAudioPeaks split audio in half or custom ratios', () => {
  const half = computeClipSplitTiming(1.0, 2.0, 0.5);
  assert.equal(half.leftStartSec, 1.0);
  assert.equal(half.leftDurationSec, 1.0);
  assert.equal(half.rightStartSec, 2.0);
  assert.equal(half.rightDurationSec, 1.0);

  const custom = computeClipSplitTiming(0.5, 4.0, 0.25);
  assert.equal(custom.leftDurationSec, 1.0);
  assert.equal(custom.rightStartSec, 1.5);
  assert.equal(custom.rightDurationSec, 3.0);

  const [leftPeaks, rightPeaks] = splitAudioPeaks([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8], 0.5);
  assert.equal(leftPeaks.length, 4);
  assert.equal(rightPeaks.length, 4);
});
