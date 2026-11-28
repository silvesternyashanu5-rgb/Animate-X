export type PaperTexture =
  | 'smooth'
  | 'bristol'
  | 'watercolor'
  | 'sketchbook'
  | 'kraft'
  | 'blueprint'
  | 'obsidian';

export type BlendMode = 'normal' | 'multiply' | 'add' | 'screen' | 'overlay';

export type BrushId =
  | 'hard-ink'
  | 'g-pen'
  | 'fineliner'
  | 'calligraphy'
  | 'fountain'
  | 'pixel'
  | 'soft-pencil'
  | 'mech-pencil'
  | 'charcoal'
  | 'pastel'
  | 'stipple'
  | 'marker'
  | 'airbrush'
  | 'watercolor'
  | 'glow'
  | 'spray';

export type EraserId =
  | 'hard-eraser'
  | 'soft-eraser'
  | 'kneaded-eraser'
  | 'chalk-eraser'
  | 'pixel-eraser';

export type ToolId =
  | 'brush'
  | 'eraser'
  | 'lasso'
  | 'fill'
  | 'shape'
  | 'smudge'
  | 'text'
  | 'eyedropper';

export type ShapeType = 'line' | 'circle' | 'rectangle';

export type GridMode = 'none' | 'square' | 'thirds';

export interface BrushPreset {
  id: BrushId | EraserId;
  name: string;
  category: 'ink' | 'sketch' | 'paint' | 'eraser';
  description: string;
  defaultSize: number;
  defaultOpacity: number;
  defaultSoftness: number;
  defaultStabilization: number;
  isEraser?: boolean;
}

export interface BrushSettings {
  brushId: BrushId;
  eraserId: EraserId;
  size: number;
  opacity: number;
  softness: number;
  stabilization: number;
  fillTolerance: number;
  shapeType: ShapeType;
  textFont: string;
  textSize: number;
  color: string;
}

export interface OnionSkinSettings {
  enabled: boolean;
  beforeCount: number;
  afterCount: number;
  opacity: number;
}

export interface ViewportTransform {
  x: number;
  y: number;
  scale: number;
  rotation: number; // radians
}

export interface LayerData {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1
  blendMode: BlendMode;
  clippingMask: boolean;
  dataUrl: string; // PNG data URL of layer raster
}

export interface FrameData {
  id: string;
  holdCount: number; // 1..12
  layers: LayerData[];
  thumbnailDataUrl?: string;
}

export interface AudioTrackData {
  id: string;
  name: string;
  sourceType: 'upload' | 'mic' | 'library' | 'voicemaker';
  trackIndex?: number; // 0-based audio lane index
  startFrame: number;
  startTimeSec?: number;
  volume: number; // 0..1
  muted: boolean;
  locked?: boolean;
  durationSec: number;
  dataUrl: string; // base64 audio data URL for IndexedDB / .anx portability
  waveformPeaks: number[]; // normalized 0..1
}

export interface AudioLaneConfig {
  id: string;
  volume: number; // 0..1
  muted: boolean;
  locked: boolean;
}

export interface ProjectManifest {
  id: string;
  ownerId: string;
  title: string;
  width: number;
  height: number;
  fps: number;
  backgroundType: 'color' | 'paper';
  backgroundColor: string;
  paperTexture: PaperTexture;
  backgroundImageDataUrl?: string;
  frameCount: number;
  thumbnailDataUrl?: string;
  palette: string[];
  createdAt: number;
  updatedAt: number;
  syncedToCloud?: boolean;
}

export interface ProjectFullData {
  manifest: ProjectManifest;
  frames: FrameData[];
  audioTracks: AudioTrackData[];
  audioLanes?: AudioLaneConfig[];
  referenceImageDataUrl?: string;
}

export interface Point2D {
  x: number;
  y: number;
  t?: number;
}

export interface SelectionState {
  polygon: Point2D[];
  bounds: { x: number; y: number; width: number; height: number };
  imageDataUrl: string;
  offsetX: number;
  offsetY: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}

export interface UserSession {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
}

export type ExportFormat = 'mp4' | 'gif' | 'png-sequence' | 'anx';
