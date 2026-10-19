export interface Viewport {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export const DEFAULT_VIEWPORT: Viewport = { xMin: -10, xMax: 10, yMin: -10, yMax: 10 };

export function toScreenX(x: number, vp: Viewport, width: number): number {
  return ((x - vp.xMin) / (vp.xMax - vp.xMin)) * width;
}

export function toScreenY(y: number, vp: Viewport, height: number): number {
  return height - ((y - vp.yMin) / (vp.yMax - vp.yMin)) * height;
}

export function toWorldX(px: number, vp: Viewport, width: number): number {
  return vp.xMin + (px / width) * (vp.xMax - vp.xMin);
}

export function toWorldY(py: number, vp: Viewport, height: number): number {
  return vp.yMin + ((height - py) / height) * (vp.yMax - vp.yMin);
}

/** Nearest "nice" step (1, 2, 5 × 10^k) giving roughly `target` gridlines. */
export function niceStep(span: number, target = 10): number {
  const rough = span / target;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rough)));
  const normalized = rough / magnitude;
  const step = normalized >= 5 ? 5 : normalized >= 2 ? 2 : 1;
  return step * magnitude;
}

export function formatTick(value: number, step: number): string {
  if (Math.abs(value) < step / 1000) return "0";
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  return value.toFixed(Math.min(decimals, 4)).replace(/\.?0+$/, "");
}

export function pan(vp: Viewport, dxWorld: number, dyWorld: number): Viewport {
  return {
    xMin: vp.xMin - dxWorld,
    xMax: vp.xMax - dxWorld,
    yMin: vp.yMin - dyWorld,
    yMax: vp.yMax - dyWorld,
  };
}

/** Zoom by `factor` (>1 zooms out) around a world-space anchor point. */
export function zoom(vp: Viewport, factor: number, anchorX: number, anchorY: number): Viewport {
  const next = {
    xMin: anchorX + (vp.xMin - anchorX) * factor,
    xMax: anchorX + (vp.xMax - anchorX) * factor,
    yMin: anchorY + (vp.yMin - anchorY) * factor,
    yMax: anchorY + (vp.yMax - anchorY) * factor,
  };
  // Guard against zooming past float precision in either direction.
  const span = next.xMax - next.xMin;
  if (span < 1e-6 || span > 1e9) return vp;
  return next;
}
