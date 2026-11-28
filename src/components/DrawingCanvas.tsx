import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, ClipboardPaste, RotateCw, Trash2, X } from 'lucide-react';
import type {
  BrushSettings,
  FrameData,
  GridMode,
  OnionSkinSettings,
  Point2D,
  ProjectManifest,
  SelectionState,
  ToolId,
  ViewportTransform,
} from '../types/studio';
import { renderBrushSegment } from '../utils/brushes';
import {
  computePolygonBounds,
  computeTwoFingerTransform,
  floodFillBuffer,
  hexToRgba,
  isPointInPolygon,
  screenToCanvas,
  stabilizePoint,
} from '../utils/canvasMath';
import { compositeFrameToCanvas, loadImageCached, renderOnionSkinLayer } from '../utils/compositor';

interface DrawingCanvasProps {
  manifest: ProjectManifest;
  frames: FrameData[];
  currentFrameIndex: number;
  activeLayerId: string;
  activeTool: ToolId;
  brushSettings: BrushSettings;
  onionSkin: OnionSkinSettings;
  gridMode: GridMode;
  isPlaying: boolean;
  transform: ViewportTransform;
  copiedSelectionUrl: string | null;
  onChangeTransform: (t: ViewportTransform) => void;
  onCommitLayerDataUrl: (layerId: string, dataUrl: string) => void;
  onPickColor: (hex: string) => void;
  onCopySelection: (imageDataUrl: string) => void;
}

export const DrawingCanvas: React.FC<DrawingCanvasProps> = ({
  manifest,
  frames,
  currentFrameIndex,
  activeLayerId,
  activeTool,
  brushSettings,
  onionSkin,
  gridMode,
  isPlaying,
  transform,
  copiedSelectionUrl,
  onChangeTransform,
  onCommitLayerDataUrl,
  onPickColor,
  onCopySelection,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveLayerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const onionCacheRef = useRef<{ key: string; before: HTMLCanvasElement[]; after: HTMLCanvasElement[] }>({
    key: '',
    before: [],
    after: [],
  });

  // Pointer & gesture refs
  const activePointersRef = useRef<Map<number, Point2D>>(new Map());
  const gestureStartRef = useRef<{
    p1: Point2D;
    p2: Point2D;
    transform: ViewportTransform;
  } | null>(null);
  const spacePanRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );
  const spacePressedRef = useRef(false);

  // Stroke state
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<Point2D | null>(null);
  const shapeStartRef = useRef<Point2D | null>(null);
  const shapeEndRef = useRef<Point2D | null>(null);
  const lassoPointsRef = useRef<Point2D[]>([]);

  // Selection & Text drafts
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const selectionImgRef = useRef<HTMLImageElement | null>(null);
  const selectionDragRef = useRef<{
    mode: 'move' | 'scale' | 'rotate';
    startCanvasPt: Point2D;
    origSelection: SelectionState;
  } | null>(null);

  const [textDraft, setTextDraft] = useState<{
    canvasX: number;
    canvasY: number;
    value: string;
  } | null>(null);

  const currentFrame = frames[currentFrameIndex] || frames[0];
  const activeLayer =
    currentFrame?.layers.find((l) => l.id === activeLayerId) || currentFrame?.layers[0];

  // Auto-fit canvas inside viewport on initial open, dimension change, or viewport resize
  const hasManualTransformRef = useRef(false);
  useEffect(() => {
    hasManualTransformRef.current = false;
  }, [manifest.id, manifest.width, manifest.height]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const fitToViewport = () => {
      if (hasManualTransformRef.current) return;
      const rect = vp.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const pad = rect.width < 500 ? 16 : 36;
      const fitScale = Math.min(
        (rect.width - pad) / manifest.width,
        (rect.height - pad) / manifest.height,
        1.2
      );
      onChangeTransform({
        x: 0,
        y: 0,
        scale: Math.max(0.15, Math.round(fitScale * 1000) / 1000),
        rotation: 0,
      });
    };
    fitToViewport();
    const ro = new ResizeObserver(fitToViewport);
    ro.observe(vp);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest.id, manifest.width, manifest.height]);

  // Spacebar pan shortcut on desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        spacePressedRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spacePressedRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Load active layer pixels into offscreen mutable canvas whenever layer or frame changes
  const syncLiveLayerCanvas = useCallback(async () => {
    if (!activeLayer) return;
    const c = document.createElement('canvas');
    c.width = manifest.width;
    c.height = manifest.height;
    const ctx = c.getContext('2d')!;
    const img = await loadImageCached(activeLayer.dataUrl);
    if (img) ctx.drawImage(img, 0, 0);
    liveLayerCanvasRef.current = c;
  }, [activeLayer, manifest.width, manifest.height]);

  // Redraw display & onion skin overlays
  const redrawArtboard = useCallback(
    async (useLiveOverride = false) => {
      const display = displayCanvasRef.current;
      const overlay = overlayCanvasRef.current;
      if (!display || !overlay || !currentFrame) return;

      await compositeFrameToCanvas(display, currentFrame, manifest, {
        includeBackground: true,
        liveLayerOverride:
          useLiveOverride && liveLayerCanvasRef.current && activeLayer
            ? { layerId: activeLayer.id, canvas: liveLayerCanvasRef.current }
            : undefined,
      });

      if (overlay.width !== manifest.width) overlay.width = manifest.width;
      if (overlay.height !== manifest.height) overlay.height = manifest.height;
      const oCtx = overlay.getContext('2d')!;
      oCtx.clearRect(0, 0, manifest.width, manifest.height);

      // Onion skinning (only when paused/drawing)
      if (onionSkin.enabled && !isPlaying) {
        const cacheKey = `${currentFrameIndex}:${frames
          .map((f) => f.id + ':' + f.layers.map((l) => l.dataUrl.length).join(','))
          .join('|')}:${onionSkin.beforeCount}:${onionSkin.afterCount}`;

        if (onionCacheRef.current.key !== cacheKey) {
          const before: HTMLCanvasElement[] = [];
          const after: HTMLCanvasElement[] = [];
          for (let b = 1; b <= onionSkin.beforeCount; b++) {
            const idx = currentFrameIndex - b;
            if (idx >= 0) {
              before.push(await renderOnionSkinLayer(frames[idx], manifest, '#F43F5E'));
            }
          }
          for (let a = 1; a <= onionSkin.afterCount; a++) {
            const idx = currentFrameIndex + a;
            if (idx < frames.length) {
              after.push(await renderOnionSkinLayer(frames[idx], manifest, '#10B981'));
            }
          }
          onionCacheRef.current = { key: cacheKey, before, after };
        }

        onionCacheRef.current.before.forEach((c, idx) => {
          oCtx.save();
          oCtx.globalAlpha = onionSkin.opacity / (idx + 1);
          oCtx.drawImage(c, 0, 0);
          oCtx.restore();
        });
        onionCacheRef.current.after.forEach((c, idx) => {
          oCtx.save();
          oCtx.globalAlpha = onionSkin.opacity / (idx + 1);
          oCtx.drawImage(c, 0, 0);
          oCtx.restore();
        });
      }

      // Shape / Ruler live preview
      if (shapeStartRef.current && shapeEndRef.current && activeTool === 'shape') {
        const s = shapeStartRef.current;
        const e = shapeEndRef.current;
        oCtx.save();
        oCtx.strokeStyle = brushSettings.color;
        oCtx.globalAlpha = Math.max(0.4, brushSettings.opacity);
        oCtx.lineWidth = brushSettings.size;
        oCtx.lineCap = 'round';
        oCtx.beginPath();
        if (brushSettings.shapeType === 'line') {
          oCtx.moveTo(s.x, s.y);
          oCtx.lineTo(e.x, e.y);
        } else if (brushSettings.shapeType === 'rectangle') {
          oCtx.rect(s.x, s.y, e.x - s.x, e.y - s.y);
        } else {
          const r = Math.hypot(e.x - s.x, e.y - s.y);
          oCtx.arc(s.x, s.y, r, 0, Math.PI * 2);
        }
        oCtx.stroke();
        oCtx.restore();
      }

      // Lasso freehand path preview
      if (lassoPointsRef.current.length > 1) {
        const pts = lassoPointsRef.current;
        oCtx.save();
        oCtx.strokeStyle = '#FF5A36';
        oCtx.lineWidth = 2 / Math.max(0.25, transform.scale);
        oCtx.setLineDash([6, 4]);
        oCtx.beginPath();
        oCtx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) oCtx.lineTo(pts[i].x, pts[i].y);
        oCtx.stroke();
        oCtx.restore();
      }

      // Active Floating Lasso Selection
      if (selection && selectionImgRef.current) {
        const { bounds, offsetX, offsetY, scaleX, scaleY, rotation } = selection;
        const cx = bounds.x + bounds.width / 2 + offsetX;
        const cy = bounds.y + bounds.height / 2 + offsetY;
        const w = bounds.width * scaleX;
        const h = bounds.height * scaleY;

        oCtx.save();
        oCtx.translate(cx, cy);
        oCtx.rotate(rotation);
        oCtx.drawImage(selectionImgRef.current, -w / 2, -h / 2, w, h);

        // Selection bounding box & corner handles
        const inv = 1 / Math.max(0.25, transform.scale);
        oCtx.strokeStyle = '#FF5A36';
        oCtx.lineWidth = 2 * inv;
        oCtx.setLineDash([6 * inv, 4 * inv]);
        oCtx.strokeRect(-w / 2, -h / 2, w, h);

        oCtx.setLineDash([]);
        oCtx.fillStyle = '#FFFFFF';
        oCtx.strokeStyle = '#FF5A36';
        const hs = 10 * inv;
        // Bottom-right scale handle
        oCtx.fillRect(w / 2 - hs / 2, h / 2 - hs / 2, hs, hs);
        oCtx.strokeRect(w / 2 - hs / 2, h / 2 - hs / 2, hs, hs);
        // Top-center rotate handle
        oCtx.beginPath();
        oCtx.arc(0, -h / 2 - 22 * inv, hs * 0.6, 0, Math.PI * 2);
        oCtx.fill();
        oCtx.stroke();
        oCtx.restore();
      }

      // Grid / Rule of Thirds overlay
      if (gridMode !== 'none' && !isPlaying) {
        oCtx.save();
        if (gridMode === 'thirds') {
          oCtx.strokeStyle = 'rgba(255, 90, 54, 0.45)';
          oCtx.lineWidth = Math.max(1, 1.5 / transform.scale);
          for (let k = 1; k <= 2; k++) {
            const x = (manifest.width * k) / 3;
            const y = (manifest.height * k) / 3;
            oCtx.beginPath();
            oCtx.moveTo(x, 0);
            oCtx.lineTo(x, manifest.height);
            oCtx.stroke();
            oCtx.beginPath();
            oCtx.moveTo(0, y);
            oCtx.lineTo(manifest.width, y);
            oCtx.stroke();
          }
        } else if (gridMode === 'square') {
          const step = Math.max(32, Math.round(Math.min(manifest.width, manifest.height) / 16));
          oCtx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
          oCtx.lineWidth = Math.max(1, 1 / transform.scale);
          for (let x = step; x < manifest.width; x += step) {
            oCtx.beginPath();
            oCtx.moveTo(x, 0);
            oCtx.lineTo(x, manifest.height);
            oCtx.stroke();
          }
          for (let y = step; y < manifest.height; y += step) {
            oCtx.beginPath();
            oCtx.moveTo(0, y);
            oCtx.lineTo(manifest.width, y);
            oCtx.stroke();
          }
        }
        oCtx.restore();
      }
    },
    [
      activeLayer,
      activeTool,
      brushSettings.color,
      brushSettings.opacity,
      brushSettings.shapeType,
      brushSettings.size,
      currentFrame,
      currentFrameIndex,
      frames,
      gridMode,
      isPlaying,
      manifest,
      onionSkin,
      selection,
      transform.scale,
    ]
  );

  useEffect(() => {
    syncLiveLayerCanvas().then(() => redrawArtboard(false));
  }, [syncLiveLayerCanvas, redrawArtboard]);

  const toCanvasPoint = (clientX: number, clientY: number): Point2D => {
    const vp = viewportRef.current;
    if (!vp) return { x: 0, y: 0, t: performance.now() };
    const rect = vp.getBoundingClientRect();
    return screenToCanvas(
      { x: clientX, y: clientY, t: performance.now() },
      rect,
      { width: manifest.width, height: manifest.height },
      transform
    );
  };

  // Commit floating selection back onto active layer
  const commitSelection = async () => {
    if (!selection || !activeLayer || activeLayer.locked) {
      setSelection(null);
      return;
    }
    await syncLiveLayerCanvas();
    const live = liveLayerCanvasRef.current;
    const img = selectionImgRef.current;
    if (live && img) {
      const ctx = live.getContext('2d')!;
      const { bounds, offsetX, offsetY, scaleX, scaleY, rotation } = selection;
      const cx = bounds.x + bounds.width / 2 + offsetX;
      const cy = bounds.y + bounds.height / 2 + offsetY;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotation);
      ctx.drawImage(
        img,
        -(bounds.width * scaleX) / 2,
        -(bounds.height * scaleY) / 2,
        bounds.width * scaleX,
        bounds.height * scaleY
      );
      ctx.restore();
      onCommitLayerDataUrl(activeLayer.id, live.toDataURL('image/png'));
    }
    selectionImgRef.current = null;
    setSelection(null);
  };

  // Paste copied selection onto current frame
  const handlePasteSelectionHere = async () => {
    if (!copiedSelectionUrl) return;
    if (selection) await commitSelection();
    const img = await loadImageCached(copiedSelectionUrl);
    if (!img) return;
    selectionImgRef.current = img;
    setSelection({
      polygon: [],
      bounds: {
        x: Math.round((manifest.width - img.width) / 2),
        y: Math.round((manifest.height - img.height) / 2),
        width: img.width,
        height: img.height,
      },
      imageDataUrl: copiedSelectionUrl,
      offsetX: 0,
      offsetY: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
    });
  };

  // Smudge pixel blending helper
  const applySmudge = (ctx: CanvasRenderingContext2D, from: Point2D, to: Point2D) => {
    const r = Math.max(4, Math.round(brushSettings.size / 2));
    const sx = Math.max(0, Math.min(manifest.width - r * 2, Math.round(from.x - r)));
    const sy = Math.max(0, Math.min(manifest.height - r * 2, Math.round(from.y - r)));
    const patch = document.createElement('canvas');
    patch.width = r * 2;
    patch.height = r * 2;
    const pCtx = patch.getContext('2d')!;
    pCtx.beginPath();
    pCtx.arc(r, r, r, 0, Math.PI * 2);
    pCtx.clip();
    pCtx.drawImage(ctx.canvas, sx, sy, r * 2, r * 2, 0, 0, r * 2, r * 2);

    ctx.save();
    ctx.globalAlpha = Math.max(0.15, brushSettings.opacity * 0.45);
    ctx.drawImage(patch, to.x - r, to.y - r);
    ctx.restore();
  };

  const handlePointerDown = async (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPlaying) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    const screenPt = { x: e.clientX, y: e.clientY, t: performance.now() };
    activePointersRef.current.set(e.pointerId, screenPt);

    // Two-finger gesture activation (Pinch Zoom + Pan + Rotate)
    if (activePointersRef.current.size === 2) {
      isDrawingRef.current = false;
      const pts = Array.from(activePointersRef.current.values());
      gestureStartRef.current = {
        p1: pts[0],
        p2: pts[1],
        transform: { ...transform },
      };
      return;
    }

    // Middle-button or Space+drag pan
    if (e.button === 1 || spacePressedRef.current) {
      spacePanRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        origX: transform.x,
        origY: transform.y,
      };
      return;
    }

    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const canvasPt = toCanvasPoint(e.clientX, e.clientY);

    // Eyedropper samples composited pixel color
    if (activeTool === 'eyedropper') {
      const display = displayCanvasRef.current;
      if (display) {
        const px = Math.max(0, Math.min(manifest.width - 1, Math.floor(canvasPt.x)));
        const py = Math.max(0, Math.min(manifest.height - 1, Math.floor(canvasPt.y)));
        const pixel = display.getContext('2d')!.getImageData(px, py, 1, 1).data;
        const hex = `#${[pixel[0], pixel[1], pixel[2]]
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase()}`;
        onPickColor(hex);
      }
      return;
    }

    if (!activeLayer || activeLayer.locked || !activeLayer.visible) return;
    await syncLiveLayerCanvas();
    const live = liveLayerCanvasRef.current;
    if (!live) return;

    // Text tool places input box
    if (activeTool === 'text') {
      setTextDraft({
        canvasX: Math.max(10, Math.min(manifest.width - 60, canvasPt.x)),
        canvasY: Math.max(30, Math.min(manifest.height - 20, canvasPt.y)),
        value: '',
      });
      return;
    }

    // Paint Bucket Flood Fill
    if (activeTool === 'fill') {
      const ctx = live.getContext('2d')!;
      const imgData = ctx.getImageData(0, 0, manifest.width, manifest.height);
      const rgba = hexToRgba(
        brushSettings.color,
        Math.round(brushSettings.opacity * 255)
      );
      const changed = floodFillBuffer(
        imgData.data,
        manifest.width,
        manifest.height,
        canvasPt.x,
        canvasPt.y,
        rgba,
        brushSettings.fillTolerance
      );
      if (changed) {
        ctx.putImageData(imgData, 0, 0);
        await redrawArtboard(true);
        onCommitLayerDataUrl(activeLayer.id, live.toDataURL('image/png'));
      }
      return;
    }

    // Lasso Selection manipulation or new lasso path
    if (activeTool === 'lasso') {
      if (selection) {
        const { bounds, offsetX, offsetY, scaleX, scaleY } = selection;
        const cx = bounds.x + bounds.width / 2 + offsetX;
        const cy = bounds.y + bounds.height / 2 + offsetY;
        const w = bounds.width * scaleX;
        const h = bounds.height * scaleY;
        const handleRadius = 26 / Math.max(0.25, transform.scale);

        // Rotate handle near top
        const rotHandleX = cx;
        const rotHandleY = cy - h / 2 - 22 / Math.max(0.25, transform.scale);
        if (Math.hypot(canvasPt.x - rotHandleX, canvasPt.y - rotHandleY) <= handleRadius) {
          selectionDragRef.current = {
            mode: 'rotate',
            startCanvasPt: canvasPt,
            origSelection: { ...selection },
          };
          return;
        }
        // Bottom-right scale handle
        if (Math.hypot(canvasPt.x - (cx + w / 2), canvasPt.y - (cy + h / 2)) <= handleRadius) {
          selectionDragRef.current = {
            mode: 'scale',
            startCanvasPt: canvasPt,
            origSelection: { ...selection },
          };
          return;
        }
        // Inside bounding box -> move
        if (
          canvasPt.x >= cx - w / 2 &&
          canvasPt.x <= cx + w / 2 &&
          canvasPt.y >= cy - h / 2 &&
          canvasPt.y <= cy + h / 2
        ) {
          selectionDragRef.current = {
            mode: 'move',
            startCanvasPt: canvasPt,
            origSelection: { ...selection },
          };
          return;
        }
        // Outside -> commit current selection and start new lasso
        await commitSelection();
      }
      lassoPointsRef.current = [canvasPt];
      isDrawingRef.current = true;
      await redrawArtboard(true);
      return;
    }

    // Shape Guide start
    if (activeTool === 'shape') {
      shapeStartRef.current = canvasPt;
      shapeEndRef.current = canvasPt;
      isDrawingRef.current = true;
      return;
    }

    // Brush / Eraser / Smudge stroke start
    isDrawingRef.current = true;
    lastPointRef.current = canvasPt;
    const ctx = live.getContext('2d')!;
    if (activeTool === 'brush' || activeTool === 'eraser') {
      const presetId =
        activeTool === 'eraser' ? brushSettings.eraserId : brushSettings.brushId;
      renderBrushSegment(ctx, presetId, canvasPt, canvasPt, {
        size: brushSettings.size,
        opacity: brushSettings.opacity,
        softness: brushSettings.softness,
        color: brushSettings.color,
      });
      await redrawArtboard(true);
    }
  };

  const handlePointerMove = async (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPlaying) return;
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        t: performance.now(),
      });
    }

    // Two-finger pinch zoom / pan / rotate
    if (activePointersRef.current.size === 2 && gestureStartRef.current && viewportRef.current) {
      hasManualTransformRef.current = true;
      const pts = Array.from(activePointersRef.current.values());
      const rect = viewportRef.current.getBoundingClientRect();
      const nextTransform = computeTwoFingerTransform(
        gestureStartRef.current.p1,
        gestureStartRef.current.p2,
        pts[0],
        pts[1],
        { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
        gestureStartRef.current.transform
      );
      onChangeTransform(nextTransform);
      return;
    }

    // Desktop pan
    if (spacePanRef.current?.active) {
      hasManualTransformRef.current = true;
      onChangeTransform({
        ...transform,
        x: spacePanRef.current.origX + (e.clientX - spacePanRef.current.startX),
        y: spacePanRef.current.origY + (e.clientY - spacePanRef.current.startY),
      });
      return;
    }

    const canvasPt = toCanvasPoint(e.clientX, e.clientY);

    // Dragging selection transform
    if (selectionDragRef.current && selection) {
      const { mode, startCanvasPt, origSelection } = selectionDragRef.current;
      const dx = canvasPt.x - startCanvasPt.x;
      const dy = canvasPt.y - startCanvasPt.y;
      if (mode === 'move') {
        setSelection({
          ...origSelection,
          offsetX: origSelection.offsetX + dx,
          offsetY: origSelection.offsetY + dy,
        });
      } else if (mode === 'scale') {
        const nextScaleX = Math.max(0.2, (origSelection.bounds.width * origSelection.scaleX + dx * 2) / origSelection.bounds.width);
        const nextScaleY = Math.max(0.2, (origSelection.bounds.height * origSelection.scaleY + dy * 2) / origSelection.bounds.height);
        setSelection({
          ...origSelection,
          scaleX: nextScaleX,
          scaleY: nextScaleY,
        });
      } else if (mode === 'rotate') {
        const cx = origSelection.bounds.x + origSelection.bounds.width / 2 + origSelection.offsetX;
        const cy = origSelection.bounds.y + origSelection.bounds.height / 2 + origSelection.offsetY;
        const angle = Math.atan2(canvasPt.y - cy, canvasPt.x - cx) + Math.PI / 2;
        setSelection({
          ...origSelection,
          rotation: angle,
        });
      }
      return;
    }

    if (!isDrawingRef.current) return;

    if (activeTool === 'lasso') {
      lassoPointsRef.current.push(canvasPt);
      await redrawArtboard(true);
      return;
    }

    if (activeTool === 'shape') {
      shapeEndRef.current = canvasPt;
      await redrawArtboard(true);
      return;
    }

    const live = liveLayerCanvasRef.current;
    if (!live || !lastPointRef.current) return;
    const ctx = live.getContext('2d')!;
    const smoothed = stabilizePoint(
      lastPointRef.current,
      canvasPt,
      brushSettings.stabilization
    );

    if (activeTool === 'smudge') {
      applySmudge(ctx, lastPointRef.current, smoothed);
    } else if (activeTool === 'brush' || activeTool === 'eraser') {
      const presetId =
        activeTool === 'eraser' ? brushSettings.eraserId : brushSettings.brushId;
      renderBrushSegment(ctx, presetId, lastPointRef.current, smoothed, {
        size: brushSettings.size,
        opacity: brushSettings.opacity,
        softness: brushSettings.softness,
        color: brushSettings.color,
      });
    }
    lastPointRef.current = smoothed;
    await redrawArtboard(true);
  };

  const handlePointerUp = async (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      gestureStartRef.current = null;
    }
    if (spacePanRef.current) {
      spacePanRef.current = null;
    }
    if (selectionDragRef.current) {
      selectionDragRef.current = null;
      return;
    }
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;

    const live = liveLayerCanvasRef.current;
    if (!live || !activeLayer) return;

    // Finalize Lasso capture
    if (activeTool === 'lasso') {
      const poly = lassoPointsRef.current;
      lassoPointsRef.current = [];
      if (poly.length >= 3) {
        const bounds = computePolygonBounds(poly);
        const cx = Math.max(0, bounds.x);
        const cy = Math.max(0, bounds.y);
        const cw = Math.min(manifest.width - cx, bounds.width);
        const ch = Math.min(manifest.height - cy, bounds.height);
        if (cw > 2 && ch > 2) {
          const cutCanvas = document.createElement('canvas');
          cutCanvas.width = cw;
          cutCanvas.height = ch;
          const cutCtx = cutCanvas.getContext('2d')!;
          const liveCtx = live.getContext('2d')!;
          const srcData = liveCtx.getImageData(cx, cy, cw, ch);
          const cutData = cutCtx.createImageData(cw, ch);

          let hasPixels = false;
          for (let y = 0; y < ch; y++) {
            for (let x = 0; x < cw; x++) {
              if (isPointInPolygon({ x: cx + x, y: cy + y }, poly)) {
                const i = (y * cw + x) * 4;
                if (srcData.data[i + 3] > 0) hasPixels = true;
                cutData.data[i] = srcData.data[i];
                cutData.data[i + 1] = srcData.data[i + 1];
                cutData.data[i + 2] = srcData.data[i + 2];
                cutData.data[i + 3] = srcData.data[i + 3];
                // Clear cut pixels from base layer
                srcData.data[i + 3] = 0;
              }
            }
          }

          if (hasPixels) {
            liveCtx.putImageData(srcData, cx, cy);
            cutCtx.putImageData(cutData, 0, 0);
            const url = cutCanvas.toDataURL('image/png');
            selectionImgRef.current = await loadImageCached(url);
            onCommitLayerDataUrl(activeLayer.id, live.toDataURL('image/png'));
            setSelection({
              polygon: poly,
              bounds: { x: cx, y: cy, width: cw, height: ch },
              imageDataUrl: url,
              offsetX: 0,
              offsetY: 0,
              scaleX: 1,
              scaleY: 1,
              rotation: 0,
            });
          }
        }
      }
      await redrawArtboard(true);
      return;
    }

    // Finalize Shape Guide onto active layer
    if (activeTool === 'shape' && shapeStartRef.current && shapeEndRef.current) {
      const s = shapeStartRef.current;
      const end = shapeEndRef.current;
      shapeStartRef.current = null;
      shapeEndRef.current = null;
      const ctx = live.getContext('2d')!;
      ctx.save();
      ctx.strokeStyle = brushSettings.color;
      ctx.globalAlpha = brushSettings.opacity;
      ctx.lineWidth = brushSettings.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (brushSettings.shapeType === 'line') {
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(end.x, end.y);
      } else if (brushSettings.shapeType === 'rectangle') {
        ctx.rect(s.x, s.y, end.x - s.x, end.y - s.y);
      } else {
        const r = Math.hypot(end.x - s.x, end.y - s.y);
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      }
      ctx.stroke();
      ctx.restore();
      await redrawArtboard(true);
      onCommitLayerDataUrl(activeLayer.id, live.toDataURL('image/png'));
      return;
    }

    onCommitLayerDataUrl(activeLayer.id, live.toDataURL('image/png'));
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    hasManualTransformRef.current = true;
    const zoomFactor = e.deltaY < 0 ? 1.09 : 0.92;
    const nextScale = Math.min(8, Math.max(0.2, transform.scale * zoomFactor));
    onChangeTransform({ ...transform, scale: nextScale });
  };

  const commitTextOverlay = async () => {
    if (!textDraft || !activeLayer || !textDraft.value.trim()) {
      setTextDraft(null);
      return;
    }
    await syncLiveLayerCanvas();
    const live = liveLayerCanvasRef.current;
    if (!live) return;
    const ctx = live.getContext('2d')!;
    ctx.save();
    ctx.fillStyle = brushSettings.color;
    ctx.globalAlpha = brushSettings.opacity;
    ctx.font = `600 ${brushSettings.textSize}px "${brushSettings.textFont}", sans-serif`;
    ctx.textBaseline = 'top';
    const lines = textDraft.value.split('\n');
    lines.forEach((line, idx) => {
      ctx.fillText(line, textDraft.canvasX, textDraft.canvasY + idx * brushSettings.textSize * 1.2);
    });
    ctx.restore();
    await redrawArtboard(true);
    onCommitLayerDataUrl(activeLayer.id, live.toDataURL('image/png'));
    setTextDraft(null);
  };

  return (
    <div
      ref={viewportRef}
      data-testid="studio-viewport"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      className="relative flex-1 w-full h-full overflow-hidden bg-[#111215] studio-touch-canvas flex items-center justify-center"
    >
      {/* Transformed Artboard Stack */}
      <div
        className="relative shrink-0 shadow-2xl shadow-black/70 ring-1 ring-white/15"
        style={{
          width: manifest.width,
          height: manifest.height,
          transform: `translate3d(${transform.x}px, ${transform.y}px, 0) rotate(${transform.rotation}rad) scale(${transform.scale})`,
          transformOrigin: 'center center',
        }}
      >
        <canvas
          ref={displayCanvasRef}
          data-testid="studio-canvas"
          width={manifest.width}
          height={manifest.height}
          className="block w-full h-full"
        />
        <canvas
          ref={overlayCanvasRef}
          width={manifest.width}
          height={manifest.height}
          className="pointer-events-none absolute inset-0 w-full h-full"
        />
      </div>

      {/* Floating Selection Action Bar */}
      {(selection || (activeTool === 'lasso' && copiedSelectionUrl)) && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 bg-[#242730]/95 backdrop-blur-md border border-white/15 rounded-2xl px-2.5 py-1.5 flex items-center gap-1.5 shadow-2xl">
          {selection && (
            <>
              <button
                type="button"
                onClick={() => onCopySelection(selection.imageDataUrl)}
                className="min-h-[36px] px-2.5 rounded-xl hover:bg-white/10 text-xs text-white flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5 text-[#FF5A36]" />
                <span>Copy</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelection({
                    ...selection,
                    rotation: selection.rotation + Math.PI / 4,
                  })
                }
                aria-label="Rotate selection 45 degrees"
                className="min-h-[36px] px-2.5 rounded-xl hover:bg-white/10 text-xs text-white flex items-center gap-1.5"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>45°</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  selectionImgRef.current = null;
                  setSelection(null);
                }}
                aria-label="Delete selection"
                className="min-h-[36px] px-2.5 rounded-xl hover:bg-rose-500/20 text-xs text-rose-400 flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
              <button
                type="button"
                onClick={commitSelection}
                className="min-h-[36px] px-3 rounded-xl bg-[#FF5A36] text-white text-xs font-semibold flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply</span>
              </button>
            </>
          )}
          {!selection && copiedSelectionUrl && (
            <button
              type="button"
              onClick={handlePasteSelectionHere}
              className="min-h-[36px] px-3 rounded-xl bg-[#FF5A36] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Paste Selection</span>
            </button>
          )}
        </div>
      )}

      {/* Floating Text Tool Input Box */}
      {textDraft && (
        <div
          className="absolute left-1/2 top-20 -translate-x-1/2 z-40 w-[300px] bg-[#1A1C22]/95 backdrop-blur-md border border-white/20 rounded-2xl p-4 shadow-2xl space-y-3"
          role="dialog"
          aria-label="Add text to frame"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F4F5F7]">
              Add Frame Text
            </span>
            <button
              type="button"
              onClick={() => setTextDraft(null)}
              aria-label="Cancel text input"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[#9CA3AF] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <textarea
            autoFocus
            rows={2}
            value={textDraft.value}
            onChange={(e) =>
              setTextDraft({ ...textDraft, value: e.target.value })
            }
            placeholder="Type dialogue or title..."
            className="w-full p-2.5 rounded-xl bg-[#111215] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF5A36]"
          />
          <button
            type="button"
            onClick={commitTextOverlay}
            className="w-full min-h-[40px] rounded-xl bg-[#FF5A36] hover:bg-[#ff6d4d] text-white text-xs font-semibold"
          >
            Stamp Text onto Layer
          </button>
        </div>
      )}
    </div>
  );
};
