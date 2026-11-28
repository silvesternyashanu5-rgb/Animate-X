import type { PaperTexture } from '../types/studio';

export interface PaperOption {
  id: PaperTexture;
  name: string;
  baseColor: string;
  description: string;
}

export const PAPER_OPTIONS: PaperOption[] = [
  { id: 'smooth', name: 'Smooth Cel', baseColor: '#FFFFFF', description: 'Clean bright animation cel' },
  { id: 'bristol', name: 'Bristol Board', baseColor: '#FBF9F4', description: 'Warm fine-tooth ink board' },
  { id: 'watercolor', name: 'Cold-Press', baseColor: '#F5F1E8', description: 'Textured cotton watercolor grain' },
  { id: 'sketchbook', name: 'Sketchbook', baseColor: '#EFECE3', description: 'Classic cream sketchbook tooth' },
  { id: 'kraft', name: 'Toned Kraft', baseColor: '#B89B7A', description: 'Warm mid-tone kraft paper' },
  { id: 'blueprint', name: 'Drafting Blue', baseColor: '#13294B', description: 'Technical cyan blueprint grid' },
  { id: 'obsidian', name: 'Obsidian Matte', baseColor: '#191B21', description: 'Dark charcoal glow canvas' },
];

const textureCache = new Map<string, HTMLCanvasElement>();

export function getPaperBackgroundCanvas(
  width: number,
  height: number,
  backgroundType: 'color' | 'paper',
  backgroundColor: string,
  paperTexture: PaperTexture
): HTMLCanvasElement {
  const key = `${width}x${height}:${backgroundType}:${backgroundColor}:${paperTexture}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const option = PAPER_OPTIONS.find((p) => p.id === paperTexture);
  const fill = backgroundType === 'color' ? backgroundColor : option?.baseColor || backgroundColor;

  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, width, height);

  if (backgroundType === 'paper' && paperTexture !== 'smooth') {
    if (paperTexture === 'blueprint') {
      const step = Math.max(24, Math.round(Math.min(width, height) / 22));
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.14)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= width; x += step) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
        ctx.stroke();
      }
      for (let y = 0; y <= height; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
        ctx.stroke();
      }
    } else {
      // Procedural fine organic paper grain tile
      const tileSize = 128;
      const tile = document.createElement('canvas');
      tile.width = tileSize;
      tile.height = tileSize;
      const tCtx = tile.getContext('2d')!;
      const img = tCtx.createImageData(tileSize, tileSize);
      const d = img.data;
      const isDark = paperTexture === 'obsidian';
      const intensity =
        paperTexture === 'watercolor'
          ? 24
          : paperTexture === 'kraft'
            ? 20
            : paperTexture === 'sketchbook'
              ? 14
              : 10;

      let seed = 1337;
      for (let i = 0; i < d.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const n = (seed & 0xff) / 255;
        if (isDark) {
          const v = Math.round(255 * n);
          d[i] = v;
          d[i + 1] = v;
          d[i + 2] = v;
          d[i + 3] = Math.round(n * intensity);
        } else {
          d[i] = 90;
          d[i + 1] = 80;
          d[i + 2] = 65;
          d[i + 3] = Math.round(n * intensity);
        }
      }
      tCtx.putImageData(img, 0, 0);
      const pattern = ctx.createPattern(tile, 'repeat');
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
      }
    }
  }

  // Cap cache size cleanly
  if (textureCache.size > 16) {
    const firstKey = textureCache.keys().next().value;
    if (firstKey) textureCache.delete(firstKey);
  }
  textureCache.set(key, canvas);
  return canvas;
}
