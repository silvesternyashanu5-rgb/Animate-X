import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canvasToScreen,
  clampDimension,
  clampFps,
  computePolygonBounds,
  computeTwoFingerTransform,
  downsampleAudioPeaks,
  expandTimelineTicks,
  floodFillBuffer,
  getFrameAtTick,
  hexToRgba,
  isPointInPolygon,
  screenToCanvas,
  stabilizePoint,
} from './canvasMath';

test('screenToCanvas and canvasToScreen roundtrip with pan, zoom, and rotation', () => {
  const viewport = { left: 100, top: 50, width: 800, height: 600 };
  const canvasSize = { width: 1280, height: 720 };
  const transform = { x: 45, y: -30, scale: 1.75, rotation: Math.PI / 5 };
  const originalScreen = { x: 540, y: 310 };

  const canvasPt = screenToCanvas(originalScreen, viewport, canvasSize, transform);
  const backToScreen = canvasToScreen(canvasPt, viewport, canvasSize, transform);

  assert.ok(Math.abs(backToScreen.x - originalScreen.x) < 1e-6);
  assert.ok(Math.abs(backToScreen.y - originalScreen.y) < 1e-6);
});

test('computeTwoFingerTransform scales 2x and rotates 90 degrees accurately', () => {
  const viewportCenter = { x: 500, y: 400 };
  const startTransform = { x: 0, y: 0, scale: 1, rotation: 0 };

  // Start fingers horizontally around center (450,400) and (550,400) -> dist 100
  // End fingers vertically around center (500,300) and (500,500) -> dist 200, rot +90deg
  const next = computeTwoFingerTransform(
    { x: 450, y: 400 },
    { x: 550, y: 400 },
    { x: 500, y: 300 },
    { x: 500, y: 500 },
    viewportCenter,
    startTransform
  );

  assert.ok(Math.abs(next.scale - 2) < 1e-6);
  assert.ok(Math.abs(next.rotation - Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(next.x) < 1e-6);
  assert.ok(Math.abs(next.y) < 1e-6);
});

test('expandTimelineTicks and getFrameAtTick honor holdCount durations', () => {
  const frames = [
    { id: 'f1', holdCount: 3 },
    { id: 'f2', holdCount: 1 },
    { id: 'f3', holdCount: 2 },
  ];
  const ticks = expandTimelineTicks(frames);
  assert.equal(ticks.length, 6);
  assert.equal(getFrameAtTick(frames, 0), 0);
  assert.equal(getFrameAtTick(frames, 2), 0);
  assert.equal(getFrameAtTick(frames, 3), 1);
  assert.equal(getFrameAtTick(frames, 4), 2);
  assert.equal(getFrameAtTick(frames, 5), 2);
  assert.equal(getFrameAtTick(frames, 6), 0); // wraps
});

test('floodFillBuffer fills bounded interior without bleeding past solid ink border', () => {
  // 5x5 transparent buffer with a solid black 1px border around a 3x3 interior
  const w = 5;
  const h = 5;
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const isBorder = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      if (isBorder) {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 255;
      } else {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
      }
    }
  }

  const changed = floodFillBuffer(buf, w, h, 2, 2, hexToRgba('#FF5A36'), 15);
  assert.equal(changed, true);

  // Interior (2,2) must be filled
  const center = (2 * w + 2) * 4;
  assert.equal(buf[center], 255);
  assert.equal(buf[center + 1], 90);
  assert.equal(buf[center + 2], 54);
  assert.equal(buf[center + 3], 255);

  // Border (0,0) must stay black
  assert.equal(buf[0], 0);
  assert.equal(buf[1], 0);
  assert.equal(buf[2], 0);
  assert.equal(buf[3], 255);
});

test('downsampleAudioPeaks, stabilizePoint, and polygon helpers work accurately', () => {
  const peaks = downsampleAudioPeaks([0.1, -0.8, 0.2, 0.4, -0.5, 0.3], 3);
  assert.deepEqual(peaks, [0.8, 0.4, 0.5]);

  const stabilized = stabilizePoint({ x: 0, y: 0 }, { x: 100, y: 100 }, 0.5);
  assert.ok(stabilized.x > 0 && stabilized.x < 100);

  const square = [
    { x: 10, y: 10 },
    { x: 50, y: 10 },
    { x: 50, y: 40 },
    { x: 10, y: 40 },
  ];
  assert.equal(isPointInPolygon({ x: 25, y: 25 }, square), true);
  assert.equal(isPointInPolygon({ x: 5, y: 25 }, square), false);
  assert.deepEqual(computePolygonBounds(square), { x: 10, y: 10, width: 40, height: 30 });

  assert.equal(clampFps(120), 60);
  assert.equal(clampFps(0), 1);
  assert.equal(clampDimension(5000), 3840);
});
