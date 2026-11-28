import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';

interface ColorPickerPopoverProps {
  open: boolean;
  color: string;
  palette: string[];
  onChangeColor: (hex: string) => void;
  onAddPaletteColor: (hex: string) => void;
  onRemovePaletteColor: (hex: string) => void;
  onClose: () => void;
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

export const ColorPickerPopover: React.FC<ColorPickerPopoverProps> = ({
  open,
  color,
  palette,
  onChangeColor,
  onAddPaletteColor,
  onRemovePaletteColor,
  onClose,
}) => {
  const wheelRef = useRef<HTMLCanvasElement>(null);
  const [hsv, setHsv] = useState(() => hexToHsv(color));

  useEffect(() => {
    setHsv(hexToHsv(color));
  }, [color]);

  // Draw HSV Hue/Saturation wheel
  useEffect(() => {
    if (!open) return;
    const canvas = wheelRef.current;
    if (!canvas) return;
    const size = canvas.width;
    const radius = size / 2;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const data = img.data;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - radius;
        const dy = y - radius;
        const dist = Math.hypot(dx, dy);
        const idx = (y * size + x) * 4;
        if (dist <= radius) {
          let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          if (angle < 0) angle += 360;
          const sat = dist / radius;
          const hex = hsvToHex(angle, sat, hsv.v);
          data[idx] = parseInt(hex.slice(1, 3), 16);
          data[idx + 1] = parseInt(hex.slice(3, 5), 16);
          data[idx + 2] = parseInt(hex.slice(5, 7), 16);
          data[idx + 3] = 255;
        } else {
          data[idx + 3] = 0;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [open, hsv.v]);

  if (!open) return null;

  const pickFromWheel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = wheelRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const radius = rect.width / 2;
    const dx = e.clientX - rect.left - radius;
    const dy = e.clientY - rect.top - radius;
    const dist = Math.min(radius, Math.hypot(dx, dy));
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (angle < 0) angle += 360;
    const sat = dist / radius;
    const next = { h: angle, s: sat, v: hsv.v };
    setHsv(next);
    onChangeColor(hsvToHex(next.h, next.s, next.v));
  };

  const markerAngleRad = (hsv.h * Math.PI) / 180;
  const wheelDisplaySize = 176;
  const markerR = hsv.s * (wheelDisplaySize / 2 - 4);
  const markerX = wheelDisplaySize / 2 + Math.cos(markerAngleRad) * markerR;
  const markerY = wheelDisplaySize / 2 + Math.sin(markerAngleRad) * markerR;

  return (
    <div
      className="fixed left-3 sm:left-16 top-16 z-40 w-[280px] bg-[#1A1C22]/95 backdrop-blur-md border border-white/15 rounded-2xl p-4 shadow-2xl space-y-4"
      role="dialog"
      aria-label="Color picker and palette"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span
            className="w-7 h-7 rounded-lg border border-white/25"
            style={{ backgroundColor: color }}
          />
          <span className="text-xs font-mono text-[#F4F5F7] uppercase">
            {color}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close color picker"
          className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#9CA3AF] hover:text-white hover:bg-white/5"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Color Wheel */}
      <div className="relative mx-auto w-[176px] h-[176px]">
        <canvas
          ref={wheelRef}
          width={176}
          height={176}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pickFromWheel(e);
          }}
          onPointerMove={(e) => {
            if (e.buttons > 0 || e.pressure > 0) pickFromWheel(e);
          }}
          className="w-[176px] h-[176px] rounded-full cursor-crosshair studio-touch-canvas"
        />
        <span
          className="pointer-events-none absolute w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-white shadow-md"
          style={{ left: markerX, top: markerY, backgroundColor: color }}
        />
      </div>

      {/* Saturation & Brightness Sliders */}
      <div className="space-y-2.5">
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-[#9CA3AF]">
            <span>Saturation</span>
            <span className="font-mono">{Math.round(hsv.s * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(hsv.s * 100)}
            aria-label="Color saturation"
            onChange={(e) => {
              const next = { ...hsv, s: Number(e.target.value) / 100 };
              setHsv(next);
              onChangeColor(hsvToHex(next.h, next.s, next.v));
            }}
            className="w-full studio-range"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-[#9CA3AF]">
            <span>Brightness</span>
            <span className="font-mono">{Math.round(hsv.v * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(hsv.v * 100)}
            aria-label="Color brightness"
            onChange={(e) => {
              const next = { ...hsv, v: Number(e.target.value) / 100 };
              setHsv(next);
              onChangeColor(hsvToHex(next.h, next.s, next.v));
            }}
            className="w-full studio-range"
          />
        </div>
      </div>

      {/* Saved Character Palette */}
      <div className="space-y-2 pt-1 border-t border-white/10">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-[#C9CDD6]">
            Saved Palette
          </span>
          <button
            type="button"
            onClick={() => onAddPaletteColor(color)}
            className="px-2 py-1 rounded-lg bg-[#242730] hover:bg-[#2d313c] text-[11px] font-medium text-[#F4F5F7] flex items-center gap-1"
          >
            <Plus className="w-3 h-3 text-[#FF5A36]" />
            <span>Save Swatch</span>
          </button>
        </div>

        <div className="grid grid-cols-6 gap-1.5">
          {palette.map((swatch) => {
            const active = swatch.toLowerCase() === color.toLowerCase();
            return (
              <div key={swatch} className="relative group">
                <button
                  type="button"
                  aria-label={`Select color ${swatch}`}
                  onClick={() => onChangeColor(swatch)}
                  className={`w-9 h-9 rounded-lg border-2 transition-transform ${
                    active
                      ? 'border-[#FF5A36] scale-105'
                      : 'border-white/15 hover:border-white/40'
                  }`}
                  style={{ backgroundColor: swatch }}
                />
                {palette.length > 2 && (
                  <button
                    type="button"
                    aria-label={`Remove swatch ${swatch}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemovePaletteColor(swatch);
                    }}
                    className="hidden group-hover:flex absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#111215] border border-white/25 items-center justify-center text-white"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
