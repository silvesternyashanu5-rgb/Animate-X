import React, { useRef } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  ImagePlus,
  Layers,
  Lock,
  Merge,
  Plus,
  Scissors,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { BlendMode, LayerData } from '../types/studio';

interface LayersDrawerProps {
  open: boolean;
  layers: LayerData[]; // bottom-to-top internally, displayed top-to-bottom
  activeLayerId: string;
  onSelectLayer: (id: string) => void;
  onAddLayer: () => void;
  onDeleteLayer: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onMoveLayer: (id: string, direction: 'up' | 'down') => void;
  onMergeDown: (id: string) => void;
  onUpdateLayer: (id: string, patch: Partial<LayerData>) => void;
  onImportImageToLayer: (file: File) => void;
  onClose: () => void;
}

const BLEND_MODES: { value: BlendMode; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'add', label: 'Add / Glow' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
];

export const LayersDrawer: React.FC<LayersDrawerProps> = ({
  open,
  layers,
  activeLayerId,
  onSelectLayer,
  onAddLayer,
  onDeleteLayer,
  onDuplicateLayer,
  onMoveLayer,
  onMergeDown,
  onUpdateLayer,
  onImportImageToLayer,
  onClose,
}) => {
  const imageInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const displayLayers = [...layers].reverse();
  const activeLayer = layers.find((l) => l.id === activeLayerId) || layers[0];
  const activeIndex = layers.findIndex((l) => l.id === activeLayer?.id);

  return (
    <aside
      className="fixed right-2 sm:right-3 top-14 bottom-28 z-35 w-[285px] sm:w-[310px] bg-[#1A1C22]/95 backdrop-blur-md border border-white/15 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      aria-label="Layers drawer"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#FF5A36]" />
          <h2 className="text-sm font-semibold text-[#F4F5F7]">
            Layers ({layers.length})
          </h2>
        </div>

        <div className="flex items-center gap-1">
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportImageToLayer(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            aria-label="Import image onto new layer"
            title="Import image onto layer"
            className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-[#C9CDD6] hover:text-white hover:bg-white/10 transition-colors"
          >
            <ImagePlus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onAddLayer}
            aria-label="Add new layer"
            className="min-h-[36px] px-2.5 rounded-xl bg-[#FF5A36] hover:bg-[#ff6d4d] text-white text-xs font-semibold flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close layers drawer"
            className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-[#9CA3AF] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Active Layer Controls */}
      {activeLayer && (
        <div className="px-4 py-3 border-b border-white/10 bg-[#111215]/60 space-y-2.5">
          <div className="flex items-center gap-2">
            <label htmlFor="layer-blend-select" className="text-[11px] text-[#9CA3AF] shrink-0">
              Blend
            </label>
            <select
              id="layer-blend-select"
              value={activeLayer.blendMode}
              onChange={(e) =>
                onUpdateLayer(activeLayer.id, {
                  blendMode: e.target.value as BlendMode,
                })
              }
              className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-[#242730] border border-white/10 text-xs text-[#F4F5F7] focus:outline-none focus:border-[#FF5A36]"
            >
              {BLEND_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() =>
                onUpdateLayer(activeLayer.id, {
                  clippingMask: !activeLayer.clippingMask,
                })
              }
              aria-pressed={activeLayer.clippingMask}
              title="Clip to layer below"
              className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1 transition-colors disabled:opacity-35 ${
                activeLayer.clippingMask
                  ? 'bg-[#FF5A36]/20 border-[#FF5A36] text-[#FF5A36]'
                  : 'bg-[#242730] border-white/10 text-[#C9CDD6] hover:text-white'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Clip</span>
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
              <span>Layer Opacity</span>
              <span className="font-mono tabular-nums">
                {Math.round(activeLayer.opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(activeLayer.opacity * 100)}
              aria-label="Active layer opacity"
              onChange={(e) =>
                onUpdateLayer(activeLayer.id, {
                  opacity: Number(e.target.value) / 100,
                })
              }
              className="w-full studio-range"
            />
          </div>

          <div className="flex items-center justify-between gap-1 pt-0.5">
            <button
              type="button"
              onClick={() => onMoveLayer(activeLayer.id, 'up')}
              disabled={activeIndex >= layers.length - 1}
              aria-label="Move layer up"
              className="min-h-[36px] flex-1 rounded-lg bg-[#242730] hover:bg-[#2d313c] disabled:opacity-35 text-[#C9CDD6] flex items-center justify-center"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onMoveLayer(activeLayer.id, 'down')}
              disabled={activeIndex <= 0}
              aria-label="Move layer down"
              className="min-h-[36px] flex-1 rounded-lg bg-[#242730] hover:bg-[#2d313c] disabled:opacity-35 text-[#C9CDD6] flex items-center justify-center"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDuplicateLayer(activeLayer.id)}
              aria-label="Duplicate layer"
              className="min-h-[36px] flex-1 rounded-lg bg-[#242730] hover:bg-[#2d313c] text-[#C9CDD6] flex items-center justify-center"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onMergeDown(activeLayer.id)}
              disabled={activeIndex <= 0}
              aria-label="Merge layer down"
              title="Merge down"
              className="min-h-[36px] flex-1 rounded-lg bg-[#242730] hover:bg-[#2d313c] disabled:opacity-35 text-[#C9CDD6] flex items-center justify-center"
            >
              <Merge className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteLayer(activeLayer.id)}
              disabled={layers.length <= 1}
              aria-label="Delete layer"
              className="min-h-[36px] flex-1 rounded-lg bg-[#242730] hover:bg-rose-500/20 disabled:opacity-35 text-rose-400 flex items-center justify-center"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Unlimited Layer Stack */}
      <div className="flex-1 overflow-y-auto studio-scroll p-2 space-y-1.5">
        {displayLayers.map((layer) => {
          const isActive = layer.id === activeLayerId;
          return (
            <div
              key={layer.id}
              className={`rounded-xl border p-2 flex items-center gap-2 transition-colors ${
                isActive
                  ? 'bg-[#FF5A36]/12 border-[#FF5A36]'
                  : 'bg-[#111215]/60 border-white/5 hover:border-white/15'
              } ${layer.clippingMask ? 'ml-4' : ''}`}
            >
              {layer.clippingMask && (
                <span className="text-[11px] font-mono text-[#FF5A36]" title="Clipped to base layer">
                  ↳
                </span>
              )}

              <button
                type="button"
                onClick={() => onSelectLayer(layer.id)}
                className="flex-1 min-w-0 flex items-center gap-2.5 text-left focus:outline-none"
              >
                <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src={layer.dataUrl}
                    alt={`${layer.name} thumbnail`}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[#F4F5F7] truncate">
                    {layer.name}
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] font-mono truncate">
                    {layer.blendMode} · {Math.round(layer.opacity * 100)}%
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateLayer(layer.id, { locked: !layer.locked })
                }
                aria-label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                className={`min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center transition-colors ${
                  layer.locked
                    ? 'text-[#FF5A36] bg-[#FF5A36]/15'
                    : 'text-[#6B7280] hover:text-white'
                }`}
              >
                {layer.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateLayer(layer.id, { visible: !layer.visible })
                }
                aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                className={`min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center transition-colors ${
                  layer.visible
                    ? 'text-[#F4F5F7] hover:bg-white/10'
                    : 'text-[#6B7280] hover:text-white'
                }`}
              >
                {layer.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
