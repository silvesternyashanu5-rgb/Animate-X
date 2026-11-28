import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  ChevronRight,
  Image as ImageIcon,
  PaintBucket,
  Video,
  X,
} from 'lucide-react';
import type { PaperTexture } from '../types/studio';
import { clampDimension, clampFps } from '../utils/canvasMath';
import {
  extractFramesFromLoadedVideo,
  loadVideoMetadata,
  readImageFileAsDataUrl,
  type LoadedVideoMetadata,
  type VideoFitMode,
} from '../utils/mediaImport';
import { getPaperBackgroundCanvas, PAPER_OPTIONS } from '../utils/paperTextures';

interface NewProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (params: {
    title: string;
    width: number;
    height: number;
    fps: number;
    backgroundType: 'color' | 'paper';
    backgroundColor: string;
    paperTexture: PaperTexture;
    backgroundImageDataUrl?: string;
    importedVideoFrameUrls?: string[];
  }) => void;
}

const CANVAS_PRESETS = [
  { id: '16:9', label: 'YouTube (720p)', shortLabel: '16:9 YouTube', width: 1280, height: 720 },
  { id: '9:16', label: 'Shorts / TikTok', shortLabel: '9:16 Shorts / TikTok', width: 720, height: 1280 },
  { id: '1:1', label: 'Square (1080p)', shortLabel: '1:1 Square', width: 1080, height: 1080 },
  { id: '4:3', label: 'Classic (4:3)', shortLabel: '4:3 Classic', width: 1200, height: 900 },
  { id: '21:9', label: 'Cinema (21:9)', shortLabel: '21:9 Cinema', width: 1680, height: 720 },
  { id: 'custom', label: 'Custom Size', shortLabel: 'Custom Size', width: 1280, height: 720 },
];

const COLOR_SWATCHES = [
  '#FFFFFF',
  '#F5F1E8',
  '#FEF3C7',
  '#E0F2FE',
  '#FF5A36',
  '#191B21',
  '#0F172A',
];

type BgDockTray = 'none' | 'paper' | 'color' | 'camera';
type FormatSubSheet = 'none' | 'canvas' | 'fps' | 'video';

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  open,
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('New Flipbook');
  const [presetId, setPresetId] = useState('16:9');
  const [width, setWidth] = useState(1280);
  const [height, setHeight] = useState(720);
  const [fps, setFps] = useState(12);

  const [backgroundType, setBackgroundType] = useState<'color' | 'paper'>('paper');
  const [backgroundColor, setBackgroundColor] = useState('#FBF9F4');
  const [paperTexture, setPaperTexture] = useState<PaperTexture>('bristol');
  const [backgroundImageDataUrl, setBackgroundImageDataUrl] = useState<string | undefined>(
    undefined
  );
  const [importedVideoFrames, setImportedVideoFrames] = useState<string[]>([]);

  const [activeTray, setActiveTray] = useState<BgDockTray>('none');
  const [formatSheet, setFormatSheet] = useState<FormatSubSheet>('none');
  const [mediaBusyMsg, setMediaBusyMsg] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Pre-load & Match Video Staging State
  const [pendingVideo, setPendingVideo] = useState<LoadedVideoMetadata | null>(null);
  const [videoStartSec, setVideoStartSec] = useState(0);
  const [videoEndSec, setVideoEndSec] = useState(2);
  const [videoTargetFrames, setVideoTargetFrames] = useState(12);
  const [videoFitMode, setVideoFitMode] = useState<VideoFitMode>('cover');
  const [videoExtractProgress, setVideoExtractProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);

  // Camera capture refs/state
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  // FPS live orb preview tick
  const [previewPhase, setPreviewPhase] = useState(0);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  // Clean up pending video objectUrl on unmount/replace
  useEffect(() => {
    return () => {
      if (pendingVideo?.objectUrl) {
        URL.revokeObjectURL(pendingVideo.objectUrl);
      }
    };
  }, [pendingVideo]);

  // Draw live background preview inside the preview card
  useEffect(() => {
    if (!open) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const previewW = 640;
    const previewH = 400;
    if (canvas.width !== previewW) canvas.width = previewW;
    if (canvas.height !== previewH) canvas.height = previewH;

    const bgCanvas = getPaperBackgroundCanvas(
      previewW,
      previewH,
      backgroundType,
      backgroundColor,
      paperTexture
    );
    ctx.clearRect(0, 0, previewW, previewH);
    ctx.drawImage(bgCanvas, 0, 0);

    const activeOverlayUrl = importedVideoFrames[0] || backgroundImageDataUrl;
    if (activeOverlayUrl) {
      const img = new Image();
      img.onload = () => {
        const scale = Math.max(previewW / img.width, previewH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (previewW - dw) / 2, (previewH - dh) / 2, dw, dh);
      };
      img.src = activeOverlayUrl;
    }
  }, [
    open,
    backgroundType,
    backgroundColor,
    paperTexture,
    backgroundImageDataUrl,
    importedVideoFrames,
  ]);

  // Manage live camera stream only while camera tray is open
  useEffect(() => {
    const stopCamera = () => {
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
      setCameraReady(false);
    };

    if (!open || activeTray !== 'camera') {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera unavailable — use device photo capture below.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          cameraVideoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError('Camera access denied — you can still upload a snapshot below.');
        }
      });

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, activeTray]);

  // Live FPS bouncing orb animation while FPS sheet is open
  useEffect(() => {
    if (!open || formatSheet !== 'fps') return;
    const ms = Math.max(16, Math.round(1000 / Math.max(1, fps)));
    const id = window.setInterval(() => {
      setPreviewPhase((p) => (p + 1) % 8);
    }, ms);
    return () => window.clearInterval(id);
  }, [open, formatSheet, fps]);

  if (!open) return null;

  const activePreset = CANVAS_PRESETS.find((p) => p.id === presetId);
  const canvasSizeSummary =
    presetId === 'custom'
      ? `Custom (${clampDimension(width)}×${clampDimension(height)})`
      : activePreset?.label || `${width}×${height}`;

  const handlePresetSelect = (id: string) => {
    setPresetId(id);
    const found = CANVAS_PRESETS.find((p) => p.id === id);
    if (found && id !== 'custom') {
      setWidth(found.width);
      setHeight(found.height);
    }
  };

  const handleImageUpload = async (file: File) => {
    setMediaError(null);
    setMediaBusyMsg('Loading photo background...');
    try {
      const dataUrl = await readImageFileAsDataUrl(file, 1600);
      setImportedVideoFrames([]);
      setBackgroundImageDataUrl(dataUrl);
      setActiveTray('none');
    } catch {
      setMediaError('Could not load that image file.');
    } finally {
      setMediaBusyMsg(null);
    }
  };

  const handleCameraSnap = () => {
    const video = cameraVideoRef.current;
    if (!video || !video.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(video, 0, 0);
    setImportedVideoFrames([]);
    setBackgroundImageDataUrl(c.toDataURL('image/jpeg', 0.88));
    setActiveTray('none');
  };

  // Step 1 of Video Add: Load video metadata & open matching/trim dialog BEFORE adding
  const handleSelectVideoFile = async (file: File) => {
    setMediaError(null);
    setMediaBusyMsg('Loading video...');
    try {
      const meta = await loadVideoMetadata(file);
      const initialEnd = Math.min(meta.durationSec, 3);
      const safeFps = clampFps(fps);
      const defaultFrames = Math.max(1, Math.min(36, Math.round(initialEnd * safeFps)));
      setPendingVideo(meta);
      setVideoStartSec(0);
      setVideoEndSec(Math.round(initialEnd * 10) / 10);
      setVideoTargetFrames(defaultFrames);
      setVideoFitMode('cover');
      setVideoExtractProgress(null);
      setFormatSheet('video');
    } catch {
      setMediaError('Could not load video file. Try MP4 or WebM.');
    } finally {
      setMediaBusyMsg(null);
    }
  };

  // Step 2 of Video Add: Confirm & extract matched frames onto project
  const handleConfirmLoadVideo = async () => {
    if (!pendingVideo) return;
    setMediaError(null);
    setVideoExtractProgress({ current: 0, total: videoTargetFrames });
    try {
      const targetW = clampDimension(width);
      const targetH = clampDimension(height);
      const frames = await extractFramesFromLoadedVideo({
        objectUrl: pendingVideo.objectUrl,
        startSec: videoStartSec,
        endSec: Math.max(videoStartSec + 0.1, videoEndSec),
        fps: clampFps(fps),
        targetWidth: targetW,
        targetHeight: targetH,
        frameCount: videoTargetFrames,
        fitMode: videoFitMode,
        onProgress: (current, total) => setVideoExtractProgress({ current, total }),
      });
      if (frames.length === 0) {
        setMediaError('No frames could be extracted from this video.');
        return;
      }
      setBackgroundImageDataUrl(undefined);
      setImportedVideoFrames(frames);
      setFormatSheet('none');
      setPendingVideo(null);
    } catch {
      setMediaError('Video extraction failed. Try another clip.');
    } finally {
      setVideoExtractProgress(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter a project name.');
      return;
    }
    setError(null);
    onCreate({
      title: trimmed.slice(0, 100),
      width: clampDimension(width),
      height: clampDimension(height),
      fps: clampFps(fps),
      backgroundType,
      backgroundColor,
      paperTexture,
      backgroundImageDataUrl,
      importedVideoFrameUrls:
        importedVideoFrames.length > 0 ? importedVideoFrames : undefined,
    });
  };

  const toggleTray = (tray: BgDockTray) => {
    setMediaError(null);
    setActiveTray((curr) => (curr === tray ? 'none' : tray));
  };

  const orbHeights = [18, 28, 44, 64, 72, 60, 38, 22];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create New Project"
    >
      <div className="relative w-full sm:max-w-md sm:max-h-[92vh] bg-[#1A1C22] sm:border sm:border-white/10 sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        {/* Hidden media file inputs */}
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleImageUpload(f);
            e.target.value = '';
          }}
        />
        <input
          ref={cameraFallbackInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleImageUpload(f);
            e.target.value = '';
          }}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm,video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleSelectVideoFile(f);
            e.target.value = '';
          }}
        />

        {/* Top Header: Clean 'X' Close Icon */}
        <div className="px-5 pt-4 pb-1 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new project dialog"
            className="min-h-[44px] min-w-[44px] -ml-2 rounded-xl flex items-center justify-center text-[#F4F5F7] hover:bg-white/5 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
          {(backgroundImageDataUrl || importedVideoFrames.length > 0) && (
            <button
              type="button"
              onClick={() => {
                setBackgroundImageDataUrl(undefined);
                setImportedVideoFrames([]);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#242730] hover:bg-white/10 text-xs font-medium text-[#C9CDD6] transition-colors"
            >
              Reset Background
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto studio-scroll px-5 pb-4 space-y-5">
            {/* 1. Project Naming Section */}
            <div className="space-y-1.5">
              <label
                htmlFor="project-title-input"
                className="block text-sm font-semibold text-[#FF5A36]"
              >
                Project name
              </label>
              <input
                id="project-title-input"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError(null);
                }}
                maxLength={100}
                placeholder="Name your animation"
                className="w-full bg-transparent border-b-2 border-[#FF5A36] pb-1.5 text-3xl font-bold tracking-tight text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none"
              />
              {error && <p className="text-xs text-rose-400 pt-0.5">{error}</p>}
            </div>

            {/* 2. Format Section (Exchanged above Choose background so canvas & FPS match before importing media/video) */}
            <div className="space-y-1">
              <span className="block text-sm font-semibold text-[#FF5A36] pb-0.5">
                Format
              </span>

              <button
                type="button"
                onClick={() => setFormatSheet('canvas')}
                className="w-full min-h-[44px] px-2 -mx-2 rounded-xl flex items-center justify-between gap-2 hover:bg-white/5 transition-colors text-left"
              >
                <span className="text-[13px] sm:text-sm font-semibold text-[#F4F5F7] whitespace-nowrap">
                  Choose canvas size
                </span>
                <span className="flex items-center gap-1 text-[13px] sm:text-sm font-semibold text-[#FF5A36] whitespace-nowrap shrink-0">
                  <span>{canvasSizeSummary}</span>
                  <ChevronRight className="w-4 h-4 opacity-80" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFormatSheet('fps')}
                className="w-full min-h-[44px] px-2 -mx-2 rounded-xl flex items-center justify-between gap-2 hover:bg-white/5 transition-colors text-left"
              >
                <span className="text-[13px] sm:text-sm font-semibold text-[#F4F5F7] whitespace-nowrap">
                  Choose frames per second
                </span>
                <span className="flex items-center gap-1 text-[13px] sm:text-sm font-semibold text-[#FF5A36] font-mono tabular-nums whitespace-nowrap shrink-0">
                  <span>{fps} FPS</span>
                  <ChevronRight className="w-4 h-4 opacity-80" />
                </span>
              </button>
            </div>

            {/* 3. Choose Background Section + Floating Feature Dock */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#FF5A36]">
                  Choose background
                </span>
                <span className="text-[11px] font-mono text-[#9CA3AF]">
                  {importedVideoFrames.length > 0
                    ? `Video · ${importedVideoFrames.length} frames`
                    : backgroundImageDataUrl
                      ? 'Custom Photo'
                      : backgroundType === 'paper'
                        ? PAPER_OPTIONS.find((p) => p.id === paperTexture)?.name || 'Paper'
                        : backgroundColor.toUpperCase()}
                </span>
              </div>

              {/* Live Background Preview Box + Centered Black Feature Table Dock */}
              <div className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden border border-white/10 bg-[#111215] shadow-inner">
                <canvas
                  ref={previewCanvasRef}
                  aria-label="Live background preview"
                  className="w-full h-full object-cover block"
                />

                {mediaBusyMsg && (
                  <div className="absolute inset-0 bg-black/75 flex items-center justify-center text-xs font-medium text-white">
                    {mediaBusyMsg}
                  </div>
                )}

                {/* Floating Dark Feature Dock ('that black table') */}
                <div
                  role="toolbar"
                  aria-label="Background source options"
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 bg-[#242730]/95 backdrop-blur-md border border-white/15 rounded-2xl px-2 py-1.5 shadow-2xl flex items-center gap-1"
                >
                  <button
                    type="button"
                    onClick={() => toggleTray('paper')}
                    aria-label="Paper textures"
                    aria-pressed={activeTray === 'paper'}
                    title="Paper textures"
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                      activeTray === 'paper'
                        ? 'bg-[#FF5A36] text-white'
                        : 'text-[#E5E7EB] hover:bg-white/10'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleTray('color')}
                    aria-label="Background color"
                    aria-pressed={activeTray === 'color'}
                    title="Solid color background"
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                      activeTray === 'color'
                        ? 'bg-[#FF5A36] text-white'
                        : 'text-[#E5E7EB] hover:bg-white/10'
                    }`}
                  >
                    <PaintBucket className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTray('none');
                      imageInputRef.current?.click();
                    }}
                    aria-label="Upload background image"
                    title="Upload background photo"
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-[#E5E7EB] hover:bg-white/10 transition-colors"
                  >
                    <ImageIcon className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleTray('camera')}
                    aria-label="Camera snapshot"
                    aria-pressed={activeTray === 'camera'}
                    title="Take photo with camera"
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                      activeTray === 'camera'
                        ? 'bg-[#FF5A36] text-white'
                        : 'text-[#E5E7EB] hover:bg-white/10'
                    }`}
                  >
                    <Camera className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTray('none');
                      videoInputRef.current?.click();
                    }}
                    aria-label="Add video background"
                    title="Load video clip and match frames"
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                      importedVideoFrames.length > 0
                        ? 'bg-[#FF5A36] text-white'
                        : 'text-[#E5E7EB] hover:bg-white/10'
                    }`}
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {mediaError && <p className="text-xs text-rose-400">{mediaError}</p>}

              {/* Inline Tray: Paper Textures */}
              {activeTray === 'paper' && (
                <div className="bg-[#111215] border border-white/10 rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#C9CDD6]">
                      Paper Textures
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTray('none')}
                      aria-label="Close paper textures"
                      className="w-6 h-6 rounded-md flex items-center justify-center text-[#9CA3AF] hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PAPER_OPTIONS.map((paper) => {
                      const active =
                        !backgroundImageDataUrl &&
                        importedVideoFrames.length === 0 &&
                        backgroundType === 'paper' &&
                        paperTexture === paper.id;
                      return (
                        <button
                          key={paper.id}
                          type="button"
                          onClick={() => {
                            setBackgroundImageDataUrl(undefined);
                            setImportedVideoFrames([]);
                            setBackgroundType('paper');
                            setPaperTexture(paper.id);
                            setBackgroundColor(paper.baseColor);
                          }}
                          className={`min-h-[42px] px-2.5 py-1.5 rounded-xl border text-left transition-colors flex items-center gap-2 ${
                            active
                              ? 'border-[#FF5A36] bg-[#FF5A36]/15'
                              : 'border-white/10 bg-[#1A1C22] hover:border-white/25'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-md border border-white/20 shrink-0"
                            style={{ backgroundColor: paper.baseColor }}
                          />
                          <span className="text-xs font-medium text-[#F4F5F7] truncate">
                            {paper.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Inline Tray: Solid Color Picker */}
              {activeTray === 'color' && (
                <div className="bg-[#111215] border border-white/10 rounded-2xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#C9CDD6]">
                      Solid Background Color
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTray('none')}
                      aria-label="Close background color picker"
                      className="w-6 h-6 rounded-md flex items-center justify-center text-[#9CA3AF] hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {COLOR_SWATCHES.map((hex) => {
                      const active =
                        !backgroundImageDataUrl &&
                        importedVideoFrames.length === 0 &&
                        backgroundType === 'color' &&
                        backgroundColor.toLowerCase() === hex.toLowerCase();
                      return (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Select background color ${hex}`}
                          onClick={() => {
                            setBackgroundImageDataUrl(undefined);
                            setImportedVideoFrames([]);
                            setBackgroundType('color');
                            setBackgroundColor(hex);
                          }}
                          className={`w-9 h-9 rounded-xl border-2 transition-transform ${
                            active ? 'border-[#FF5A36] scale-105' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      );
                    })}
                    <label className="flex items-center gap-1.5 ml-auto text-xs text-[#9CA3AF] cursor-pointer">
                      <span>Custom</span>
                      <input
                        type="color"
                        value={backgroundColor}
                        onChange={(e) => {
                          setBackgroundImageDataUrl(undefined);
                          setImportedVideoFrames([]);
                          setBackgroundType('color');
                          setBackgroundColor(e.target.value);
                        }}
                        aria-label="Custom background color"
                        className="w-9 h-9 rounded-lg bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Inline Tray: Camera Snapshot */}
              {activeTray === 'camera' && (
                <div className="bg-[#111215] border border-white/10 rounded-2xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#C9CDD6]">
                      Camera Background
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTray('none')}
                      aria-label="Close camera tray"
                      className="w-6 h-6 rounded-md flex items-center justify-center text-[#9CA3AF] hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {cameraError ? (
                    <div className="space-y-2">
                      <p className="text-xs text-[#9CA3AF]">{cameraError}</p>
                      <button
                        type="button"
                        onClick={() => cameraFallbackInputRef.current?.click()}
                        className="w-full min-h-[40px] rounded-xl bg-[#242730] hover:bg-white/10 text-xs font-semibold text-[#F4F5F7]"
                      >
                        Capture / Pick Photo
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <video
                        ref={cameraVideoRef}
                        muted
                        playsInline
                        className="w-full h-36 rounded-xl bg-black object-cover"
                      />
                      <button
                        type="button"
                        disabled={!cameraReady}
                        onClick={handleCameraSnap}
                        className="w-full min-h-[40px] rounded-xl bg-[#FF5A36] hover:bg-[#ff6d4d] disabled:opacity-40 text-xs font-semibold text-white"
                      >
                        Snap Background Photo
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Primary Pinned CTA */}
          <div className="px-5 pt-2 pb-5 shrink-0 bg-[#1A1C22]">
            <button
              type="submit"
              className="w-full min-h-[52px] rounded-full bg-[#FF5A36] hover:bg-[#ff6d4d] text-white font-bold text-sm tracking-wider uppercase transition-colors shadow-lg shadow-[#FF5A36]/25"
            >
              Create Project
            </button>
          </div>
        </form>

        {/* Sub-Sheet 1: Canvas Size Presets + Custom W×H */}
        {formatSheet === 'canvas' && (
          <div
            className="absolute inset-0 z-20 bg-[#1A1C22] flex flex-col"
            role="dialog"
            aria-label="Choose canvas size"
          >
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#F4F5F7]">Choose canvas size</h3>
              <button
                type="button"
                onClick={() => setFormatSheet('none')}
                aria-label="Done choosing canvas size"
                className="min-h-[40px] px-3.5 rounded-xl bg-[#FF5A36] text-white text-xs font-semibold flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Done</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto studio-scroll p-5 space-y-2.5">
              {CANVAS_PRESETS.map((preset) => {
                const active = presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      handlePresetSelect(preset.id);
                      if (preset.id !== 'custom') setFormatSheet('none');
                    }}
                    className={`w-full min-h-[54px] px-4 py-3 rounded-2xl border flex items-center justify-between transition-colors ${
                      active
                        ? 'bg-[#FF5A36]/15 border-[#FF5A36] text-[#F4F5F7]'
                        : 'bg-[#111215] border-white/10 text-[#C9CDD6] hover:border-white/25'
                    }`}
                  >
                    <div className="text-left">
                      <div className="text-sm font-semibold">{preset.shortLabel}</div>
                      {preset.id !== 'custom' && (
                        <div className="text-xs font-mono text-[#9CA3AF]">
                          {preset.width} × {preset.height} px
                        </div>
                      )}
                    </div>
                    {active && <Check className="w-4 h-4 text-[#FF5A36]" />}
                  </button>
                );
              })}

              {presetId === 'custom' && (
                <div className="grid grid-cols-2 gap-3 pt-2 bg-[#111215] border border-white/10 rounded-2xl p-4">
                  <div>
                    <label
                      htmlFor="custom-width"
                      className="block text-xs text-[#9CA3AF] mb-1.5"
                    >
                      Width (px)
                    </label>
                    <input
                      id="custom-width"
                      type="number"
                      min={64}
                      max={3840}
                      value={width}
                      onChange={(e) => setWidth(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#1A1C22] border border-white/10 text-sm font-mono text-white focus:outline-none focus:border-[#FF5A36]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="custom-height"
                      className="block text-xs text-[#9CA3AF] mb-1.5"
                    >
                      Height (px)
                    </label>
                    <input
                      id="custom-height"
                      type="number"
                      min={64}
                      max={3840}
                      value={height}
                      onChange={(e) => setHeight(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#1A1C22] border border-white/10 text-sm font-mono text-white focus:outline-none focus:border-[#FF5A36]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Sub-Sheet 2: Choose Frames Per Second (1 - 60 FPS) */}
        {formatSheet === 'fps' && (
          <div
            className="absolute inset-0 z-20 bg-[#1A1C22] flex flex-col"
            role="dialog"
            aria-label="Choose frames per second"
          >
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#F4F5F7]">
                Choose frames per second
              </h3>
              <button
                type="button"
                onClick={() => setFormatSheet('none')}
                aria-label="Done choosing frames per second"
                className="min-h-[40px] px-3.5 rounded-xl bg-[#FF5A36] text-white text-xs font-semibold flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Done</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto studio-scroll p-5 space-y-6">
              {/* Live Speed Preview Stage */}
              <div className="relative h-28 rounded-2xl bg-[#111215] border border-white/10 flex items-center justify-center overflow-hidden">
                <span className="absolute top-2.5 left-3 text-[11px] font-mono text-[#9CA3AF]">
                  Live Playback Preview · {fps} FPS
                </span>
                <div
                  className="w-8 h-8 rounded-full bg-[#FF5A36] shadow-lg shadow-[#FF5A36]/30 transition-none"
                  style={{
                    transform: `translateY(${orbHeights[previewPhase] - 42}px)`,
                  }}
                />
                <div className="w-16 h-1.5 rounded-full bg-white/10 absolute bottom-4" />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="fps-slider"
                    className="text-sm font-semibold text-[#C9CDD6]"
                  >
                    Frame Rate (1 – 60 FPS)
                  </label>
                  <span className="text-lg font-mono font-bold text-[#FF5A36] tabular-nums">
                    {fps} FPS
                  </span>
                </div>
                <input
                  id="fps-slider"
                  type="range"
                  min={1}
                  max={60}
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value))}
                  className="w-full studio-range"
                />
              </div>

              <div className="grid grid-cols-5 gap-2">
                {[6, 12, 24, 30, 60].map((quickFps) => (
                  <button
                    key={quickFps}
                    type="button"
                    onClick={() => setFps(quickFps)}
                    className={`min-h-[44px] rounded-xl text-sm font-mono font-semibold border transition-colors ${
                      fps === quickFps
                        ? 'bg-[#FF5A36] border-[#FF5A36] text-white'
                        : 'bg-[#111215] border-white/10 text-[#C9CDD6] hover:text-white'
                    }`}
                  >
                    {quickFps}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Sub-Sheet 3: Load & Match Video to Project Canvas & FPS before Adding */}
        {formatSheet === 'video' && pendingVideo && (
          <div
            className="absolute inset-0 z-20 bg-[#1A1C22] flex flex-col"
            role="dialog"
            aria-label="Load and match video"
          >
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#F4F5F7]">Match Video to Canvas</h3>
              <button
                type="button"
                disabled={videoExtractProgress !== null}
                onClick={() => {
                  setFormatSheet('none');
                  setPendingVideo(null);
                }}
                aria-label="Cancel video import"
                className="min-h-[38px] px-3 rounded-xl bg-[#242730] text-[#C9CDD6] hover:text-white text-xs font-medium"
              >
                Cancel
              </button>
            </div>

            <div className="flex-1 overflow-y-auto studio-scroll p-5 space-y-4">
              {/* Loaded Video Preview Player */}
              <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-black aspect-video flex items-center justify-center">
                <video
                  src={pendingVideo.objectUrl}
                  controls
                  muted
                  playsInline
                  className={`w-full h-full ${
                    videoFitMode === 'contain' ? 'object-contain' : 'object-cover'
                  }`}
                />
              </div>

              {/* Match Specs Summary */}
              <div className="grid grid-cols-2 gap-2 text-xs bg-[#111215] border border-white/10 rounded-xl p-3">
                <div>
                  <div className="text-[#9CA3AF]">Source Video</div>
                  <div className="font-mono font-semibold text-[#F4F5F7] mt-0.5">
                    {pendingVideo.videoWidth}×{pendingVideo.videoHeight} ·{' '}
                    {pendingVideo.durationSec.toFixed(1)}s
                  </div>
                </div>
                <div>
                  <div className="text-[#9CA3AF]">Project Target</div>
                  <div className="font-mono font-semibold text-[#FF5A36] mt-0.5">
                    {clampDimension(width)}×{clampDimension(height)} · {fps} FPS
                  </div>
                </div>
              </div>

              {/* Fit Mode Toggle */}
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C9CDD6]">Canvas Fit Mode</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVideoFitMode('cover')}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-colors ${
                      videoFitMode === 'cover'
                        ? 'bg-[#FF5A36]/15 border-[#FF5A36] text-white'
                        : 'bg-[#111215] border-white/10 text-[#9CA3AF]'
                    }`}
                  >
                    Cover (Fill Canvas)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoFitMode('contain')}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-colors ${
                      videoFitMode === 'contain'
                        ? 'bg-[#FF5A36]/15 border-[#FF5A36] text-white'
                        : 'bg-[#111215] border-white/10 text-[#9CA3AF]'
                    }`}
                  >
                    Contain (Fit All)
                  </button>
                </div>
              </div>

              {/* Trim End / Clip Span */}
              <div className="space-y-2 bg-[#111215] border border-white/10 rounded-xl p-3">
                <div className="flex justify-between text-xs">
                  <span className="text-[#C9CDD6] font-medium">Clip End Time</span>
                  <span className="font-mono text-[#FF5A36]">
                    {videoStartSec.toFixed(1)}s → {videoEndSec.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={Math.max(0.5, Math.round(pendingVideo.durationSec * 10) / 10)}
                  step={0.1}
                  value={videoEndSec}
                  aria-label="Video clip end time"
                  onChange={(e) => {
                    const nextEnd = Number(e.target.value);
                    setVideoEndSec(nextEnd);
                    setVideoTargetFrames(
                      Math.max(1, Math.min(36, Math.round((nextEnd - videoStartSec) * fps)))
                    );
                  }}
                  className="w-full studio-range"
                />

                <div className="flex justify-between text-xs pt-1">
                  <span className="text-[#C9CDD6] font-medium">Frames to Extract</span>
                  <span className="font-mono text-[#FF5A36]">{videoTargetFrames} frames</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={36}
                  value={videoTargetFrames}
                  aria-label="Number of frames to extract"
                  onChange={(e) => setVideoTargetFrames(Number(e.target.value))}
                  className="w-full studio-range"
                />
              </div>

              {videoExtractProgress && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-[#C9CDD6]">
                    <span>Loading &amp; matching video frames...</span>
                    <span className="font-mono">
                      {videoExtractProgress.current}/{videoExtractProgress.total}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#111215] overflow-hidden">
                    <div
                      className="h-full bg-[#FF5A36] transition-all"
                      style={{
                        width: `${Math.round(
                          (videoExtractProgress.current /
                            Math.max(1, videoExtractProgress.total)) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={videoExtractProgress !== null}
                onClick={handleConfirmLoadVideo}
                className="w-full min-h-[48px] rounded-full bg-[#FF5A36] hover:bg-[#ff6d4d] disabled:opacity-50 text-white text-sm font-bold uppercase tracking-wider"
              >
                {videoExtractProgress
                  ? `Loading Frames (${videoExtractProgress.current}/${videoExtractProgress.total})`
                  : `Load ${videoTargetFrames} Frames`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
