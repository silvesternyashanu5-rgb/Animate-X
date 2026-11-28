import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Brush,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  Frame,
  Grid3x3,
  Lasso,
  Layers,
  PaintBucket,
  Pipette,
  Redo2,
  RotateCcw,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Type,
  Undo2,
  Wind,
} from 'lucide-react';
import type {
  AudioLaneConfig,
  AudioTrackData,
  BrushId,
  BrushSettings,
  EraserId,
  FrameData,
  GridMode,
  LayerData,
  OnionSkinSettings,
  ProjectFullData,
  ToolId,
  ViewportTransform,
} from '../types/studio';
import { getBrushPreset } from '../utils/brushes';
import { expandTimelineTicks } from '../utils/canvasMath';
import {
  createBlankLayerDataUrl,
  createFrameThumbnail,
  loadImageCached,
  mapBlendMode,
} from '../utils/compositor';
import {
  generateId,
  loadStudioPreferences,
  saveLocalProject,
  saveStudioPreferences,
} from '../utils/storage';
import { AudioStudioSheet } from './AudioStudioSheet';
import { BrushDrawer } from './BrushDrawer';
import { ColorPickerPopover } from './ColorPickerPopover';
import { DrawingCanvas } from './DrawingCanvas';
import { ExportModal } from './ExportModal';
import { LayersDrawer } from './LayersDrawer';
import { ReferenceBox } from './ReferenceBox';
import { TimelineDock } from './TimelineDock';

interface StudioViewProps {
  initialProject: ProjectFullData;
  onBackToGallery: (latestProject: ProjectFullData) => void;
  onSyncManifest: (project: ProjectFullData) => void;
}

interface HistorySnapshot {
  frames: FrameData[];
  currentFrameIndex: number;
  activeLayerId: string;
}

const MAX_HISTORY = 35;

export const StudioView: React.FC<StudioViewProps> = ({
  initialProject,
  onBackToGallery,
  onSyncManifest,
}) => {
  const [project, setProject] = useState<ProjectFullData>(initialProject);
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const [activeLayerId, setActiveLayerId] = useState(
    initialProject.frames[0]?.layers[initialProject.frames[0].layers.length - 1]?.id || ''
  );

  // Preferences loaded from localStorage
  const initialPrefs = useRef(loadStudioPreferences());
  const [brushSettings, setBrushSettings] = useState<BrushSettings>(
    initialPrefs.current.brushSettings
  );
  const [onionSkin, setOnionSkin] = useState<OnionSkinSettings>(
    initialPrefs.current.onionSkin
  );

  const [activeTool, setActiveTool] = useState<ToolId>('brush');
  const [gridMode, setGridMode] = useState<GridMode>('none');
  const [railVisible, setRailVisible] = useState(true);
  const [brushDrawerOpen, setBrushDrawerOpen] = useState(false);
  const [layersDrawerOpen, setLayersDrawerOpen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [onionPopoverOpen, setOnionPopoverOpen] = useState(false);
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [audioStudioOpen, setAudioStudioOpen] = useState(false);
  const [masterMuted, setMasterMuted] = useState(false);

  const defaultLanes: AudioLaneConfig[] = [
    { id: 'lane-1', volume: 1, muted: false, locked: false },
    { id: 'lane-2', volume: 1, muted: false, locked: false },
    { id: 'lane-3', volume: 1, muted: false, locked: false },
    { id: 'lane-4', volume: 1, muted: false, locked: false },
  ];
  const audioLanes = project.audioLanes?.length ? project.audioLanes : defaultLanes;

  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [transform, setTransform] = useState<ViewportTransform>({
    x: 0,
    y: 0,
    scale: 0.75,
    rotation: 0,
  });

  const [copiedFrame, setCopiedFrame] = useState<FrameData | null>(null);
  const [copiedSelectionUrl, setCopiedSelectionUrl] = useState<string | null>(null);

  // 35-step Undo/Redo stacks
  const historyPastRef = useRef<HistorySnapshot[]>([]);
  const historyFutureRef = useRef<HistorySnapshot[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);

  const projectRef = useRef(project);
  projectRef.current = project;

  // Save preferences to localStorage
  useEffect(() => {
    saveStudioPreferences({ brushSettings, onionSkin });
  }, [brushSettings, onionSkin]);

  // Auto-save project offline to IndexedDB + trigger cloud manifest sync
  const saveTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      await saveLocalProject(project);
      onSyncManifest(project);
    }, 450);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [project, onSyncManifest]);

  const pushHistory = useCallback(
    (framesSnap: FrameData[], frameIdx: number, layerId: string) => {
      const cloned: FrameData[] = framesSnap.map((f) => ({
        ...f,
        layers: f.layers.map((l) => ({ ...l })),
      }));
      historyPastRef.current.push({
        frames: cloned,
        currentFrameIndex: frameIdx,
        activeLayerId: layerId,
      });
      if (historyPastRef.current.length > MAX_HISTORY) {
        historyPastRef.current.shift();
      }
      historyFutureRef.current = [];
      setHistoryVersion((v) => v + 1);
    },
    []
  );

  const handleUndo = useCallback(() => {
    if (historyPastRef.current.length === 0) return;
    const prev = historyPastRef.current.pop()!;
    historyFutureRef.current.push({
      frames: projectRef.current.frames.map((f) => ({
        ...f,
        layers: f.layers.map((l) => ({ ...l })),
      })),
      currentFrameIndex,
      activeLayerId,
    });
    setProject((p) => ({
      ...p,
      manifest: {
        ...p.manifest,
        frameCount: prev.frames.length,
        updatedAt: Date.now(),
      },
      frames: prev.frames,
    }));
    setCurrentFrameIndex(prev.currentFrameIndex);
    setActiveLayerId(prev.activeLayerId);
    setHistoryVersion((v) => v + 1);
  }, [activeLayerId, currentFrameIndex]);

  const handleRedo = useCallback(() => {
    if (historyFutureRef.current.length === 0) return;
    const next = historyFutureRef.current.pop()!;
    historyPastRef.current.push({
      frames: projectRef.current.frames.map((f) => ({
        ...f,
        layers: f.layers.map((l) => ({ ...l })),
      })),
      currentFrameIndex,
      activeLayerId,
    });
    setProject((p) => ({
      ...p,
      manifest: {
        ...p.manifest,
        frameCount: next.frames.length,
        updatedAt: Date.now(),
      },
      frames: next.frames,
    }));
    setCurrentFrameIndex(next.currentFrameIndex);
    setActiveLayerId(next.activeLayerId);
    setHistoryVersion((v) => v + 1);
  }, [activeLayerId, currentFrameIndex]);

  // Keyboard shortcuts for Undo/Redo/Play/Frame stepping
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'ArrowRight') {
        setCurrentFrameIndex((i) => Math.min(projectRef.current.frames.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentFrameIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRedo, handleUndo]);

  // Ensure activeLayerId always points to a valid layer when switching frames
  const currentFrame = project.frames[currentFrameIndex] || project.frames[0];
  useEffect(() => {
    if (!currentFrame) return;
    const exists = currentFrame.layers.some((l) => l.id === activeLayerId);
    if (!exists) {
      setActiveLayerId(
        currentFrame.layers[currentFrame.layers.length - 1]?.id || ''
      );
    }
  }, [currentFrame, activeLayerId]);

  // Playback loop + multi-track Audio sync
  const audioPlayersRef = useRef<{ audio: HTMLAudioElement; timerId?: number }[]>([]);
  useEffect(() => {
    if (!isPlaying) {
      audioPlayersRef.current.forEach(({ audio, timerId }) => {
        if (timerId) window.clearTimeout(timerId);
        audio.pause();
        audio.currentTime = 0;
      });
      audioPlayersRef.current = [];
      return;
    }

    const ticks = expandTimelineTicks(project.frames);
    if (ticks.length === 0) {
      setIsPlaying(false);
      return;
    }

    const safeFps = Math.max(1, project.manifest.fps);
    const scheduleAudioClips = (fromTickIndex: number) => {
      audioPlayersRef.current.forEach(({ audio, timerId }) => {
        if (timerId) window.clearTimeout(timerId);
        audio.pause();
      });
      if (masterMuted) {
        audioPlayersRef.current = [];
        return;
      }

      const playheadSec = fromTickIndex / safeFps;
      const spawned: { audio: HTMLAudioElement; timerId?: number }[] = [];

      for (const track of project.audioTracks) {
        const lane = audioLanes[track.trackIndex ?? 0];
        if (track.muted || lane?.muted) continue;
        const vol = Math.max(0, Math.min(1, track.volume * (lane?.volume ?? 1)));
        if (vol <= 0) continue;

        const clipStartSec = track.startTimeSec ?? track.startFrame / safeFps;
        const audio = new Audio(track.dataUrl);
        audio.volume = vol;

        if (playheadSec >= clipStartSec) {
          const offset = playheadSec - clipStartSec;
          if (offset < track.durationSec) {
            audio.currentTime = offset;
            audio.play().catch(() => {});
            spawned.push({ audio });
          }
        } else {
          const delayMs = Math.round((clipStartSec - playheadSec) * 1000);
          const timerId = window.setTimeout(() => {
            audio.play().catch(() => {});
          }, delayMs);
          spawned.push({ audio, timerId });
        }
      }
      audioPlayersRef.current = spawned;
    };

    let tickCursor = Math.max(
      0,
      ticks.findIndex((t) => t.frameIndex === currentFrameIndex)
    );
    scheduleAudioClips(tickCursor);

    const intervalMs = Math.max(16, Math.round(1000 / safeFps));

    const id = window.setInterval(() => {
      tickCursor++;
      if (tickCursor >= ticks.length) {
        if (!loop) {
          setIsPlaying(false);
          return;
        }
        tickCursor = 0;
        scheduleAudioClips(0);
      }
      setCurrentFrameIndex(ticks[tickCursor].frameIndex);
    }, intervalMs);

    return () => {
      window.clearInterval(id);
      audioPlayersRef.current.forEach(({ audio, timerId }) => {
        if (timerId) window.clearTimeout(timerId);
        audio.pause();
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, loop, masterMuted, project.manifest.fps, project.frames.length]);

  // Commit raster edit onto a layer + refresh frame & project thumbnails
  const handleCommitLayerDataUrl = async (layerId: string, dataUrl: string) => {
    pushHistory(project.frames, currentFrameIndex, activeLayerId);

    const updatedFrames = project.frames.map((f, idx) => {
      if (idx !== currentFrameIndex) return f;
      return {
        ...f,
        layers: f.layers.map((l) => (l.id === layerId ? { ...l, dataUrl } : l)),
      };
    });

    const editedFrame = updatedFrames[currentFrameIndex];
    const thumb = await createFrameThumbnail(editedFrame, project.manifest);
    updatedFrames[currentFrameIndex] = { ...editedFrame, thumbnailDataUrl: thumb };

    setProject((p) => ({
      ...p,
      manifest: {
        ...p.manifest,
        thumbnailDataUrl:
          currentFrameIndex === 0 ? thumb : p.manifest.thumbnailDataUrl || thumb,
        updatedAt: Date.now(),
      },
      frames: updatedFrames,
    }));
  };

  // Frame operations
  const handleAddBlankFrame = async () => {
    pushHistory(project.frames, currentFrameIndex, activeLayerId);
    const blankUrl = createBlankLayerDataUrl(
      project.manifest.width,
      project.manifest.height
    );
    const newLayerId = generateId('layer');
    const newFrame: FrameData = {
      id: generateId('frame'),
      holdCount: 1,
      layers: [
        {
          id: newLayerId,
          name: 'Ink Line Art',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          clippingMask: false,
          dataUrl: blankUrl,
        },
      ],
    };
    newFrame.thumbnailDataUrl = await createFrameThumbnail(newFrame, project.manifest);

    const insertAt = currentFrameIndex + 1;
    const nextFrames = [
      ...project.frames.slice(0, insertAt),
      newFrame,
      ...project.frames.slice(insertAt),
    ];
    setProject((p) => ({
      ...p,
      manifest: {
        ...p.manifest,
        frameCount: nextFrames.length,
        updatedAt: Date.now(),
      },
      frames: nextFrames,
    }));
    setCurrentFrameIndex(insertAt);
    setActiveLayerId(newLayerId);
  };

  const handleDuplicateFrame = (index: number) => {
    pushHistory(project.frames, currentFrameIndex, activeLayerId);
    const src = project.frames[index];
    const clone: FrameData = {
      ...src,
      id: generateId('frame'),
      layers: src.layers.map((l) => ({ ...l, id: generateId('layer') })),
    };
    const nextFrames = [
      ...project.frames.slice(0, index + 1),
      clone,
      ...project.frames.slice(index + 1),
    ];
    setProject((p) => ({
      ...p,
      manifest: {
        ...p.manifest,
        frameCount: nextFrames.length,
        updatedAt: Date.now(),
      },
      frames: nextFrames,
    }));
    setCurrentFrameIndex(index + 1);
  };

  const handleCopyFrame = (index: number) => {
    const src = project.frames[index];
    setCopiedFrame({
      ...src,
      layers: src.layers.map((l) => ({ ...l })),
    });
  };

  const handlePasteFrameAfter = (index: number) => {
    if (!copiedFrame) return;
    pushHistory(project.frames, currentFrameIndex, activeLayerId);
    const clone: FrameData = {
      ...copiedFrame,
      id: generateId('frame'),
      layers: copiedFrame.layers.map((l) => ({ ...l, id: generateId('layer') })),
    };
    const nextFrames = [
      ...project.frames.slice(0, index + 1),
      clone,
      ...project.frames.slice(index + 1),
    ];
    setProject((p) => ({
      ...p,
      manifest: {
        ...p.manifest,
        frameCount: nextFrames.length,
        updatedAt: Date.now(),
      },
      frames: nextFrames,
    }));
    setCurrentFrameIndex(index + 1);
  };

  const handleDeleteFrame = (index: number) => {
    if (project.frames.length <= 1) return;
    pushHistory(project.frames, currentFrameIndex, activeLayerId);
    const nextFrames = project.frames.filter((_, i) => i !== index);
    const nextIdx = Math.min(index, nextFrames.length - 1);
    setProject((p) => ({
      ...p,
      manifest: {
        ...p.manifest,
        frameCount: nextFrames.length,
        updatedAt: Date.now(),
      },
      frames: nextFrames,
    }));
    setCurrentFrameIndex(nextIdx);
  };

  const handleChangeHold = (index: number, holdCount: number) => {
    pushHistory(project.frames, currentFrameIndex, activeLayerId);
    setProject((p) => ({
      ...p,
      manifest: { ...p.manifest, updatedAt: Date.now() },
      frames: p.frames.map((f, i) => (i === index ? { ...f, holdCount } : f)),
    }));
  };

  // Layer operations (unlimited layers!)
  const updateCurrentFrameLayers = async (
    updater: (layers: LayerData[]) => LayerData[],
    nextActiveId?: string
  ) => {
    pushHistory(project.frames, currentFrameIndex, activeLayerId);
    const nextLayers = updater(currentFrame.layers);
    const updatedFrame: FrameData = { ...currentFrame, layers: nextLayers };
    updatedFrame.thumbnailDataUrl = await createFrameThumbnail(
      updatedFrame,
      project.manifest
    );
    const nextFrames = project.frames.map((f, i) =>
      i === currentFrameIndex ? updatedFrame : f
    );
    setProject((p) => ({
      ...p,
      manifest: {
        ...p.manifest,
        thumbnailDataUrl:
          currentFrameIndex === 0
            ? updatedFrame.thumbnailDataUrl
            : p.manifest.thumbnailDataUrl,
        updatedAt: Date.now(),
      },
      frames: nextFrames,
    }));
    if (nextActiveId) setActiveLayerId(nextActiveId);
  };

  const handleAddLayer = () => {
    const newId = generateId('layer');
    const blankUrl = createBlankLayerDataUrl(
      project.manifest.width,
      project.manifest.height
    );
    updateCurrentFrameLayers(
      (layers) => [
        ...layers,
        {
          id: newId,
          name: `Layer ${layers.length + 1}`,
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          clippingMask: false,
          dataUrl: blankUrl,
        },
      ],
      newId
    );
  };

  const handleDeleteLayer = (id: string) => {
    if (currentFrame.layers.length <= 1) return;
    const filtered = currentFrame.layers.filter((l) => l.id !== id);
    if (filtered[0]?.clippingMask) filtered[0] = { ...filtered[0], clippingMask: false };
    updateCurrentFrameLayers(
      () => filtered,
      filtered[filtered.length - 1].id
    );
  };

  const handleDuplicateLayer = (id: string) => {
    const idx = currentFrame.layers.findIndex((l) => l.id === id);
    if (idx < 0) return;
    const src = currentFrame.layers[idx];
    const newId = generateId('layer');
    const clone: LayerData = {
      ...src,
      id: newId,
      name: `${src.name} Copy`,
      clippingMask: false,
    };
    updateCurrentFrameLayers(
      (layers) => [...layers.slice(0, idx + 1), clone, ...layers.slice(idx + 1)],
      newId
    );
  };

  const handleMoveLayer = (id: string, dir: 'up' | 'down') => {
    const idx = currentFrame.layers.findIndex((l) => l.id === id);
    if (idx < 0) return;
    const target = dir === 'up' ? idx + 1 : idx - 1;
    if (target < 0 || target >= currentFrame.layers.length) return;
    updateCurrentFrameLayers((layers) => {
      const next = [...layers];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      if (next[0]?.clippingMask) next[0] = { ...next[0], clippingMask: false };
      return next;
    });
  };

  const handleMergeDown = async (id: string) => {
    const idx = currentFrame.layers.findIndex((l) => l.id === id);
    if (idx <= 0) return;
    const top = currentFrame.layers[idx];
    const bottom = currentFrame.layers[idx - 1];
    const canvas = document.createElement('canvas');
    canvas.width = project.manifest.width;
    canvas.height = project.manifest.height;
    const ctx = canvas.getContext('2d')!;
    const [bImg, tImg] = await Promise.all([
      loadImageCached(bottom.dataUrl),
      loadImageCached(top.dataUrl),
    ]);
    if (bImg) ctx.drawImage(bImg, 0, 0);
    if (tImg) {
      ctx.save();
      ctx.globalAlpha = top.opacity;
      ctx.globalCompositeOperation = top.clippingMask
        ? 'source-atop'
        : mapBlendMode(top.blendMode);
      ctx.drawImage(tImg, 0, 0);
      ctx.restore();
    }
    const mergedUrl = canvas.toDataURL('image/png');
    await updateCurrentFrameLayers(
      (layers) =>
        layers
          .filter((l) => l.id !== id)
          .map((l) => (l.id === bottom.id ? { ...l, dataUrl: mergedUrl } : l)),
      bottom.id
    );
  };

  const handleImportImageToLayer = async (file: File) => {
    const dataUrl = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsDataURL(file);
    });
    const img = await loadImageCached(dataUrl);
    if (!img) return;
    const canvas = document.createElement('canvas');
    canvas.width = project.manifest.width;
    canvas.height = project.manifest.height;
    const ctx = canvas.getContext('2d')!;
    const scale = Math.min(
      project.manifest.width / img.width,
      project.manifest.height / img.height
    );
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    ctx.drawImage(
      img,
      (project.manifest.width - drawW) / 2,
      (project.manifest.height - drawH) / 2,
      drawW,
      drawH
    );

    const newId = generateId('layer');
    await updateCurrentFrameLayers(
      (layers) => [
        ...layers,
        {
          id: newId,
          name: file.name.slice(0, 24) || 'Imported Image',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          clippingMask: false,
          dataUrl: canvas.toDataURL('image/png'),
        },
      ],
      newId
    );
  };

  const handleSelectBrush = (id: BrushId) => {
    const preset = getBrushPreset(id);
    setBrushSettings((s) => ({
      ...s,
      brushId: id,
      size: preset.defaultSize,
      opacity: preset.defaultOpacity,
      softness: preset.defaultSoftness,
      stabilization: preset.defaultStabilization,
    }));
  };

  const handleSelectEraser = (id: EraserId) => {
    const preset = getBrushPreset(id);
    setBrushSettings((s) => ({
      ...s,
      eraserId: id,
      size: preset.defaultSize,
      opacity: preset.defaultOpacity,
      softness: preset.defaultSoftness,
      stabilization: preset.defaultStabilization,
    }));
  };

  const handleAddAudioTrack = (track: AudioTrackData) => {
    setProject((p) => ({
      ...p,
      manifest: { ...p.manifest, updatedAt: Date.now() },
      audioTracks: [...p.audioTracks, track],
    }));
  };

  const handleBack = async () => {
    await saveLocalProject(project);
    onSyncManifest(project);
    onBackToGallery(project);
  };

  const zoomPercent = Math.round(transform.scale * 100);
  const rotationDeg = Math.round(((transform.rotation * 180) / Math.PI) % 360);

  return (
    <div className="fixed inset-0 bg-[#111215] text-[#F4F5F7] flex flex-col overflow-hidden">
      {/* Compact Top Studio Bar */}
      <header className="relative z-40 h-12 px-1.5 sm:px-3 bg-[#1A1C22]/90 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-1 sm:gap-2">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back to project gallery"
            className="min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl flex items-center justify-center text-[#C9CDD6] hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="hidden sm:inline text-sm font-semibold text-[#F4F5F7] truncate max-w-[200px]">
            {project.manifest.title}
          </span>
        </div>

        {/* Center Undo / Redo + View Reset */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyPastRef.current.length === 0}
            aria-label={`Undo (${historyPastRef.current.length} steps available)`}
            data-history-ver={historyVersion}
            className="min-h-[36px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl flex items-center justify-center text-[#F4F5F7] hover:bg-white/10 disabled:opacity-30 transition-colors"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyFutureRef.current.length === 0}
            aria-label="Redo"
            className="min-h-[36px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl flex items-center justify-center text-[#F4F5F7] hover:bg-white/10 disabled:opacity-30 transition-colors"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              setTransform({ x: 0, y: 0, scale: 0.75, rotation: 0 })
            }
            aria-label="Reset canvas zoom and rotation"
            title="Reset zoom and rotation"
            className="hidden sm:flex min-h-[36px] px-2.5 rounded-xl bg-[#111215] border border-white/10 items-center gap-1.5 text-[11px] font-mono text-[#9CA3AF] hover:text-white"
          >
            <RotateCcw className="w-3 h-3" />
            <span>
              {zoomPercent}% · {rotationDeg}°
            </span>
          </button>
        </div>

        {/* Right Quick Studio Toggles + Export */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          {/* Onion Skin */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOnionPopoverOpen((v) => !v)}
              aria-label="Onion skin settings"
              aria-pressed={onionSkin.enabled}
              className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
                onionSkin.enabled
                  ? 'bg-[#FF5A36]/20 text-[#FF5A36]'
                  : 'text-[#9CA3AF] hover:text-white hover:bg-white/10'
              }`}
            >
              <Frame className="w-4 h-4" />
            </button>

            {onionPopoverOpen && (
              <div
                className="fixed right-3 top-14 z-50 w-64 bg-[#1A1C22]/95 backdrop-blur-md border border-white/15 rounded-2xl p-4 shadow-2xl space-y-3"
                role="dialog"
                aria-label="Onion skinning controls"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F4F5F7]">
                    Onion Skinning
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setOnionSkin((s) => ({ ...s, enabled: !s.enabled }))
                    }
                    className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                      onionSkin.enabled
                        ? 'bg-[#FF5A36] text-white'
                        : 'bg-[#242730] text-[#9CA3AF]'
                    }`}
                  >
                    {onionSkin.enabled ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-rose-400">Frames Before (Pink)</span>
                    <span className="font-mono">{onionSkin.beforeCount}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={3}
                    value={onionSkin.beforeCount}
                    aria-label="Onion skin frames before"
                    onChange={(e) =>
                      setOnionSkin((s) => ({
                        ...s,
                        beforeCount: Number(e.target.value),
                      }))
                    }
                    className="w-full studio-range"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-emerald-400">Frames After (Green)</span>
                    <span className="font-mono">{onionSkin.afterCount}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={3}
                    value={onionSkin.afterCount}
                    aria-label="Onion skin frames after"
                    onChange={(e) =>
                      setOnionSkin((s) => ({
                        ...s,
                        afterCount: Number(e.target.value),
                      }))
                    }
                    className="w-full studio-range"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[#9CA3AF]">
                    <span>Ghost Opacity</span>
                    <span className="font-mono">
                      {Math.round(onionSkin.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={80}
                    value={Math.round(onionSkin.opacity * 100)}
                    aria-label="Onion skin opacity"
                    onChange={(e) =>
                      setOnionSkin((s) => ({
                        ...s,
                        opacity: Number(e.target.value) / 100,
                      }))
                    }
                    className="w-full studio-range"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Grid Toggle */}
          <button
            type="button"
            onClick={() =>
              setGridMode((m) =>
                m === 'none' ? 'thirds' : m === 'thirds' ? 'square' : 'none'
              )
            }
            aria-label={`Overlay grid: ${gridMode}`}
            title={`Grid: ${gridMode}`}
            className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
              gridMode !== 'none'
                ? 'bg-[#FF5A36]/20 text-[#FF5A36]'
                : 'text-[#9CA3AF] hover:text-white hover:bg-white/10'
            }`}
          >
            <Grid3x3 className="w-4 h-4" />
          </button>

          {/* Reference Box Toggle */}
          <button
            type="button"
            onClick={() => setReferenceOpen((v) => !v)}
            aria-label="Toggle floating reference window"
            aria-pressed={referenceOpen}
            className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
              referenceOpen
                ? 'bg-[#FF5A36]/20 text-[#FF5A36]'
                : 'text-[#9CA3AF] hover:text-white hover:bg-white/10'
            }`}
          >
            <Sparkles className="w-4 h-4" />
          </button>

          {/* Layers Drawer Toggle */}
          <button
            type="button"
            onClick={() => setLayersDrawerOpen((v) => !v)}
            aria-label="Toggle layers drawer"
            aria-expanded={layersDrawerOpen}
            className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
              layersDrawerOpen
                ? 'bg-[#FF5A36]/20 text-[#FF5A36]'
                : 'text-[#9CA3AF] hover:text-white hover:bg-white/10'
            }`}
          >
            <Layers className="w-4 h-4" />
          </button>

          {/* Export Button */}
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            aria-label="Export animation"
            className="min-h-[38px] px-3 rounded-xl bg-[#FF5A36] hover:bg-[#ff6d4d] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </header>

      {/* Main Canvas + Collapsible Left Tool Rail */}
      <div className="relative flex-1 flex overflow-hidden">
        {/* Collapse/Expand Rail Handle */}
        <button
          type="button"
          onClick={() => setRailVisible((v) => !v)}
          aria-label={railVisible ? 'Hide drawing toolbar' : 'Show drawing toolbar'}
          className="fixed left-2 top-14 z-40 w-9 h-9 rounded-xl bg-[#1A1C22]/90 border border-white/15 flex items-center justify-center text-[#C9CDD6] hover:text-white shadow-lg"
        >
          {railVisible ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>

        {/* Collapsible Left Tool Rail */}
        {railVisible && (
          <nav
            aria-label="Drawing tools"
            className="fixed left-2 top-25 z-35 bg-[#1A1C22]/92 backdrop-blur-md border border-white/15 rounded-2xl p-1.5 flex flex-col items-center gap-1 shadow-2xl max-h-[calc(100vh-230px)] overflow-y-auto studio-scroll"
          >
            {/* Tool Settings Popover Trigger */}
            <button
              type="button"
              onClick={() => setBrushDrawerOpen((v) => !v)}
              aria-label="Open brush and tool settings"
              aria-expanded={brushDrawerOpen}
              className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
                brushDrawerOpen
                  ? 'bg-[#FF5A36]/20 text-[#FF5A36]'
                  : 'text-[#9CA3AF] hover:text-white hover:bg-white/10'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            <div className="w-6 h-px bg-white/10 my-0.5" />

            {(
              [
                { id: 'brush', label: 'Brush & Pen', icon: Brush },
                { id: 'eraser', label: 'Eraser', icon: Eraser },
                { id: 'lasso', label: 'Lasso Selection', icon: Lasso },
                { id: 'fill', label: 'Paint Bucket', icon: PaintBucket },
                { id: 'shape', label: 'Shape & Ruler', icon: Shapes },
                { id: 'smudge', label: 'Smudge & Blur', icon: Wind },
                { id: 'text', label: 'Text Tool', icon: Type },
                { id: 'eyedropper', label: 'Eyedropper', icon: Pipette },
              ] as { id: ToolId; label: string; icon: React.FC<{ className?: string }> }[]
            ).map((tool) => {
              const Icon = tool.icon;
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    if (active && (tool.id === 'brush' || tool.id === 'eraser' || tool.id === 'shape' || tool.id === 'fill' || tool.id === 'text')) {
                      setBrushDrawerOpen((v) => !v);
                    } else {
                      setActiveTool(tool.id);
                    }
                  }}
                  aria-label={tool.label}
                  aria-pressed={active}
                  title={tool.label}
                  className={`min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center transition-colors ${
                    active
                      ? 'bg-[#FF5A36] text-white shadow-md shadow-[#FF5A36]/30'
                      : 'text-[#C9CDD6] hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}

            <div className="w-6 h-px bg-white/10 my-0.5" />

            {/* Color Swatch Button */}
            <button
              type="button"
              onClick={() => setColorPickerOpen((v) => !v)}
              aria-label="Open color wheel and palette"
              className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center hover:bg-white/10"
            >
              <span
                className="w-6 h-6 rounded-full border-2 border-white shadow"
                style={{ backgroundColor: brushSettings.color }}
              />
            </button>
          </nav>
        )}

        {/* Full-Viewport Drawing Canvas */}
        <DrawingCanvas
          manifest={project.manifest}
          frames={project.frames}
          currentFrameIndex={currentFrameIndex}
          activeLayerId={activeLayerId}
          activeTool={activeTool}
          brushSettings={brushSettings}
          onionSkin={onionSkin}
          gridMode={gridMode}
          isPlaying={isPlaying}
          transform={transform}
          copiedSelectionUrl={copiedSelectionUrl}
          onChangeTransform={setTransform}
          onCommitLayerDataUrl={handleCommitLayerDataUrl}
          onPickColor={(hex) => {
            setBrushSettings((s) => ({ ...s, color: hex }));
            setActiveTool('brush');
          }}
          onCopySelection={(url) => setCopiedSelectionUrl(url)}
        />

        {/* Quick 1-Tap Character Palette Bar at bottom of canvas */}
        {!isPlaying && !audioStudioOpen && (
          <div
            aria-label="Character color palette bar"
            className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-25 bg-[#1A1C22]/85 backdrop-blur-md border border-white/10 rounded-xl px-2 py-1 flex items-center gap-1 sm:gap-1.5 shadow-lg max-w-[94vw] overflow-x-auto studio-scroll"
          >
            {project.manifest.palette.map((hex) => {
              const active = brushSettings.color.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Use palette color ${hex}`}
                  onClick={() =>
                    setBrushSettings((s) => ({ ...s, color: hex }))
                  }
                  className={`w-5 h-5 sm:w-6 sm:h-6 rounded-lg border shrink-0 transition-transform ${
                    active
                      ? 'border-[#FF5A36] scale-110 ring-1 ring-[#FF5A36]'
                      : 'border-white/20 hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
            <button
              type="button"
              aria-label="Open color wheel"
              onClick={() => setColorPickerOpen((v) => !v)}
              className="px-2 h-5 sm:h-6 rounded-lg bg-[#242730] hover:bg-[#2d313c] text-[11px] font-medium text-[#C9CDD6] whitespace-nowrap shrink-0"
            >
              Wheel
            </button>
          </div>
        )}
      </div>

      {/* Collapsible Brush & Tool Drawer */}
      <BrushDrawer
        open={brushDrawerOpen}
        activeTool={activeTool}
        settings={brushSettings}
        onUpdateSettings={(patch) =>
          setBrushSettings((s) => ({ ...s, ...patch }))
        }
        onSelectBrush={handleSelectBrush}
        onSelectEraser={handleSelectEraser}
        onClose={() => setBrushDrawerOpen(false)}
      />

      {/* Interactive Color Wheel & Saved Palette */}
      <ColorPickerPopover
        open={colorPickerOpen}
        color={brushSettings.color}
        palette={project.manifest.palette}
        onChangeColor={(hex) =>
          setBrushSettings((s) => ({ ...s, color: hex }))
        }
        onAddPaletteColor={(hex) => {
          if (project.manifest.palette.includes(hex)) return;
          setProject((p) => ({
            ...p,
            manifest: {
              ...p.manifest,
              palette: [...p.manifest.palette, hex].slice(0, 32),
              updatedAt: Date.now(),
            },
          }));
        }}
        onRemovePaletteColor={(hex) => {
          setProject((p) => ({
            ...p,
            manifest: {
              ...p.manifest,
              palette: p.manifest.palette.filter((c) => c !== hex),
              updatedAt: Date.now(),
            },
          }));
        }}
        onClose={() => setColorPickerOpen(false)}
      />

      {/* Collapsible Unlimited Layers Drawer */}
      <LayersDrawer
        open={layersDrawerOpen}
        layers={currentFrame?.layers || []}
        activeLayerId={activeLayerId}
        onSelectLayer={setActiveLayerId}
        onAddLayer={handleAddLayer}
        onDeleteLayer={handleDeleteLayer}
        onDuplicateLayer={handleDuplicateLayer}
        onMoveLayer={handleMoveLayer}
        onMergeDown={handleMergeDown}
        onUpdateLayer={(id, patch) => {
          updateCurrentFrameLayers((layers) =>
            layers.map((l) => (l.id === id ? { ...l, ...patch } : l))
          );
        }}
        onImportImageToLayer={handleImportImageToLayer}
        onClose={() => setLayersDrawerOpen(false)}
      />

      {/* Floating Reference Window */}
      <ReferenceBox
        open={referenceOpen}
        imageDataUrl={project.referenceImageDataUrl}
        onChangeImage={(dataUrl) =>
          setProject((p) => ({
            ...p,
            referenceImageDataUrl: dataUrl,
            manifest: { ...p.manifest, updatedAt: Date.now() },
          }))
        }
        onClose={() => setReferenceOpen(false)}
      />

      {/* Bottom Timeline OR Upgraded Multi-Track Audio Studio Sheet */}
      {audioStudioOpen ? (
        <AudioStudioSheet
          open={audioStudioOpen}
          frames={project.frames}
          currentFrameIndex={currentFrameIndex}
          fps={project.manifest.fps}
          isPlaying={isPlaying}
          audioTracks={project.audioTracks}
          audioLanes={audioLanes}
          masterMuted={masterMuted}
          onToggleMasterMute={() => setMasterMuted((m) => !m)}
          onSelectFrame={(idx) => {
            setIsPlaying(false);
            setCurrentFrameIndex(idx);
          }}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onSkipStart={() => {
            setIsPlaying(false);
            setCurrentFrameIndex(0);
          }}
          onSkipEnd={() => {
            setIsPlaying(false);
            setCurrentFrameIndex(Math.max(0, project.frames.length - 1));
          }}
          onAddAudioClip={handleAddAudioTrack}
          onUpdateAudioClip={(id, patch) =>
            setProject((p) => ({
              ...p,
              manifest: { ...p.manifest, updatedAt: Date.now() },
              audioTracks: p.audioTracks.map((t) =>
                t.id === id ? { ...t, ...patch } : t
              ),
            }))
          }
          onDeleteAudioClip={(id) =>
            setProject((p) => ({
              ...p,
              manifest: { ...p.manifest, updatedAt: Date.now() },
              audioTracks: p.audioTracks.filter((t) => t.id !== id),
            }))
          }
          onReplaceAudioClipWithSplit={(originalId, part1, part2) =>
            setProject((p) => ({
              ...p,
              manifest: { ...p.manifest, updatedAt: Date.now() },
              audioTracks: p.audioTracks.flatMap((t) =>
                t.id === originalId ? [part1, part2] : [t]
              ),
            }))
          }
          onUpdateLane={(laneIdx, patch) =>
            setProject((p) => {
              const base = p.audioLanes?.length ? p.audioLanes : defaultLanes;
              return {
                ...p,
                manifest: { ...p.manifest, updatedAt: Date.now() },
                audioLanes: base.map((l, idx) =>
                  idx === laneIdx ? { ...l, ...patch } : l
                ),
              };
            })
          }
          onAddLane={() =>
            setProject((p) => {
              const base = p.audioLanes?.length ? p.audioLanes : defaultLanes;
              return {
                ...p,
                manifest: { ...p.manifest, updatedAt: Date.now() },
                audioLanes: [
                  ...base,
                  {
                    id: `lane-${base.length + 1}`,
                    volume: 1,
                    muted: false,
                    locked: false,
                  },
                ],
              };
            })
          }
          onClose={() => setAudioStudioOpen(false)}
        />
      ) : (
        <TimelineDock
          frames={project.frames}
          currentFrameIndex={currentFrameIndex}
          fps={project.manifest.fps}
          isPlaying={isPlaying}
          loop={loop}
          hasCopiedFrame={copiedFrame !== null}
          audioTracks={project.audioTracks}
          onSelectFrame={(idx) => {
            setIsPlaying(false);
            setCurrentFrameIndex(idx);
          }}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onToggleLoop={() => setLoop((l) => !l)}
          onAddBlankFrame={handleAddBlankFrame}
          onDuplicateFrame={handleDuplicateFrame}
          onCopyFrame={handleCopyFrame}
          onPasteFrameAfter={handlePasteFrameAfter}
          onDeleteFrame={handleDeleteFrame}
          onChangeHold={handleChangeHold}
          onOpenAudioStudio={() => {
            setRailVisible(false);
            setBrushDrawerOpen(false);
            setLayersDrawerOpen(false);
            setColorPickerOpen(false);
            setAudioStudioOpen(true);
          }}
        />
      )}

      {/* Export Movie Modal */}
      <ExportModal
        open={exportOpen}
        project={project}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
};
