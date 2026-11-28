import React from 'react';
import { Circle, Minus, Square, X } from 'lucide-react';
import type { BrushId, BrushSettings, EraserId, ShapeType, ToolId } from '../types/studio';
import { BRUSH_PRESETS, ERASER_PRESETS } from '../utils/brushes';

interface BrushDrawerProps {
  open: boolean;
  activeTool: ToolId;
  settings: BrushSettings;
  onUpdateSettings: (patch: Partial<BrushSettings>) => void;
  onSelectBrush: (id: BrushId) => void;
  onSelectEraser: (id: EraserId) => void;
  onClose: () => void;
}

const FONT_OPTIONS = [
  'Plus Jakarta Sans',
  'Outfit',
  'JetBrains Mono',
  'Georgia',
  'Impact',
];

export const BrushDrawer: React.FC<BrushDrawerProps> = ({
  open,
  activeTool,
  settings,
  onUpdateSettings,
  onSelectBrush,
  onSelectEraser,
  onClose,
}) => {
  if (!open) return null;

  const isBrushMode = activeTool === 'brush' || activeTool === 'shape' || activeTool === 'smudge';
  const isEraserMode = activeTool === 'eraser';

  return (
    <aside
      className="fixed left-14 sm:left-16 top-14 bottom-28 z-35 w-[272px] sm:w-[300px] bg-[#1A1C22]/95 backdrop-blur-md border border-white/15 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      aria-label="Tool settings and brush library"
    >
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#F4F5F7] capitalize">
          {activeTool === 'brush'
            ? 'Brushes (16)'
            : activeTool === 'eraser'
              ? 'Erasers (5)'
              : `${activeTool} Settings`}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close brush settings"
          className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-[#9CA3AF] hover:text-white hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-4">
        {/* Core Size / Opacity / Softness / Stabilization */}
        {(isBrushMode || isEraserMode) && (
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[#9CA3AF]">
                <span>Size</span>
                <span className="font-mono text-[#F4F5F7]">{settings.size}px</span>
              </div>
              <input
                type="range"
                min={1}
                max={120}
                value={settings.size}
                aria-label="Brush size"
                onChange={(e) => onUpdateSettings({ size: Number(e.target.value) })}
                className="w-full studio-range"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[#9CA3AF]">
                <span>Opacity</span>
                <span className="font-mono text-[#F4F5F7]">
                  {Math.round(settings.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={Math.round(settings.opacity * 100)}
                aria-label="Brush opacity"
                onChange={(e) =>
                  onUpdateSettings({ opacity: Number(e.target.value) / 100 })
                }
                className="w-full studio-range"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[#9CA3AF]">
                <span>Softness</span>
                <span className="font-mono text-[#F4F5F7]">
                  {Math.round(settings.softness * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.softness * 100)}
                aria-label="Brush softness"
                onChange={(e) =>
                  onUpdateSettings({ softness: Number(e.target.value) / 100 })
                }
                className="w-full studio-range"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[#9CA3AF]">
                <span>Stabilizer</span>
                <span className="font-mono text-[#F4F5F7]">
                  {Math.round(settings.stabilization * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={90}
                value={Math.round(settings.stabilization * 100)}
                aria-label="Stroke stabilization"
                onChange={(e) =>
                  onUpdateSettings({ stabilization: Number(e.target.value) / 100 })
                }
                className="w-full studio-range"
              />
            </div>
          </div>
        )}

        {/* Shape Selector */}
        {activeTool === 'shape' && (
          <div className="space-y-2 pt-1 border-t border-white/10">
            <span className="block text-xs font-semibold text-[#C9CDD6]">
              Ruler / Shape Guide
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'line', label: 'Line', icon: Minus },
                  { id: 'circle', label: 'Circle', icon: Circle },
                  { id: 'rectangle', label: 'Rect', icon: Square },
                ] as { id: ShapeType; label: string; icon: React.FC<{ className?: string }> }[]
              ).map((sh) => {
                const Icon = sh.icon;
                const active = settings.shapeType === sh.id;
                return (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => onUpdateSettings({ shapeType: sh.id })}
                    className={`min-h-[44px] rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-1 transition-colors ${
                      active
                        ? 'bg-[#FF5A36]/20 border-[#FF5A36] text-white'
                        : 'bg-[#111215] border-white/10 text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{sh.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Paint Bucket Tolerance */}
        {activeTool === 'fill' && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-[#C9CDD6]">
              <span>Edge-Gap Tolerance</span>
              <span className="font-mono text-[#FF5A36]">
                {settings.fillTolerance}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={120}
              value={settings.fillTolerance}
              aria-label="Paint bucket fill tolerance"
              onChange={(e) =>
                onUpdateSettings({ fillTolerance: Number(e.target.value) })
              }
              className="w-full studio-range"
            />
            <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
              Higher tolerance fills cleanly up to anti-aliased ink edges without
              leaving white gaps.
            </p>
          </div>
        )}

        {/* Text Tool Options */}
        {activeTool === 'text' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="text-font-select" className="block text-xs text-[#C9CDD6]">
                Font Family
              </label>
              <select
                id="text-font-select"
                value={settings.textFont}
                onChange={(e) => onUpdateSettings({ textFont: e.target.value })}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#111215] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF5A36]"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[#9CA3AF]">
                <span>Text Size</span>
                <span className="font-mono text-[#F4F5F7]">{settings.textSize}px</span>
              </div>
              <input
                type="range"
                min={14}
                max={160}
                value={settings.textSize}
                aria-label="Text size"
                onChange={(e) =>
                  onUpdateSettings({ textSize: Number(e.target.value) })
                }
                className="w-full studio-range"
              />
            </div>
            <p className="text-[11px] text-[#9CA3AF]">
              Tap anywhere on the canvas to type dialogue or titles.
            </p>
          </div>
        )}

        {/* Brush Library */}
        {activeTool === 'brush' && (
          <div className="space-y-3 pt-2 border-t border-white/10">
            {(['ink', 'sketch', 'paint'] as const).map((cat) => {
              const items = BRUSH_PRESETS.filter((b) => b.category === cat);
              const heading =
                cat === 'ink'
                  ? 'Pens & Inking'
                  : cat === 'sketch'
                    ? 'Sketch & Dry Media'
                    : 'Paint & FX';
              return (
                <div key={cat} className="space-y-1.5">
                  <h3 className="text-[11px] font-semibold text-[#9CA3AF]">
                    {heading}
                  </h3>
                  <div className="space-y-1">
                    {items.map((preset) => {
                      const active = settings.brushId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onSelectBrush(preset.id as BrushId)}
                          className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors ${
                            active
                              ? 'bg-[#FF5A36]/15 border-[#FF5A36] text-white'
                              : 'bg-[#111215]/70 border-white/5 hover:border-white/20 text-[#C9CDD6]'
                          }`}
                        >
                          <div className="text-xs font-semibold">{preset.name}</div>
                          <div className="text-[11px] text-[#8B919E] truncate">
                            {preset.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Eraser Library */}
        {isEraserMode && (
          <div className="space-y-1.5 pt-2 border-t border-white/10">
            <h3 className="text-[11px] font-semibold text-[#9CA3AF]">
              Eraser Tips
            </h3>
            {ERASER_PRESETS.map((preset) => {
              const active = settings.eraserId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectEraser(preset.id as EraserId)}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors ${
                    active
                      ? 'bg-[#FF5A36]/15 border-[#FF5A36] text-white'
                      : 'bg-[#111215]/70 border-white/5 hover:border-white/20 text-[#C9CDD6]'
                  }`}
                >
                  <div className="text-xs font-semibold">{preset.name}</div>
                  <div className="text-[11px] text-[#8B919E] truncate">
                    {preset.description}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
