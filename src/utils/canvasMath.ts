import type { FrameData, Point2D, ViewportTransform } from '../types/studio';

/**
 * Converts screen client coordinates into document canvas coordinates,
 * inverting pan, zoom, and canvas rotation around the viewport center.
 */
export function screenToCanvas(
  screenPt: Point2D,
  viewportRect: { left: number; top: number; width: number; height: number },
  canvasSize: { width: number; height: number },
  transform: ViewportTransform
): Point2D {
  const cx = viewportRect.left + viewportRect.width / 2 + transform.x;
  const cy = viewportRect.top + viewportRect.height / 2 + transform.y;

  const dx = screenPt.x - cx;
  const dy = screenPt.y - cy;

  const cos = Math.cos(-transform.rotation);
  const sin = Math.sin(-transform.rotation);

  const rx = (dx * cos - dy * sin) / transform.scale;
  const ry = (dx * sin + dy * cos) / transform.scale;

  return {
    x: rx + canvasSize.width / 2,
    y: ry + canvasSize.height / 2,
    t: screenPt.t,
  };
}

/**
 * Converts document canvas coordinates back to viewport-relative CSS pixel coordinates.
 */
export function canvasToScreen(
  canvasPt: Point2D,
  viewportRect: { left: number; top: number; width: number; height: number },
  canvasSize: { width: number; height: number },
  transform: ViewportTransform
): Point2D {
  const lx = (canvasPt.x - canvasSize.width / 2) * transform.scale;
  const ly = (canvasPt.y - canvasSize.height / 2) * transform.scale;

  const cos = Math.cos(transform.rotation);
  const sin = Math.sin(transform.rotation);

  const rx = lx * cos - ly * sin;
  const ry = lx * sin + ly * cos;

  return {
    x: viewportRect.left + viewportRect.width / 2 + transform.x + rx,
    y: viewportRect.top + viewportRect.height / 2 + transform.y + ry,
  };
}

/**
 * Computes updated pan, zoom, and rotation transform from two-finger gesture endpoints.
 */
export function computeTwoFingerTransform(
  p1Start: Point2D,
  p2Start: Point2D,
  p1Now: Point2D,
  p2Now: Point2D,
  viewportCenter: { x: number; y: number },
  startTransform: ViewportTransform,
  minScale = 0.2,
  maxScale = 8
): ViewportTransform {
  const startMidX = (p1Start.x + p2Start.x) / 2;
  const startMidY = (p1Start.y + p2Start.y) / 2;
  const nowMidX = (p1Now.x + p2Now.x) / 2;
  const nowMidY = (p1Now.y + p2Now.y) / 2;

  const startDist = Math.max(4, Math.hypot(p2Start.x - p1Start.x, p2Start.y - p1Start.y));
  const nowDist = Math.max(4, Math.hypot(p2Now.x - p1Now.x, p2Now.y - p1Now.y));

  const scaleRatio = nowDist / startDist;
  const nextScale = Math.min(maxScale, Math.max(minScale, startTransform.scale * scaleRatio));
  const effectiveRatio = nextScale / startTransform.scale;

  const startAngle = Math.atan2(p2Start.y - p1Start.y, p2Start.x - p1Start.x);
  const nowAngle = Math.atan2(p2Now.y - p1Now.y, p2Now.x - p1Now.x);
  const deltaAngle = nowAngle - startAngle;

  const startCenterX = viewportCenter.x + startTransform.x;
  const startCenterY = viewportCenter.y + startTransform.y;

  // Offset from canvas center to initial gesture midpoint
  const relX = startMidX - startCenterX;
  const relY = startMidY - startCenterY;

  const cos = Math.cos(deltaAngle);
  const sin = Math.sin(deltaAngle);

  const rotatedScaledX = (relX * cos - relY * sin) * effectiveRatio;
  const rotatedScaledY = (relX * sin + relY * cos) * effectiveRatio;

  const nextCenterX = nowMidX - rotatedScaledX;
  const nextCenterY = nowMidY - rotatedScaledY;

  return {
    x: nextCenterX - viewportCenter.x,
    y: nextCenterY - viewportCenter.y,
    scale: nextScale,
    rotation: startTransform.rotation + deltaAngle,
  };
}

/**
 * Exponential smoothing filter for pointer stabilization.
 */
export function stabilizePoint(
  prev: Point2D,
  next: Point2D,
  stabilization: number
): Point2D {
  const s = Math.min(0.92, Math.max(0, stabilization));
  const alpha = 1 - s * 0.85;
  return {
    x: prev.x + (next.x - prev.x) * alpha,
    y: prev.y + (next.y - prev.y) * alpha,
    t: next.t,
  };
}

export interface TimelineTick {
  frameIndex: number;
  frameId: string;
  holdSubIndex: number;
  holdTotal: number;
}

/**
 * Expands logical frames with `holdCount` into sequential playback ticks.
 */
export function expandTimelineTicks(frames: Pick<FrameData, 'id' | 'holdCount'>[]): TimelineTick[] {
  const ticks: TimelineTick[] = [];
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    const hold = Math.max(1, Math.min(12, Math.round(frame.holdCount || 1)));
    for (let h = 0; h < hold; h++) {
      ticks.push({
        frameIndex: i,
        frameId: frame.id,
        holdSubIndex: h,
        holdTotal: hold,
      });
    }
  }
  return ticks;
}

export function getFrameAtTick(
  frames: Pick<FrameData, 'id' | 'holdCount'>[],
  tickIndex: number
): number {
  const ticks = expandTimelineTicks(frames);
  if (ticks.length === 0) return 0;
  const wrapped = ((tickIndex % ticks.length) + ticks.length) % ticks.length;
  return ticks[wrapped].frameIndex;
}

/**
 * Scanline flood-fill on RGBA pixel buffer with color tolerance (0..255)
 * plus a 1px anti-alias gap seal pass to prevent white halo edges.
 */
export function floodFillBuffer(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  fillRgba: [number, number, number, number],
  tolerance: number
): boolean {
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sx >= width || sy < 0 || sy >= height) return false;

  const startIdx = (sy * width + sx) * 4;
  const sr = data[startIdx];
  const sg = data[startIdx + 1];
  const sb = data[startIdx + 2];
  const sa = data[startIdx + 3];

  const [fr, fg, fb, fa] = fillRgba;
  if (
    Math.abs(sr - fr) <= 2 &&
    Math.abs(sg - fg) <= 2 &&
    Math.abs(sb - fb) <= 2 &&
    Math.abs(sa - fa) <= 2
  ) {
    return false;
  }

  const maxDist = tolerance * 1.65;
  const visited = new Uint8Array(width * height);
  const filledPixels: number[] = [];

  const matchesTarget = (pixelIdx: number): boolean => {
    const i = pixelIdx * 4;
    const dr = Math.abs(data[i] - sr);
    const dg = Math.abs(data[i + 1] - sg);
    const db = Math.abs(data[i + 2] - sb);
    const da = Math.abs(data[i + 3] - sa);
    return Math.max(dr, dg, db, da) <= maxDist;
  };

  const stack: number[] = [sy * width + sx];
  while (stack.length > 0) {
    const idx = stack.pop()!;
    if (visited[idx] || !matchesTarget(idx)) continue;

    let x = idx % width;
    const y = Math.floor(idx / width);
    while (x > 0 && !visited[y * width + x - 1] && matchesTarget(y * width + x - 1)) {
      x--;
    }

    let spanUp = false;
    let spanDown = false;
    while (x < width) {
      const cur = y * width + x;
      if (visited[cur] || !matchesTarget(cur)) break;

      visited[cur] = 1;
      filledPixels.push(cur);

      if (y > 0) {
        const up = (y - 1) * width + x;
        const upMatch = !visited[up] && matchesTarget(up);
        if (!spanUp && upMatch) {
          stack.push(up);
          spanUp = true;
        } else if (spanUp && !upMatch) {
          spanUp = false;
        }
      }

      if (y < height - 1) {
        const down = (y + 1) * width + x;
        const downMatch = !visited[down] && matchesTarget(down);
        if (!spanDown && downMatch) {
          stack.push(down);
          spanDown = true;
        } else if (spanDown && !downMatch) {
          spanDown = false;
        }
      }
      x++;
    }
  }

  for (let i = 0; i < filledPixels.length; i++) {
    const p = filledPixels[i] * 4;
    data[p] = fr;
    data[p + 1] = fg;
    data[p + 2] = fb;
    data[p + 3] = fa;
  }

  // Seal semi-transparent anti-aliased fringe pixels adjacent to the filled region
  if (tolerance > 8) {
    for (let i = 0; i < filledPixels.length; i++) {
      const p = filledPixels[i];
      const px = p % width;
      const py = Math.floor(p / width);
      const neighbors = [
        px > 0 ? p - 1 : -1,
        px < width - 1 ? p + 1 : -1,
        py > 0 ? p - width : -1,
        py < height - 1 ? p + width : -1,
      ];
      for (const n of neighbors) {
        if (n < 0 || visited[n]) continue;
        const ni = n * 4;
        if (data[ni + 3] < 210) {
          data[ni] = fr;
          data[ni + 1] = fg;
          data[ni + 2] = fb;
          data[ni + 3] = Math.max(data[ni + 3], Math.round(fa * 0.72));
        }
      }
    }
  }

  return filledPixels.length > 0;
}

export function hexToRgba(hex: string, alpha = 255): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, alpha];
}

export function downsampleAudioPeaks(samples: Float32Array | number[], bucketCount: number): number[] {
  const count = Math.max(1, Math.floor(bucketCount));
  if (samples.length === 0) return Array(count).fill(0);
  const peaks: number[] = [];
  const step = samples.length / count;
  for (let b = 0; b < count; b++) {
    const start = Math.floor(b * step);
    const end = Math.max(start + 1, Math.floor((b + 1) * step));
    let peak = 0;
    for (let i = start; i < end && i < samples.length; i++) {
      const v = Math.abs(samples[i]);
      if (v > peak) peak = v;
    }
    peaks.push(Math.min(1, Math.round(peak * 1000) / 1000));
  }
  return peaks;
}

export function isPointInPolygon(pt: Point2D, polygon: Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function computePolygonBounds(polygon: Point2D[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (polygon.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of polygon) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    x: Math.floor(minX),
    y: Math.floor(minY),
    width: Math.max(1, Math.ceil(maxX - minX)),
    height: Math.max(1, Math.ceil(maxY - minY)),
  };
}

export function clampFps(fps: number): number {
  if (!Number.isFinite(fps)) return 12;
  return Math.max(1, Math.min(60, Math.round(fps)));
}

export function clampDimension(dim: number): number {
  if (!Number.isFinite(dim)) return 720;
  return Math.max(64, Math.min(3840, Math.round(dim)));
}
