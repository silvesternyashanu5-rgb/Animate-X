import JSZip from 'jszip';
import type {
  AudioTrackData,
  BrushSettings,
  FrameData,
  OnionSkinSettings,
  ProjectFullData,
  ProjectManifest,
} from '../types/studio';
import { DEFAULT_BRUSH_SETTINGS, DEFAULT_PALETTE } from './brushes';
import { createBlankLayerDataUrl, createFrameThumbnail } from './compositor';

const DB_NAME = 'animate-x-studio-db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const PREFS_KEY = 'animate-x-studio-prefs-v1';

export interface StudioPreferences {
  brushSettings: BrushSettings;
  onionSkin: OnionSkinSettings;
}

export function loadStudioPreferences(): StudioPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        brushSettings: { ...DEFAULT_BRUSH_SETTINGS, ...(parsed.brushSettings || {}) },
        onionSkin: {
          enabled: true,
          beforeCount: 1,
          afterCount: 1,
          opacity: 0.32,
          ...(parsed.onionSkin || {}),
        },
      };
    }
  } catch {
    // Ignore malformed localStorage
  }
  return {
    brushSettings: { ...DEFAULT_BRUSH_SETTINGS },
    onionSkin: {
      enabled: true,
      beforeCount: 1,
      afterCount: 1,
      opacity: 0.32,
    },
  };
}

export function saveStudioPreferences(prefs: StudioPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'manifest.id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllLocalProjects(): Promise<ProjectFullData[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as ProjectFullData[]) || [];
      items.sort((a, b) => b.manifest.updatedAt - a.manifest.updatedAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getLocalProject(projectId: string): Promise<ProjectFullData | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.get(projectId);
    req.onsuccess = () => resolve((req.result as ProjectFullData) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalProject(project: ProjectFullData): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.put(project);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteLocalProject(projectId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.delete(projectId);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export async function createNewProjectData(params: {
  title: string;
  width: number;
  height: number;
  fps: number;
  backgroundType: 'color' | 'paper';
  backgroundColor: string;
  paperTexture: ProjectManifest['paperTexture'];
  backgroundImageDataUrl?: string;
  importedVideoFrameUrls?: string[];
  ownerId: string;
}): Promise<ProjectFullData> {
  const now = Date.now();
  const blankPng = createBlankLayerDataUrl(params.width, params.height);
  const videoFrames = params.importedVideoFrameUrls || [];

  const manifest: ProjectManifest = {
    id: generateId('proj'),
    ownerId: params.ownerId,
    title: params.title.trim() || 'Untitled Flipbook',
    width: params.width,
    height: params.height,
    fps: params.fps,
    backgroundType: params.backgroundType,
    backgroundColor: params.backgroundColor,
    paperTexture: params.paperTexture,
    backgroundImageDataUrl: params.backgroundImageDataUrl,
    frameCount: Math.max(1, videoFrames.length),
    palette: [...DEFAULT_PALETTE],
    createdAt: now,
    updatedAt: now,
  };

  let frames: FrameData[];
  if (videoFrames.length > 0) {
    frames = [];
    for (let i = 0; i < videoFrames.length; i++) {
      const frame: FrameData = {
        id: generateId('frame'),
        holdCount: 1,
        layers: [
          {
            id: generateId('layer'),
            name: 'Video Reference',
            visible: true,
            locked: true,
            opacity: 1,
            blendMode: 'normal',
            clippingMask: false,
            dataUrl: videoFrames[i],
          },
          {
            id: generateId('layer'),
            name: 'Ink Line Art',
            visible: true,
            locked: false,
            opacity: 1,
            blendMode: 'normal',
            clippingMask: false,
            dataUrl: blankPng,
          },
        ],
      };
      frame.thumbnailDataUrl = await createFrameThumbnail(frame, manifest);
      frames.push(frame);
    }
  } else {
    const firstFrame: FrameData = {
      id: generateId('frame'),
      holdCount: 1,
      layers: [
        {
          id: generateId('layer'),
          name: 'Ink Line Art',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          clippingMask: false,
          dataUrl: blankPng,
        },
      ],
    };
    firstFrame.thumbnailDataUrl = await createFrameThumbnail(firstFrame, manifest);
    frames = [firstFrame];
  }

  manifest.thumbnailDataUrl = frames[0].thumbnailDataUrl;

  const full: ProjectFullData = {
    manifest,
    frames,
    audioTracks: [],
  };
  await saveLocalProject(full);
  return full;
}

/**
 * Seeds a crisp 8-frame demo flipbook ("Bouncing Ink Orb") on first run so the gallery
 * showcases live layered animation immediately.
 */
export async function ensureSeedDemoProject(ownerId: string): Promise<ProjectFullData[]> {
  const existing = await getAllLocalProjects();
  if (existing.length > 0) return existing;

  const width = 1280;
  const height = 720;
  const now = Date.now();
  const manifest: ProjectManifest = {
    id: 'demo-bouncing-orb',
    ownerId,
    title: 'Bouncing Ink Orb (Demo)',
    width,
    height,
    fps: 12,
    backgroundType: 'paper',
    backgroundColor: '#EFECE3',
    paperTexture: 'sketchbook',
    frameCount: 8,
    palette: [...DEFAULT_PALETTE],
    createdAt: now,
    updatedAt: now,
  };

  const heights = [180, 230, 340, 490, 560, 460, 300, 205];
  const squashX = [1, 0.96, 0.9, 0.85, 1.32, 0.88, 0.95, 1];
  const squashY = [1, 1.04, 1.12, 1.18, 0.72, 1.14, 1.05, 1];

  const frames: FrameData[] = [];
  for (let i = 0; i < heights.length; i++) {
    const cy = heights[i];
    const rx = 74 * squashX[i];
    const ry = 74 * squashY[i];

    // Layer 1: Color fill
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = width;
    colorCanvas.height = height;
    const cCtx = colorCanvas.getContext('2d')!;
    cCtx.fillStyle = '#FF5A36';
    cCtx.beginPath();
    cCtx.ellipse(width / 2, cy, rx, ry, 0, 0, Math.PI * 2);
    cCtx.fill();

    // Ground shadow
    const shadowAlpha = Math.max(0.12, 0.45 - (560 - cy) / 900);
    const shadowW = 64 + (cy / 560) * 48;
    cCtx.fillStyle = `rgba(17, 18, 21, ${shadowAlpha.toFixed(2)})`;
    cCtx.beginPath();
    cCtx.ellipse(width / 2, 628, shadowW, 14, 0, 0, Math.PI * 2);
    cCtx.fill();

    // Layer 2: Clipped shading layer
    const shadeCanvas = document.createElement('canvas');
    shadeCanvas.width = width;
    shadeCanvas.height = height;
    const sCtx = shadeCanvas.getContext('2d')!;
    sCtx.fillStyle = 'rgba(130, 22, 12, 0.42)';
    sCtx.beginPath();
    sCtx.ellipse(width / 2 + 24, cy + 22, rx, ry, 0, 0, Math.PI * 2);
    sCtx.fill();

    // Layer 3: Ink Line Art
    const inkCanvas = document.createElement('canvas');
    inkCanvas.width = width;
    inkCanvas.height = height;
    const iCtx = inkCanvas.getContext('2d')!;
    iCtx.strokeStyle = '#181A20';
    iCtx.lineWidth = 7;
    iCtx.beginPath();
    iCtx.ellipse(width / 2, cy, rx, ry, 0, 0, Math.PI * 2);
    iCtx.stroke();

    // Specular highlight arc
    iCtx.strokeStyle = '#FFFFFF';
    iCtx.lineWidth = 5;
    iCtx.lineCap = 'round';
    iCtx.beginPath();
    iCtx.arc(width / 2 - rx * 0.25, cy - ry * 0.25, rx * 0.35, Math.PI * 1.1, Math.PI * 1.6);
    iCtx.stroke();

    const frame: FrameData = {
      id: `demo-frame-${i + 1}`,
      holdCount: 1,
      layers: [
        {
          id: `demo-color-${i + 1}`,
          name: 'Base Color',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          clippingMask: false,
          dataUrl: colorCanvas.toDataURL('image/png'),
        },
        {
          id: `demo-shade-${i + 1}`,
          name: 'Cel Shadow',
          visible: true,
          locked: false,
          opacity: 0.75,
          blendMode: 'multiply',
          clippingMask: true,
          dataUrl: shadeCanvas.toDataURL('image/png'),
        },
        {
          id: `demo-ink-${i + 1}`,
          name: 'Ink Line Art',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          clippingMask: false,
          dataUrl: inkCanvas.toDataURL('image/png'),
        },
      ],
    };
    frame.thumbnailDataUrl = await createFrameThumbnail(frame, manifest);
    frames.push(frame);
  }

  manifest.thumbnailDataUrl = frames[4].thumbnailDataUrl;
  const demoProject: ProjectFullData = {
    manifest,
    frames,
    audioTracks: [],
  };
  await saveLocalProject(demoProject);
  return [demoProject];
}

/**
 * Exports a complete Animate X project as a portable `.anx` ZIP archive.
 */
export async function exportAnxArchive(project: ProjectFullData): Promise<Blob> {
  const zip = new JSZip();
  zip.file('project.json', JSON.stringify(project, null, 2));
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

/**
 * Imports a `.anx` archive (ZIP or JSON) and assigns a fresh project ID.
 */
export async function importAnxArchive(file: File, ownerId: string): Promise<ProjectFullData> {
  let parsed: ProjectFullData;
  if (file.name.endsWith('.json')) {
    parsed = JSON.parse(await file.text()) as ProjectFullData;
  } else {
    const zip = await JSZip.loadAsync(file);
    const jsonFile = zip.file('project.json');
    if (!jsonFile) {
      throw new Error('Invalid .anx archive: missing project.json');
    }
    parsed = JSON.parse(await jsonFile.async('string')) as ProjectFullData;
  }

  if (!parsed?.manifest || !Array.isArray(parsed.frames) || parsed.frames.length === 0) {
    throw new Error('Invalid Animate X project structure.');
  }

  const now = Date.now();
  const imported: ProjectFullData = {
    manifest: {
      ...parsed.manifest,
      id: generateId('proj'),
      ownerId,
      title: `${parsed.manifest.title} (Imported)`,
      frameCount: parsed.frames.length,
      createdAt: now,
      updatedAt: now,
      syncedToCloud: false,
    },
    frames: parsed.frames.map((f) => ({
      ...f,
      id: generateId('frame'),
      layers: f.layers.map((l) => ({ ...l, id: generateId('layer') })),
    })),
    audioTracks: (parsed.audioTracks || []).map((t: AudioTrackData) => ({
      ...t,
      id: generateId('audio'),
    })),
    referenceImageDataUrl: parsed.referenceImageDataUrl,
  };

  await saveLocalProject(imported);
  return imported;
}
