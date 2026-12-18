/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GraphicsQuality } from './types.ts';

export type HdUpscaleTier = 'off' | 'hd' | 'ultrahd';

const MAX_UPSCALED_SOURCE_DIM = 160;
const UPSCALED_CACHE_BY_TIER: Record<'hd' | 'ultrahd', WeakMap<object, { canvas: HTMLCanvasElement; factor: number }>> = {
  hd: new WeakMap(),
  ultrahd: new WeakMap(),
};

function pixelsEqual(data: Uint8ClampedArray, idxA: number, idxB: number): boolean {
  return (
    data[idxA] === data[idxB] &&
    data[idxA + 1] === data[idxB + 1] &&
    data[idxA + 2] === data[idxB + 2] &&
    data[idxA + 3] === data[idxB + 3]
  );
}

function copyPixel(
  dst: Uint8ClampedArray,
  dstIdx: number,
  src: Uint8ClampedArray,
  srcIdx: number
): void {
  dst[dstIdx] = src[srcIdx];
  dst[dstIdx + 1] = src[srcIdx + 1];
  dst[dstIdx + 2] = src[srcIdx + 2];
  dst[dstIdx + 3] = src[srcIdx + 3];
}

function blendPixelHalf(
  dst: Uint8ClampedArray,
  dstIdx: number,
  src: Uint8ClampedArray,
  idxA: number,
  idxB: number
): void {
  const aA = src[idxA + 3];
  const aB = src[idxB + 3];
  if (aA === 0 && aB === 0) {
    dst[dstIdx] = 0;
    dst[dstIdx + 1] = 0;
    dst[dstIdx + 2] = 0;
    dst[dstIdx + 3] = 0;
    return;
  }
  if (aA === 0) {
    copyPixel(dst, dstIdx, src, idxB);
    return;
  }
  if (aB === 0) {
    copyPixel(dst, dstIdx, src, idxA);
    return;
  }
  dst[dstIdx] = (src[idxA] + src[idxB]) >> 1;
  dst[dstIdx + 1] = (src[idxA + 1] + src[idxB + 1]) >> 1;
  dst[dstIdx + 2] = (src[idxA + 2] + src[idxB + 2]) >> 1;
  dst[dstIdx + 3] = (aA + aB) >> 1;
}

/**
 * Pure EPX / Scale2x pixel-art expansion algorithm.
 * Smooths diagonal staircases while preserving sharp horizontal/vertical lines and crisp outlines.
 */
export function upscaleRgbaScale2x(
  src: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  const dstW = width * 2;
  const dst = new Uint8ClampedArray(dstW * height * 2 * 4);

  for (let y = 0; y < height; y++) {
    const yUp = y > 0 ? y - 1 : y;
    const yDn = y < height - 1 ? y + 1 : y;

    for (let x = 0; x < width; x++) {
      const xLt = x > 0 ? x - 1 : x;
      const xRt = x < width - 1 ? x + 1 : x;

      const p = (y * width + x) * 4;
      const a = (yUp * width + x) * 4; // Up
      const b = (y * width + xRt) * 4; // Right
      const c = (y * width + xLt) * 4; // Left
      const d = (yDn * width + x) * 4; // Down

      const outTL = (y * 2 * dstW + x * 2) * 4;
      const outTR = outTL + 4;
      const outBL = ((y * 2 + 1) * dstW + x * 2) * 4;
      const outBR = outBL + 4;

      // Default fill with center pixel P
      copyPixel(dst, outTL, src, p);
      copyPixel(dst, outTR, src, p);
      copyPixel(dst, outBL, src, p);
      copyPixel(dst, outBR, src, p);

      const abDiff = !pixelsEqual(src, a, b);
      const cdDiff = !pixelsEqual(src, c, d);
      const acDiff = !pixelsEqual(src, a, c);
      const bdDiff = !pixelsEqual(src, b, d);

      // Standard Scale2x rules: eliminate jagged diagonals while protecting 1px checkerboard noise
      if (acDiff && bdDiff && abDiff && cdDiff) {
        continue;
      }
      if (!pixelsEqual(src, c, a) && !pixelsEqual(src, c, d) && !pixelsEqual(src, b, a) && !pixelsEqual(src, b, d)) {
        continue;
      }

      if (pixelsEqual(src, c, a) && !pixelsEqual(src, c, d) && !pixelsEqual(src, a, b)) {
        copyPixel(dst, outTL, src, a);
      }
      if (pixelsEqual(src, a, b) && !pixelsEqual(src, a, c) && !pixelsEqual(src, b, d)) {
        copyPixel(dst, outTR, src, b);
      }
      if (pixelsEqual(src, d, c) && !pixelsEqual(src, d, b) && !pixelsEqual(src, c, a)) {
        copyPixel(dst, outBL, src, c);
      }
      if (pixelsEqual(src, b, d) && !pixelsEqual(src, b, a) && !pixelsEqual(src, d, c)) {
        copyPixel(dst, outBR, src, d);
      }
    }
  }

  return dst;
}

function getLuminance(data: Uint8ClampedArray, idx: number): number {
  return data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
}

function clampByte(value: number): number {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return value | 0;
}

/**
 * Subtle crisp ink-contour & local micro-contrast sharpening pass for HD / ULTRA HD sprites.
 * Darkens exterior silhouettes slightly and enhances internal cel-shaded color separation
 * without introducing blurry halos or altering transparency masks.
 */
export function enhanceSpriteDefinition(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  const contrastFactor = 1 + strength * 0.22;
  const edgeBoost = strength * 0.34;
  const outlineDarken = 1 - strength * 0.18;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const alpha = data[idx + 3];
      if (alpha < 128) continue;

      const lum = getLuminance(data, idx);
      const isDarkOutline = lum < 52;

      const xLt = x > 0 ? x - 1 : x;
      const xRt = x < width - 1 ? x + 1 : x;
      const yUp = y > 0 ? y - 1 : y;
      const yDn = y < height - 1 ? y + 1 : y;

      const idxL = (y * width + xLt) * 4;
      const idxR = (y * width + xRt) * 4;
      const idxU = (yUp * width + x) * 4;
      const idxD = (yDn * width + x) * 4;

      const touchesTransparent =
        data[idxL + 3] < 64 ||
        data[idxR + 3] < 64 ||
        data[idxU + 3] < 64 ||
        data[idxD + 3] < 64;

      let r = data[idx];
      let g = data[idx + 1];
      let b = data[idx + 2];

      if (touchesTransparent || isDarkOutline) {
        // Crisp dark ink edge definition
        r = clampByte(r * outlineDarken);
        g = clampByte(g * outlineDarken);
        b = clampByte(b * outlineDarken);
      } else {
        // Subtle local contrast (unsharp-mask style using opaque cardinal neighbors)
        let nCount = 0;
        let avgR = 0;
        let avgG = 0;
        let avgB = 0;
        const neighbors = [idxL, idxR, idxU, idxD];
        for (const nIdx of neighbors) {
          if (data[nIdx + 3] >= 128) {
            avgR += data[nIdx];
            avgG += data[nIdx + 1];
            avgB += data[nIdx + 2];
            nCount++;
          }
        }
        if (nCount > 0) {
          avgR /= nCount;
          avgG /= nCount;
          avgB /= nCount;
          r = clampByte(r + (r - avgR) * edgeBoost);
          g = clampByte(g + (g - avgG) * edgeBoost);
          b = clampByte(b + (b - avgB) * edgeBoost);
        }
        // Subtle vibrancy / contrast polish around midpoint
        r = clampByte((r - 128) * contrastFactor + 128);
        g = clampByte((g - 128) * contrastFactor + 128);
        b = clampByte((b - 128) * contrastFactor + 128);
      }

      out[idx] = r;
      out[idx + 1] = g;
      out[idx + 2] = b;
      out[idx + 3] = alpha;
    }
  }

  return out;
}

/**
 * Full Scale4x (EPX 2x -> EPX 2x) pipeline with optional Ultra HD smooth diagonal & crisp contour pass.
 */
export function upscaleRgbaScale4xHd(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  tier: 'hd' | 'ultrahd'
): { data: Uint8ClampedArray; width: number; height: number } {
  const s2 = upscaleRgbaScale2x(src, width, height);
  const w2 = width * 2;
  const h2 = height * 2;
  const s4 = upscaleRgbaScale2x(s2, w2, h2);
  const w4 = w2 * 2;
  const h4 = h2 * 2;

  // Mild diagonal anti-staircase smoothing only where opposite diagonal pixels strongly agree
  const smoothed = new Uint8ClampedArray(s4);
  if (tier === 'ultrahd') {
    for (let y = 1; y < h4 - 1; y++) {
      for (let x = 1; x < w4 - 1; x++) {
        const idx = (y * w4 + x) * 4;
        if (s4[idx + 3] < 128) continue;
        const l = (y * w4 + (x - 1)) * 4;
        const r = (y * w4 + (x + 1)) * 4;
        const u = ((y - 1) * w4 + x) * 4;
        const d = ((y + 1) * w4 + x) * 4;
        const ul = ((y - 1) * w4 + (x - 1)) * 4;
        const dr = ((y + 1) * w4 + (x + 1)) * 4;
        // Soften single-pixel diagonal teeth while keeping straight borders untouched
        if (
          pixelsEqual(s4, u, l) &&
          !pixelsEqual(s4, u, idx) &&
          pixelsEqual(s4, r, d) &&
          !pixelsEqual(s4, u, r) &&
          pixelsEqual(s4, ul, idx) &&
          pixelsEqual(s4, dr, idx)
        ) {
          blendPixelHalf(smoothed, idx, s4, idx, u);
        }
      }
    }
  }

  const defined = enhanceSpriteDefinition(
    smoothed,
    w4,
    h4,
    tier === 'ultrahd' ? 0.92 : 0.56
  );

  return { data: defined, width: w4, height: h4 };
}

function getSourceNaturalDimensions(source: CanvasImageSource): { width: number; height: number } {
  if (typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement) {
    return { width: source.width, height: source.height };
  }
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    return { width: source.naturalWidth || source.width, height: source.naturalHeight || source.height };
  }
  if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) {
    return { width: source.width, height: source.height };
  }
  const anySrc = source as { width?: number; height?: number };
  return {
    width: typeof anySrc.width === 'number' ? anySrc.width : 0,
    height: typeof anySrc.height === 'number' ? anySrc.height : 0,
  };
}

/**
 * Returns a cached Scale4x HD / Ultra HD defined version of a sprite canvas/image,
 * or null if upscaling is unavailable or skipped (e.g. oversized surface / headless Node).
 */
export function getUpscaledSpriteCanvas(
  source: CanvasImageSource,
  tier: HdUpscaleTier
): { canvas: HTMLCanvasElement; factor: number; origW: number; origH: number } | null {
  if (tier === 'off') return null;
  if (typeof document === 'undefined' || !source || typeof source !== 'object') return null;

  const { width: origW, height: origH } = getSourceNaturalDimensions(source);
  if (origW <= 0 || origH <= 0 || origW > MAX_UPSCALED_SOURCE_DIM || origH > MAX_UPSCALED_SOURCE_DIM) {
    return null;
  }

  // Skip unloaded images
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement && !source.complete) {
    return null;
  }

  const cache = UPSCALED_CACHE_BY_TIER[tier];
  const cached = cache.get(source as object);
  if (cached) {
    return { canvas: cached.canvas, factor: cached.factor, origW, origH };
  }

  try {
    const tmp = document.createElement('canvas');
    tmp.width = origW;
    tmp.height = origH;
    const tmpCtx = tmp.getContext('2d', { willReadFrequently: true });
    if (!tmpCtx || typeof tmpCtx.getImageData !== 'function') return null;
    tmpCtx.imageSmoothingEnabled = false;
    tmpCtx.drawImage(source, 0, 0, origW, origH);
    const imgData = tmpCtx.getImageData(0, 0, origW, origH);

    const upscaled = upscaleRgbaScale4xHd(imgData.data, origW, origH, tier);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = upscaled.width;
    outCanvas.height = upscaled.height;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return null;
    const outImg = outCtx.createImageData(upscaled.width, upscaled.height);
    outImg.data.set(upscaled.data);
    outCtx.putImageData(outImg, 0, 0);

    const entry = { canvas: outCanvas, factor: 4 };
    cache.set(source as object, entry);
    return { canvas: outCanvas, factor: 4, origW, origH };
  } catch {
    return null;
  }
}

export function resolveHdUpscaleTier(
  quality: GraphicsQuality,
  sharpContoursEnabled: boolean = true
): HdUpscaleTier {
  if (!sharpContoursEnabled || quality === 'classic') return 'off';
  return quality === 'ultrahd' ? 'ultrahd' : 'hd';
}

/**
 * Installs a temporary scoped wrapper over ctx.drawImage so every sprite/tile/entity drawn
 * during a single frame automatically substitutes its cached Scale4x HD / Ultra HD defined artwork.
 * Always invoke the returned restore function inside a `finally` block.
 */
export function beginHdSpriteDrawScope(
  ctx: CanvasRenderingContext2D,
  tier: HdUpscaleTier
): () => void {
  if (tier === 'off' || typeof document === 'undefined' || typeof ctx.drawImage !== 'function') {
    return () => {};
  }

  const origDrawImage = ctx.drawImage;
  const patchedDrawImage = function (
    this: CanvasRenderingContext2D,
    image: CanvasImageSource,
    a1: number,
    a2: number,
    a3?: number,
    a4?: number,
    a5?: number,
    a6?: number,
    a7?: number,
    a8?: number
  ) {
    const hd = getUpscaledSpriteCanvas(image, tier);
    if (!hd) {
      return (origDrawImage as (...args: unknown[]) => void).apply(this, arguments as unknown as unknown[]);
    }

    const argLen = arguments.length;
    if (argLen === 3) {
      // drawImage(image, dx, dy)
      return origDrawImage.call(this, hd.canvas, 0, 0, hd.canvas.width, hd.canvas.height, a1, a2, hd.origW, hd.origH);
    }
    if (argLen === 5) {
      // drawImage(image, dx, dy, dw, dh)
      return origDrawImage.call(this, hd.canvas, 0, 0, hd.canvas.width, hd.canvas.height, a1, a2, a3!, a4!);
    }
    if (argLen === 9) {
      // drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh)
      const f = hd.factor;
      return origDrawImage.call(this, hd.canvas, a1 * f, a2 * f, a3! * f, a4! * f, a5!, a6!, a7!, a8!);
    }
    return (origDrawImage as (...args: unknown[]) => void).apply(this, arguments as unknown as unknown[]);
  };

  ctx.drawImage = patchedDrawImage as typeof ctx.drawImage;
  return () => {
    ctx.drawImage = origDrawImage;
  };
}
