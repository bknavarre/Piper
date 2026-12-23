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
