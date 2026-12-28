// Profile-photo crop geometry, shared by the editor preview and the
// saved-canvas crop so what you drag is exactly what gets saved.
//
// Model: the crop window is a square of side min(W,H)/zoom in natural
// pixels, positioned at ((W-crop)*x/100, (H-crop)*y/100) — the same
// math finish() uses on the canvas. The preview scales the image so
// that window exactly fills the square frame, expressed in % of frame
// size so it is resolution independent.
//
// (The old preview used object-fit:cover + object-position + scale().
// For a square photo in a square frame object-position has no overflow
// to move within, so dragging changed state but never the picture.)

export interface CropLayout {
  /** Image width/height as % of frame size. */
  widthPct: number;
  heightPct: number;
  /** Image top-left offset as % of frame size (<= 0). */
  leftPct: number;
  topPct: number;
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

export function cropLayout(
  naturalW: number,
  naturalH: number,
  x: number,
  y: number,
  zoom: number,
): CropLayout {
  const m = Math.min(naturalW, naturalH) || 1;
  const ax = naturalW / m; // >= 1
  const ay = naturalH / m; // >= 1
  return {
    widthPct: ax * zoom * 100,
    heightPct: ay * zoom * 100,
    leftPct: -(ax * zoom - 1) * clamp(x, 0, 100),
    topPct: -(ay * zoom - 1) * clamp(y, 0, 100),
  };
}

/**
 * Convert a drag delta (pixels, frameSize = frame side in pixels) into
 * new x/y percentages such that the image follows the pointer 1:1.
 * An axis with no overflow (e.g. square photo at zoom 1) cannot pan
 * and is left unchanged. Result is clamped 0..100, which by the model
 * above always keeps the image covering the frame.
 */
export function panCrop(
  naturalW: number,
  naturalH: number,
  startX: number,
  startY: number,
  zoom: number,
  dxPx: number,
  dyPx: number,
  frameSizePx: number,
): { x: number; y: number } {
  const m = Math.min(naturalW, naturalH) || 1;
  const frame = frameSizePx || 220;
  const overflowX = (naturalW / m) * zoom - 1; // in frame widths
  const overflowY = (naturalH / m) * zoom - 1;
  return {
    x:
      overflowX > 0.001
        ? clamp(startX - (100 * dxPx) / frame / overflowX, 0, 100)
        : startX,
    y:
      overflowY > 0.001
        ? clamp(startY - (100 * dyPx) / frame / overflowY, 0, 100)
        : startY,
  };
}

// ---- Recipe photo crop (aspect presets) + rotate --------------------
// Same model as the profile cropper, generalized to a frame aspect
// A = width/height. The crop window is the largest A-aspect rectangle
// that fits the image, shrunk by zoom, positioned by x/y percentages.
// Recipe hero/card display is landscape (hero ~3:2 on phones), so the
// editor defaults to 3:2; 4:3, 1:1, 16:9 and Original are presets.

export interface CropRect { sx: number; sy: number; sw: number; sh: number }

export function aspectCropRect(
  naturalW: number, naturalH: number, aspect: number,
  x: number, y: number, zoom: number,
): CropRect {
  const W = Math.max(1, naturalW), H = Math.max(1, naturalH);
  const A = aspect > 0 ? aspect : W / H;
  const z = clamp(zoom || 1, 1, 4);
  let sw: number, sh: number;
  if (W / H > A) { sh = H / z; sw = sh * A; } else { sw = W / z; sh = sw / A; }
  sw = Math.min(sw, W); sh = Math.min(sh, H);
  return {
    sx: (W - sw) * clamp(x, 0, 100) / 100,
    sy: (H - sh) * clamp(y, 0, 100) / 100,
    sw, sh,
  };
}

/** Preview layout: img size/offset as % of frame width (left/width)
 *  and frame height (top/height), so the crop window fills the frame. */
export function aspectCropLayout(
  naturalW: number, naturalH: number, aspect: number,
  x: number, y: number, zoom: number,
): CropLayout {
  const r = aspectCropRect(naturalW, naturalH, aspect, x, y, zoom);
  const widthPct = (Math.max(1, naturalW) / r.sw) * 100;
  const heightPct = (Math.max(1, naturalH) / r.sh) * 100;
  return {
    widthPct, heightPct,
    leftPct: -(widthPct - 100) * clamp(x, 0, 100) / 100,
    topPct: -(heightPct - 100) * clamp(y, 0, 100) / 100,
  };
}

export function panAspectCrop(
  naturalW: number, naturalH: number, aspect: number,
  startX: number, startY: number, zoom: number,
  dxPx: number, dyPx: number, frameWidthPx: number,
): { x: number; y: number } {
  const A = aspect > 0 ? aspect : Math.max(1, naturalW) / Math.max(1, naturalH);
  const frameW = frameWidthPx || 320;
  const frameH = frameW / A;
  const r = aspectCropRect(naturalW, naturalH, A, 50, 50, zoom);
  const overflowX = Math.max(1, naturalW) / r.sw - 1; // frame widths
  const overflowY = Math.max(1, naturalH) / r.sh - 1; // frame heights
  return {
    x: overflowX > 0.001 ? clamp(startX - (100 * dxPx) / frameW / overflowX, 0, 100) : startX,
    y: overflowY > 0.001 ? clamp(startY - (100 * dyPx) / frameH / overflowY, 0, 100) : startY,
  };
}

/** Normalize a rotation to 0/90/180/270 (clockwise degrees). */
export function normalizeRotation(deg: number): number {
  return ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
}

export function rotatedDims(w: number, h: number, deg: number): { w: number; h: number } {
  const d = normalizeRotation(deg);
  return d === 90 || d === 270 ? { w: h, h: w } : { w, h };
}
