import test from 'node:test';
import assert from 'node:assert/strict';
import { computeVideoSampleTimestamps } from './mediaImport';

test('computeVideoSampleTimestamps respects fps, trim bounds, and maxFrames cap', () => {
  const shortTimes = computeVideoSampleTimestamps(1.0, 12, 24);
  assert.equal(shortTimes.length, 12);
  assert.equal(shortTimes[0], 0);
  assert.ok(shortTimes[shortTimes.length - 1] < 1.0);

  const longTimes = computeVideoSampleTimestamps(10.0, 24, 24);
  assert.equal(longTimes.length, 24);
  assert.ok(longTimes[1] > longTimes[0]);

  const trimmed = computeVideoSampleTimestamps(10.0, 12, 24, 2.0, 3.0);
  assert.equal(trimmed.length, 12);
  assert.ok(trimmed[0] >= 2.0 && trimmed[trimmed.length - 1] < 3.0);
});
