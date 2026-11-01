import type { SpecialPoint } from "./analysis";
import { evaluateAt, GraphItem } from "./engine";
import {
  formatTick,
  niceStep,
  toScreenX,
  toScreenY,
  toWorldX,
  Viewport,
} from "./viewport";

const AXIS_COLOR = "#374151";
const GRID_COLOR = "#e5e7eb";
const GRID_MINOR = "#f3f4f6";
const LABEL_COLOR = "#6b7280";

export function drawGrid(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  width: number,
  height: number
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  const xStep = niceStep(vp.xMax - vp.xMin, Math.max(4, Math.round(width / 80)));
  const yStep = niceStep(vp.yMax - vp.yMin, Math.max(4, Math.round(height / 60)));

  // minor grid at 1/5 of the major step
  ctx.lineWidth = 1;
  ctx.strokeStyle = GRID_MINOR;
  ctx.beginPath();
  for (let x = Math.ceil(vp.xMin / (xStep / 5)) * (xStep / 5); x <= vp.xMax; x += xStep / 5) {
    const px = Math.round(toScreenX(x, vp, width)) + 0.5;
    ctx.moveTo(px, 0);
    ctx.lineTo(px, height);
  }
  for (let y = Math.ceil(vp.yMin / (yStep / 5)) * (yStep / 5); y <= vp.yMax; y += yStep / 5) {
    const py = Math.round(toScreenY(y, vp, height)) + 0.5;
    ctx.moveTo(0, py);
    ctx.lineTo(width, py);
  }
  ctx.stroke();

  // major grid
  ctx.strokeStyle = GRID_COLOR;
  ctx.beginPath();
  for (let x = Math.ceil(vp.xMin / xStep) * xStep; x <= vp.xMax; x += xStep) {
    const px = Math.round(toScreenX(x, vp, width)) + 0.5;
    ctx.moveTo(px, 0);
    ctx.lineTo(px, height);
  }
  for (let y = Math.ceil(vp.yMin / yStep) * yStep; y <= vp.yMax; y += yStep) {
    const py = Math.round(toScreenY(y, vp, height)) + 0.5;
    ctx.moveTo(0, py);
    ctx.lineTo(width, py);
  }
  ctx.stroke();

  // axes
  const originX = toScreenX(0, vp, width);
  const originY = toScreenY(0, vp, height);
  ctx.strokeStyle = AXIS_COLOR;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (originY >= 0 && originY <= height) {
    ctx.moveTo(0, Math.round(originY) + 0.5);
    ctx.lineTo(width, Math.round(originY) + 0.5);
  }
  if (originX >= 0 && originX <= width) {
    ctx.moveTo(Math.round(originX) + 0.5, 0);
    ctx.lineTo(Math.round(originX) + 0.5, height);
  }
  ctx.stroke();

  // Tick labels. Anything that would run off the canvas is skipped rather
  // than half-drawn — a clipped "-10" reads as "1", which is worse than no
  // label at all.
  ctx.fillStyle = LABEL_COLOR;
  ctx.font = "11px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const labelY = Math.min(Math.max(originY + 4, 2), height - 14);
  for (let x = Math.ceil(vp.xMin / xStep) * xStep; x <= vp.xMax; x += xStep) {
    if (Math.abs(x) < xStep / 1000) continue;
    const label = formatTick(x, xStep);
    const px = toScreenX(x, vp, width);
    const halfWidth = ctx.measureText(label).width / 2;
    if (px - halfWidth < 1 || px + halfWidth > width - 1) continue;
    ctx.fillText(label, px, labelY);
  }

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const labelX = Math.min(Math.max(originX - 6, 24), width - 2);
  for (let y = Math.ceil(vp.yMin / yStep) * yStep; y <= vp.yMax; y += yStep) {
    if (Math.abs(y) < yStep / 1000) continue;
    const py = toScreenY(y, vp, height);
    if (py < 8 || py > height - 8) continue;
    ctx.fillText(formatTick(y, yStep), labelX, py);
  }
}

/** Samples f across the canvas, breaking the path at gaps and asymptotes. */
function sampleCurve(
  item: GraphItem,
  params: Record<string, number>,
  vp: Viewport,
  width: number,
  height: number
): { px: number; py: number }[][] {
  const segments: { px: number; py: number }[][] = [];
  let current: { px: number; py: number }[] = [];
  let previousY: number | null = null;
  const yTolerance = (vp.yMax - vp.yMin) * 4;

  for (let px = 0; px <= width; px += 1) {
    const x = toWorldX(px, vp, width);
    const y = evaluateAt(item, x, params);

    if (y === null) {
      if (current.length > 1) segments.push(current);
      current = [];
      previousY = null;
      continue;
    }

    // A jump this large across one pixel is an asymptote, not a line.
    if (previousY !== null && Math.abs(y - previousY) > yTolerance) {
      if (current.length > 1) segments.push(current);
      current = [];
    }

    current.push({ px, py: toScreenY(y, vp, height) });
    previousY = y;
  }
  if (current.length > 1) segments.push(current);
  return segments;
}

export function drawItems(
  ctx: CanvasRenderingContext2D,
  items: GraphItem[],
  params: Record<string, number>,
  vp: Viewport,
  width: number,
  height: number
): void {
  for (const item of items) {
    if (!item.visible || item.error) continue;

    if (item.kind === "point" && item.point) {
      const px = toScreenX(item.point.x, vp, width);
      const py = toScreenY(item.point.y, vp, height);
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    if (item.kind === "verticalLine" && item.xValue !== undefined) {
      const px = toScreenX(item.xValue, vp, width);
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();
      continue;
    }

    if (!item.fn) continue;
    const segments = sampleCurve(item, params, vp, width, height);

    if (item.kind === "inequality" && item.comparator) {
      const shadeDown = item.comparator === "<" || item.comparator === "<=";
      ctx.fillStyle = `${item.color}22`;
      for (const segment of segments) {
        ctx.beginPath();
        ctx.moveTo(segment[0].px, segment[0].py);
        for (const p of segment) ctx.lineTo(p.px, p.py);
        ctx.lineTo(segment[segment.length - 1].px, shadeDown ? height : 0);
        ctx.lineTo(segment[0].px, shadeDown ? height : 0);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.strokeStyle = item.color;
    ctx.lineWidth = 2;
    // strict inequalities draw a dashed boundary, like Desmos
    ctx.setLineDash(item.comparator === "<" || item.comparator === ">" ? [6, 4] : []);
    for (const segment of segments) {
      ctx.beginPath();
      ctx.moveTo(segment[0].px, segment[0].py);
      for (const p of segment) ctx.lineTo(p.px, p.py);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
}

export function drawTrace(
  ctx: CanvasRenderingContext2D,
  item: GraphItem,
  x: number,
  y: number,
  decimals: number,
  vp: Viewport,
  width: number,
  height: number
): void {
  const px = toScreenX(x, vp, width);
  const py = toScreenY(y, vp, height);

  ctx.strokeStyle = `${item.color}66`;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px, toScreenY(0, vp, height));
  ctx.moveTo(px, py);
  ctx.lineTo(toScreenX(0, vp, width), py);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = item.color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(px, py, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const label = `(${x.toFixed(decimals)}, ${y.toFixed(decimals)})`;
  ctx.font = "12px ui-monospace, monospace";
  const textWidth = ctx.measureText(label).width;
  let boxX = Math.min(Math.max(px + 10, 2), width - textWidth - 12);
  let boxY = Math.min(Math.max(py - 28, 2), height - 24);

  // The zoom controls float over the canvas' top-right corner — keep the
  // readout out from under them.
  const CONTROLS_WIDTH = 48;
  const CONTROLS_HEIGHT = 112;
  if (boxX + textWidth + 10 > width - CONTROLS_WIDTH && boxY < CONTROLS_HEIGHT) {
    const leftOfCursor = px - textWidth - 20;
    if (leftOfCursor > 2) boxX = leftOfCursor;
    else boxY = CONTROLS_HEIGHT;
  }
  ctx.fillStyle = "rgba(17, 24, 39, 0.9)";
  ctx.fillRect(boxX, boxY, textWidth + 10, 20);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, boxX + 5, boxY + 10);
}

/** Roots (hollow dots on the x-axis) and intersections (filled dots); the one under the cursor gets a label. */
export function drawSpecialPoints(
  ctx: CanvasRenderingContext2D,
  points: SpecialPoint[],
  cursor: { x: number; y: number } | null,
  vp: Viewport,
  width: number,
  height: number
): void {
  let hovered: { p: SpecialPoint; px: number; py: number } | null = null;
  let bestDist = 12; // hover radius in px

  for (const p of points) {
    const px = toScreenX(p.x, vp, width);
    const py = toScreenY(p.y, vp, height);
    if (px < 0 || px > width || py < 0 || py > height) continue;

    ctx.fillStyle = p.kind === "root" ? "#ffffff" : p.color;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (cursor) {
      const dist = Math.hypot(toScreenX(cursor.x, vp, width) - px, toScreenY(cursor.y, vp, height) - py);
      if (dist < bestDist) {
        bestDist = dist;
        hovered = { p, px, py };
      }
    }
  }

  if (!hovered) return;
  const { p, px, py } = hovered;
  const label = `${p.kind === "root" ? "Ildiz" : "Kesishish"} (${Number(p.x.toFixed(3))}, ${Number(p.y.toFixed(3))})`;
  ctx.font = "12px ui-monospace, monospace";
  const w = ctx.measureText(label).width + 10;
  const bx = Math.min(Math.max(px - w / 2, 2), width - w - 2);
  const by = py > 36 ? py - 32 : py + 12;
  ctx.fillStyle = "rgba(11, 23, 54, 0.95)";
  ctx.fillRect(bx, by, w, 20);
  ctx.fillStyle = "#fbc84e";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, bx + 5, by + 10);
}
