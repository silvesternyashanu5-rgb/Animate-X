import type { BlendMode, FrameData, LayerData, ProjectManifest } from '../types/studio';
import { getPaperBackgroundCanvas } from './paperTextures';

const imageCache = new Map<string, HTMLImageElement>();

export function loadImageCached(dataUrl: string): Promise<HTMLImageElement | null> {
  if (!dataUrl) return Promise.resolve(null);
  const existing = imageCache.get(dataUrl);
  if (existing && existing.complete) return Promise.resolve(existing);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (imageCache.size > 200) {
        const first = imageCache.keys().next().value;
        if (first) imageCache.delete(first);
      }
      imageCache.set(dataUrl, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export function mapBlendMode(mode: BlendMode): GlobalCompositeOperation {
  switch (mode) {
    case 'multiply':
      return 'multiply';
    case 'add':
      return 'lighter';
    case 'screen':
      return 'screen';
    case 'overlay':
      return 'overlay';
    default:
      return 'source-over';
  }
}

/**
 * Composites a frame's layers onto `targetCanvas` honoring layer order,
 * opacity, blendMode, and Photoshop/Procreate-style clipping masks.
 *
 * Notice: `layers[0]` is bottom-most layer, `layers[n-1]` is top-most layer.
 * When `layer.clippingMask === true`, it clips onto the nearest non-clipped
 * visible base layer below it using an isolated offscreen group.
 */
export async function compositeFrameToCanvas(
  targetCanvas: HTMLCanvasElement,
  frame: FrameData,
  manifest: Pick<
    ProjectManifest,
    | 'width'
    | 'height'
    | 'backgroundType'
    | 'backgroundColor'
    | 'paperTexture'
    | 'backgroundImageDataUrl'
  >,
  options: {
    includeBackground?: boolean;
    liveLayerOverride?: { layerId: string; canvas: HTMLCanvasElement };
  } = {}
): Promise<void> {
  const {
    width,
    height,
    backgroundType,
    backgroundColor,
    paperTexture,
    backgroundImageDataUrl,
  } = manifest;
  if (targetCanvas.width !== width) targetCanvas.width = width;
  if (targetCanvas.height !== height) targetCanvas.height = height;

  const ctx = targetCanvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  if (options.includeBackground !== false) {
    const bgCanvas = getPaperBackgroundCanvas(
      width,
      height,
      backgroundType,
      backgroundColor,
      paperTexture
    );
    ctx.drawImage(bgCanvas, 0, 0);

    if (backgroundImageDataUrl) {
      const bgImg = await loadImageCached(backgroundImageDataUrl);
      if (bgImg && bgImg.width > 0 && bgImg.height > 0) {
        const scale = Math.max(width / bgImg.width, height / bgImg.height);
        const drawW = bgImg.width * scale;
        const drawH = bgImg.height * scale;
        const dx = (width - drawW) / 2;
        const dy = (height - drawH) / 2;
        ctx.drawImage(bgImg, dx, dy, drawW, drawH);
      }
    }
  }

  // Preload all needed layer bitmaps in parallel
  const loadedImages = await Promise.all(
    frame.layers.map((layer) => {
      if (options.liveLayerOverride && options.liveLayerOverride.layerId === layer.id) {
        return Promise.resolve(null);
      }
      return loadImageCached(layer.dataUrl);
    })
  );

  // Group layers with any clipping masks stacked on top of a base layer
  let i = 0;
  while (i < frame.layers.length) {
    const baseLayer = frame.layers[i];
    const hasClippedChildren =
      i + 1 < frame.layers.length && frame.layers[i + 1].clippingMask;

    if (!baseLayer.visible) {
      // If base layer is hidden, any layers clipped directly to it are also hidden
      i++;
      while (i < frame.layers.length && frame.layers[i].clippingMask) {
        i++;
      }
      continue;
    }

    if (!hasClippedChildren) {
      drawSingleLayer(ctx, baseLayer, loadedImages[i], options.liveLayerOverride);
      i++;
      continue;
    }

    // Isolate base + clipped stack on a scratch canvas so `source-atop` clips strictly to base alpha
    const groupCanvas = document.createElement('canvas');
    groupCanvas.width = width;
    groupCanvas.height = height;
    const gCtx = groupCanvas.getContext('2d')!;

    drawSingleLayer(gCtx, baseLayer, loadedImages[i], options.liveLayerOverride, true);

    let j = i + 1;
    while (j < frame.layers.length && frame.layers[j].clippingMask) {
      const child = frame.layers[j];
      if (child.visible) {
        const childImg = loadedImages[j];
        const source =
          options.liveLayerOverride && options.liveLayerOverride.layerId === child.id
            ? options.liveLayerOverride.canvas
            : childImg;
        if (source) {
          gCtx.save();
          gCtx.globalAlpha = child.opacity;
          gCtx.globalCompositeOperation = 'source-atop';
          gCtx.drawImage(source, 0, 0);
          gCtx.restore();
        }
      }
      j++;
    }

    ctx.save();
    ctx.globalAlpha = baseLayer.opacity;
    ctx.globalCompositeOperation = mapBlendMode(baseLayer.blendMode);
    ctx.drawImage(groupCanvas, 0, 0);
    ctx.restore();

    i = j;
  }
}

function drawSingleLayer(
  ctx: CanvasRenderingContext2D,
  layer: LayerData,
  img: HTMLImageElement | null,
  liveOverride?: { layerId: string; canvas: HTMLCanvasElement },
  ignoreBaseAlphaAndBlend = false
): void {
  const source =
    liveOverride && liveOverride.layerId === layer.id ? liveOverride.canvas : img;
  if (!source) return;

  ctx.save();
  if (!ignoreBaseAlphaAndBlend) {
    ctx.globalAlpha = layer.opacity;
    ctx.globalCompositeOperation = mapBlendMode(layer.blendMode);
  }
  ctx.drawImage(source, 0, 0);
  ctx.restore();
}

/**
 * Generates a compact tinted onion-skin canvas from a frame (transparent background, artwork only).
 */
export async function renderOnionSkinLayer(
  frame: FrameData,
  manifest: Pick<
    ProjectManifest,
    | 'width'
    | 'height'
    | 'backgroundType'
    | 'backgroundColor'
    | 'paperTexture'
    | 'backgroundImageDataUrl'
  >,
  tintColor: string
): Promise<HTMLCanvasElement> {
  const raw = document.createElement('canvas');
  await compositeFrameToCanvas(raw, frame, manifest, { includeBackground: false });

  const tinted = document.createElement('canvas');
  tinted.width = manifest.width;
  tinted.height = manifest.height;
  const tCtx = tinted.getContext('2d')!;
  tCtx.drawImage(raw, 0, 0);
  tCtx.globalCompositeOperation = 'source-in';
  tCtx.fillStyle = tintColor;
  tCtx.fillRect(0, 0, manifest.width, manifest.height);
  return tinted;
}

/**
 * Captures a compact thumbnail JPEG data URL (under ~100KB for Firestore manifest sync).
 */
export async function createFrameThumbnail(
  frame: FrameData,
  manifest: Pick<
    ProjectManifest,
    | 'width'
    | 'height'
    | 'backgroundType'
    | 'backgroundColor'
    | 'paperTexture'
    | 'backgroundImageDataUrl'
  >,
  maxEdge = 320
): Promise<string> {
  const full = document.createElement('canvas');
  await compositeFrameToCanvas(full, frame, manifest, { includeBackground: true });

  const scale = Math.min(1, maxEdge / Math.max(manifest.width, manifest.height));
  const thumb = document.createElement('canvas');
  thumb.width = Math.max(1, Math.round(manifest.width * scale));
  thumb.height = Math.max(1, Math.round(manifest.height * scale));
  const ctx = thumb.getContext('2d')!;
  ctx.drawImage(full, 0, 0, thumb.width, thumb.height);
  return thumb.toDataURL('image/jpeg', 0.78);
}

export function createBlankLayerDataUrl(width: number, height: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.toDataURL('image/png');
}
