import type { BrushId, BrushPreset, BrushSettings, EraserId } from '../types/studio';

export const BRUSH_PRESETS: BrushPreset[] = [
  // Pens & Inking
  {
    id: 'hard-ink',
    name: 'Hard Ink Pen',
    category: 'ink',
    description: 'Crisp solid animation line art',
    defaultSize: 6,
    defaultOpacity: 1,
    defaultSoftness: 0,
    defaultStabilization: 0.35,
  },
  {
    id: 'g-pen',
    name: 'Manga G-Pen',
    category: 'ink',
    description: 'Dynamic velocity-tapered comic nib',
    defaultSize: 10,
    defaultOpacity: 1,
    defaultSoftness: 0.05,
    defaultStabilization: 0.45,
  },
  {
    id: 'fineliner',
    name: 'Technical Fineliner',
    category: 'ink',
    description: 'Consistent uniform drafting pen',
    defaultSize: 3,
    defaultOpacity: 0.96,
    defaultSoftness: 0,
    defaultStabilization: 0.5,
  },
  {
    id: 'calligraphy',
    name: 'Calligraphy Nib',
    category: 'ink',
    description: 'Angled 45-degree ribbon chisel stroke',
    defaultSize: 14,
    defaultOpacity: 1,
    defaultSoftness: 0.04,
    defaultStabilization: 0.4,
  },
  {
    id: 'fountain',
    name: 'Fountain Pen',
    category: 'ink',
    description: 'Expressive ink bleed & nib swell',
    defaultSize: 8,
    defaultOpacity: 0.92,
    defaultSoftness: 0.1,
    defaultStabilization: 0.4,
  },
  {
    id: 'pixel',
    name: 'Pixel Brush',
    category: 'ink',
    description: 'Grid-snapped crisp retro pixels',
    defaultSize: 8,
    defaultOpacity: 1,
    defaultSoftness: 0,
    defaultStabilization: 0,
  },

  // Sketch & Dry Media
  {
    id: 'soft-pencil',
    name: 'Soft Graphite Pencil',
    category: 'sketch',
    description: 'Warm toothy rough animation pencil',
    defaultSize: 7,
    defaultOpacity: 0.72,
    defaultSoftness: 0.35,
    defaultStabilization: 0.25,
  },
  {
    id: 'mech-pencil',
    name: 'Mechanical Pencil',
    category: 'sketch',
    description: 'Fine 2H blue-line / tie-down pencil',
    defaultSize: 3,
    defaultOpacity: 0.78,
    defaultSoftness: 0.15,
    defaultStabilization: 0.35,
  },
  {
    id: 'charcoal',
    name: 'Charcoal Stick',
    category: 'sketch',
    description: 'Rich dry grain for bold shadows',
    defaultSize: 22,
    defaultOpacity: 0.85,
    defaultSoftness: 0.45,
    defaultStabilization: 0.15,
  },
  {
    id: 'pastel',
    name: 'Chalk Pastel',
    category: 'sketch',
    description: 'Powdery soft pigment buildup',
    defaultSize: 24,
    defaultOpacity: 0.7,
    defaultSoftness: 0.55,
    defaultStabilization: 0.15,
  },
  {
    id: 'stipple',
    name: 'Stipple Grain',
    category: 'sketch',
    description: 'Organic dot stipple shading',
    defaultSize: 18,
    defaultOpacity: 0.85,
    defaultSoftness: 0.2,
    defaultStabilization: 0.1,
  },

  // Paint & FX
  {
    id: 'marker',
    name: 'Chisel Marker',
    category: 'paint',
    description: 'Semi-transparent buildable alcohol marker',
    defaultSize: 20,
    defaultOpacity: 0.55,
    defaultSoftness: 0.1,
    defaultStabilization: 0.3,
  },
  {
    id: 'airbrush',
    name: 'Soft Airbrush',
    category: 'paint',
    description: 'Smooth radial gradient mist',
    defaultSize: 42,
    defaultOpacity: 0.45,
    defaultSoftness: 0.9,
    defaultStabilization: 0.2,
  },
  {
    id: 'watercolor',
    name: 'Wet Watercolor',
    category: 'paint',
    description: 'Soft layered pigment bloom',
    defaultSize: 28,
    defaultOpacity: 0.4,
    defaultSoftness: 0.7,
    defaultStabilization: 0.25,
  },
  {
    id: 'glow',
    name: 'Glow / Energy Saber',
    category: 'paint',
    description: 'Luminous outer aura with bright core',
    defaultSize: 14,
    defaultOpacity: 0.95,
    defaultSoftness: 0.8,
    defaultStabilization: 0.35,
  },
  {
    id: 'spray',
    name: 'Spray Paint',
    category: 'paint',
    description: 'Dynamic particle scatter nozzle',
    defaultSize: 32,
    defaultOpacity: 0.8,
    defaultSoftness: 0.4,
    defaultStabilization: 0.1,
  },
];

export const ERASER_PRESETS: BrushPreset[] = [
  {
    id: 'hard-eraser',
    name: 'Hard Precision Eraser',
    category: 'eraser',
    description: 'Clean 100% alpha edge removal',
    defaultSize: 18,
    defaultOpacity: 1,
    defaultSoftness: 0,
    defaultStabilization: 0.2,
    isEraser: true,
  },
  {
    id: 'soft-eraser',
    name: 'Soft Airbrush Eraser',
    category: 'eraser',
    description: 'Feathered smooth fade removal',
    defaultSize: 34,
    defaultOpacity: 0.85,
    defaultSoftness: 0.85,
    defaultStabilization: 0.2,
    isEraser: true,
  },
  {
    id: 'kneaded-eraser',
    name: 'Kneaded Fade Eraser',
    category: 'eraser',
    description: 'Gently lightens rough pencil lines',
    defaultSize: 28,
    defaultOpacity: 0.3,
    defaultSoftness: 0.65,
    defaultStabilization: 0.15,
    isEraser: true,
  },
  {
    id: 'chalk-eraser',
    name: 'Textured Chalk Eraser',
    category: 'eraser',
    description: 'Organic grainy dry-media erase',
    defaultSize: 24,
    defaultOpacity: 0.75,
    defaultSoftness: 0.4,
    defaultStabilization: 0.1,
    isEraser: true,
  },
  {
    id: 'pixel-eraser',
    name: 'Pixel Block Eraser',
    category: 'eraser',
    description: 'Hard grid-aligned square cleanup',
    defaultSize: 12,
    defaultOpacity: 1,
    defaultSoftness: 0,
    defaultStabilization: 0,
    isEraser: true,
  },
];

export const DEFAULT_BRUSH_SETTINGS: BrushSettings = {
  brushId: 'g-pen',
  eraserId: 'hard-eraser',
  size: 8,
  opacity: 1,
  softness: 0.1,
  stabilization: 0.35,
  fillTolerance: 36,
  shapeType: 'line',
  textFont: 'Plus Jakarta Sans',
  textSize: 36,
  color: '#FF5A36',
};

export const DEFAULT_PALETTE = [
  '#111215',
  '#FFFFFF',
  '#FF5A36',
  '#F59E0B',
  '#10B981',
  '#38BDF8',
  '#6366F1',
  '#F43F5E',
];

export function getBrushPreset(id: BrushId | EraserId): BrushPreset {
  return (
    BRUSH_PRESETS.find((b) => b.id === id) ||
    ERASER_PRESETS.find((e) => e.id === id) ||
    BRUSH_PRESETS[0]
  );
}

// Deterministic seeded pseudo-random helper for organic texture brushes
function hashNoise(x: number, y: number, idx: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + idx * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Renders a single interpolated dab or segment onto a 2D canvas context
 * supporting all 16 brush styles and 5 eraser styles.
 */
export function renderBrushSegment(
  ctx: CanvasRenderingContext2D,
  presetId: BrushId | EraserId,
  from: { x: number; y: number; t?: number },
  to: { x: number; y: number; t?: number },
  options: {
    size: number;
    opacity: number;
    softness: number;
    color: string;
  }
): void {
  const { size, opacity, softness, color } = options;
  const isEraser = presetId.endsWith('-eraser');

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const dt = Math.max(4, (to.t ?? 16) - (from.t ?? 0));
  const velocity = dist / dt; // px per ms

  ctx.save();
  ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
  const drawColor = isEraser ? '#000000' : color;

  // Pixel art / pixel eraser snaps cleanly to grid
  if (presetId === 'pixel' || presetId === 'pixel-eraser') {
    const unit = Math.max(2, Math.round(size));
    const steps = Math.max(1, Math.ceil(dist / Math.max(1, unit * 0.45)));
    ctx.globalAlpha = opacity;
    ctx.fillStyle = drawColor;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = Math.floor((from.x + dx * t) / unit) * unit;
      const py = Math.floor((from.y + dy * t) / unit) * unit;
      ctx.fillRect(px, py, unit, unit);
    }
    ctx.restore();
    return;
  }

  // Glow / Energy Saber
  if (presetId === 'glow') {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = opacity * 0.35;
    ctx.strokeStyle = drawColor;
    ctx.shadowColor = drawColor;
    ctx.shadowBlur = Math.max(8, size * 1.4);
    ctx.lineWidth = size * 1.5;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();

    ctx.shadowBlur = Math.max(4, size * 0.5);
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.5, size * 0.45);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Calligraphy / Chisel Marker angled nib
  if (presetId === 'calligraphy' || presetId === 'marker') {
    const stepSize = Math.max(1, size * 0.14);
    const steps = Math.max(1, Math.ceil(dist / stepSize));
    const angle = presetId === 'calligraphy' ? -Math.PI / 4 : -Math.PI / 6;
    const w = size;
    const h = presetId === 'calligraphy' ? Math.max(1.5, size * 0.22) : Math.max(2, size * 0.38);
    ctx.globalAlpha = presetId === 'marker' ? Math.min(1, opacity * 0.22) : opacity;
    ctx.fillStyle = drawColor;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = from.x + dx * t;
      const y = from.y + dy * t;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // Soft Airbrush / Soft Eraser / Kneaded Eraser / Watercolor
  if (
    presetId === 'airbrush' ||
    presetId === 'soft-eraser' ||
    presetId === 'kneaded-eraser' ||
    presetId === 'watercolor'
  ) {
    const stepSize = Math.max(1.5, size * 0.18);
    const steps = Math.max(1, Math.ceil(dist / stepSize));
    const radius = Math.max(2, size * 0.65);
    const alphaScale =
      presetId === 'kneaded-eraser'
        ? 0.08
        : presetId === 'watercolor'
          ? 0.12
          : presetId === 'airbrush'
            ? 0.14
            : 0.35;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = from.x + dx * t;
      const y = from.y + dy * t;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
      const innerStop = Math.max(0.05, 1 - Math.max(0.2, softness));
      ctx.globalAlpha = Math.min(1, opacity * alphaScale);
      if (isEraser) {
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(innerStop, 'rgba(0,0,0,0.6)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        grad.addColorStop(0, drawColor);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // Dry / Textured Scatter Brushes (Pencil, Charcoal, Pastel, Stipple, Spray, Chalk Eraser)
  if (
    presetId === 'soft-pencil' ||
    presetId === 'mech-pencil' ||
    presetId === 'charcoal' ||
    presetId === 'pastel' ||
    presetId === 'stipple' ||
    presetId === 'spray' ||
    presetId === 'chalk-eraser'
  ) {
    const stepSize = Math.max(1, size * 0.18);
    const steps = Math.max(1, Math.ceil(dist / stepSize));
    const grainsPerStep =
      presetId === 'spray'
        ? Math.max(8, Math.round(size * 0.8))
        : presetId === 'stipple'
          ? Math.max(5, Math.round(size * 0.45))
          : presetId === 'charcoal' || presetId === 'pastel' || presetId === 'chalk-eraser'
            ? Math.max(10, Math.round(size * 0.9))
            : Math.max(4, Math.round(size * 0.6));

    ctx.fillStyle = drawColor;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = from.x + dx * t;
      const cy = from.y + dy * t;

      // Pencils also lay down a subtle core stroke
      if (presetId === 'soft-pencil' || presetId === 'mech-pencil') {
        ctx.globalAlpha = opacity * (presetId === 'mech-pencil' ? 0.55 : 0.25);
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(0.7, size * 0.38), 0, Math.PI * 2);
        ctx.fill();
      }

      for (let g = 0; g < grainsPerStep; g++) {
        const r1 = hashNoise(cx, cy, g * 2);
        const r2 = hashNoise(cy, cx, g * 2 + 1);
        const angle = r1 * Math.PI * 2;
        const spread =
          presetId === 'spray'
            ? Math.sqrt(r2) * size * 0.95
            : Math.sqrt(r2) * size * 0.55;
        const gx = cx + Math.cos(angle) * spread;
        const gy = cy + Math.sin(angle) * spread;
        const dotR =
          presetId === 'stipple'
            ? Math.max(0.8, size * 0.08 * (0.5 + r1))
            : presetId === 'spray'
              ? Math.max(0.7, size * 0.06 * (0.4 + r1))
              : Math.max(0.6, size * 0.12 * (0.4 + r1));

        ctx.globalAlpha = opacity * (0.18 + 0.55 * r1);
        ctx.beginPath();
        ctx.arc(gx, gy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  // Tapered Manga G-Pen / Fountain Pen / Hard Ink / Fineliner / Hard Precision Eraser
  const taperFactor =
    presetId === 'g-pen'
      ? Math.max(0.35, Math.min(1.35, 1.28 - velocity * 0.28))
      : presetId === 'fountain'
        ? Math.max(0.55, Math.min(1.25, 1.15 - velocity * 0.18))
        : 1;

  const effectiveSize = Math.max(1, size * taperFactor);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = drawColor;
  if (softness > 0.05) {
    ctx.shadowColor = drawColor;
    ctx.shadowBlur = effectiveSize * softness * 0.65;
  }
  ctx.lineWidth = effectiveSize;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.restore();
}
