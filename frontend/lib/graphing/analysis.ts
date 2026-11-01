import { evaluateAt, GraphItem } from "./engine";
import { Viewport } from "./viewport";

export interface SpecialPoint {
  kind: "root" | "intersection";
  x: number;
  y: number;
  color: string;
}

const SAMPLES = 800;
const BISECT_STEPS = 50;

/**
 * Zeros of g(x) inside [xMin, xMax]: sample for sign changes, then bisect.
 * A sign change across a pole (tan, 1/x) is rejected because |g| does not
 * shrink at the "root" bisection converges to.
 */
function zerosOf(g: (x: number) => number | null, xMin: number, xMax: number): number[] {
  const found: number[] = [];
  const step = (xMax - xMin) / SAMPLES;
  let prevX = xMin;
  let prevY = g(prevX);

  for (let i = 1; i <= SAMPLES; i++) {
    const x = xMin + i * step;
    const y = g(x);
    if (prevY !== null && y !== null) {
      if (y === 0) {
        found.push(x);
      } else if (prevY !== 0 && prevY * y < 0) {
        let lo = prevX;
        let hi = x;
        let fLo = prevY;
        for (let k = 0; k < BISECT_STEPS; k++) {
          const mid = (lo + hi) / 2;
          const fMid = g(mid);
          if (fMid === null) break;
          if (fLo * fMid <= 0) hi = mid;
          else {
            lo = mid;
            fLo = fMid;
          }
        }
        const root = (lo + hi) / 2;
        const residual = g(root);
        if (residual !== null && Math.abs(residual) < Math.max(Math.abs(prevY), Math.abs(y)) * 0.5) {
          found.push(root);
        }
      }
    }
    prevX = x;
    prevY = y;
  }
  return found;
}

/** Roots of every visible curve and intersections of every pair of curves. */
export function findSpecialPoints(
  items: GraphItem[],
  params: Record<string, number>,
  vp: Viewport
): SpecialPoint[] {
  const curves = items.filter((i) => i.visible && !i.error && i.fn && i.kind === "function");
  const points: SpecialPoint[] = [];

  for (const item of curves) {
    for (const x of zerosOf((t) => evaluateAt(item, t, params), vp.xMin, vp.xMax)) {
      points.push({ kind: "root", x, y: 0, color: item.color });
    }
  }

  for (let a = 0; a < curves.length; a++) {
    for (let b = a + 1; b < curves.length; b++) {
      const fa = curves[a];
      const fb = curves[b];
      const diff = (t: number) => {
        const ya = evaluateAt(fa, t, params);
        const yb = evaluateAt(fb, t, params);
        return ya === null || yb === null ? null : ya - yb;
      };
      for (const x of zerosOf(diff, vp.xMin, vp.xMax)) {
        const y = evaluateAt(fa, x, params);
        if (y !== null) points.push({ kind: "intersection", x, y, color: fb.color });
      }
    }
  }

  // Drop duplicates (a root of f that is also where two curves cross).
  return points.filter(
    (p, i) => !points.some((q, j) => j < i && Math.abs(q.x - p.x) < 1e-6 && Math.abs(q.y - p.y) < 1e-6)
  );
}
