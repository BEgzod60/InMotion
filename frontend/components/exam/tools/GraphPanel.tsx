"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { findSpecialPoints } from "@/lib/graphing/analysis";
import { evaluateAt, GraphItem } from "@/lib/graphing/engine";
import { drawGrid, drawItems, drawSpecialPoints, drawTrace } from "@/lib/graphing/render";
import {
  DEFAULT_VIEWPORT,
  pan,
  toWorldX,
  toWorldY,
  Viewport,
  zoom,
} from "@/lib/graphing/viewport";

/**
 * How many decimals the trace readout shows, derived from the zoom level:
 * enough to distinguish neighbouring pixels, never fewer than 2 so a value
 * at a gridline reads as "2.00" rather than "2".
 */
function traceDecimals(vp: Viewport, width: number): number {
  if (width <= 0) return 2;
  const worldPerPixel = (vp.xMax - vp.xMin) / width;
  return Math.max(2, Math.min(8, Math.ceil(-Math.log10(worldPerPixel))));
}

/** Canvas surface: draws the grid and every visible expression, and owns
 * pan / zoom / trace interaction. */
export function GraphPanel({
  items,
  params,
}: {
  items: GraphItem[];
  params: Record<string, number>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<Viewport>(DEFAULT_VIEWPORT);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const dragging = useRef<{ x: number; y: number } | null>(null);
  const pinch = useRef<number | null>(null);
  const [showPoints, setShowPoints] = useState(true);

  // Roots and intersections inside the visible window; recomputed on pan/zoom.
  const special = useMemo(
    () => (showPoints ? findSpecialPoints(items, params, viewport) : []),
    [items, params, showPoints, viewport]
  );

  // Track the container size so the canvas stays crisp when the panel resizes.
  useEffect(() => {
    const element = wrapperRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setSize({
        width: Math.floor(entry.contentRect.width),
        height: Math.floor(entry.contentRect.height),
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    drawGrid(ctx, viewport, size.width, size.height);
    drawItems(ctx, items, params, viewport, size.width, size.height);
    drawSpecialPoints(ctx, special, cursor, viewport, size.width, size.height);

    // Trace the topmost visible curve under the cursor.
    if (cursor) {
      const target = items.find((i) => i.visible && !i.error && i.fn && i.kind === "function");
      if (target) {
        // Evaluate at the *displayed* x, not the raw cursor position —
        // otherwise x=1.995 renders as "2.00" while y comes from 1.995², and
        // the readout reads (2.00, 3.98) for a parabola.
        const decimals = traceDecimals(viewport, size.width);
        const snappedX = Number(cursor.x.toFixed(decimals));
        const y = evaluateAt(target, snappedX, params);
        if (y !== null) {
          drawTrace(ctx, target, snappedX, y, decimals, viewport, size.width, size.height);
        }
      }
    }
  }, [cursor, items, params, size.height, size.width, special, viewport]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  function handleWheel(e: React.WheelEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const anchorX = toWorldX(e.clientX - rect.left, viewport, size.width);
    const anchorY = toWorldY(e.clientY - rect.top, viewport, size.height);
    setViewport((vp) => zoom(vp, e.deltaY > 0 ? 1.12 : 0.89, anchorX, anchorY));
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = { x: e.clientX, y: e.clientY };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();

    if (dragging.current) {
      const dxPixels = e.clientX - dragging.current.x;
      const dyPixels = e.clientY - dragging.current.y;
      dragging.current = { x: e.clientX, y: e.clientY };
      const spanX = viewport.xMax - viewport.xMin;
      const spanY = viewport.yMax - viewport.yMin;
      setViewport((vp) =>
        pan(vp, (dxPixels / size.width) * spanX, (-dyPixels / size.height) * spanY)
      );
      return;
    }

    setCursor({
      x: toWorldX(e.clientX - rect.left, viewport, size.width),
      y: toWorldY(e.clientY - rect.top, viewport, size.height),
    });
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.releasePointerCapture(e.pointerId);
    dragging.current = null;
  }

  // Pinch-to-zoom on touch devices.
  function handleTouchMove(e: React.TouchEvent<HTMLCanvasElement>) {
    if (e.touches.length !== 2) return;
    e.preventDefault();
    const distance = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY
    );
    if (pinch.current !== null) {
      const factor = pinch.current / distance;
      const centerX = (viewport.xMin + viewport.xMax) / 2;
      const centerY = (viewport.yMin + viewport.yMax) / 2;
      setViewport((vp) => zoom(vp, factor, centerX, centerY));
    }
    pinch.current = distance;
  }

  function zoomBy(factor: number) {
    const centerX = (viewport.xMin + viewport.xMax) / 2;
    const centerY = (viewport.yMin + viewport.yMax) / 2;
    setViewport((vp) => zoom(vp, factor, centerX, centerY));
  }

  return (
    <div ref={wrapperRef} className="relative h-full w-full bg-white">
      <canvas
        ref={canvasRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragging.current = null;
          setCursor(null);
        }}
        onTouchMove={handleTouchMove}
        onTouchEnd={() => {
          pinch.current = null;
        }}
        className="h-full w-full cursor-crosshair touch-none"
      />

      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <button
          onClick={() => zoomBy(0.8)}
          className="h-8 w-8 rounded border border-gray-300 bg-white text-lg leading-none shadow-sm hover:bg-gray-50"
          aria-label="Kattalashtirish"
        >
          +
        </button>
        <button
          onClick={() => zoomBy(1.25)}
          className="h-8 w-8 rounded border border-gray-300 bg-white text-lg leading-none shadow-sm hover:bg-gray-50"
          aria-label="Kichiklashtirish"
        >
          −
        </button>
        <button
          onClick={() => setShowPoints((v) => !v)}
          aria-pressed={showPoints}
          className={`h-8 w-8 rounded border text-sm shadow-sm ${
            showPoints
              ? "border-[#0165FE] bg-[#0165FE] text-white"
              : "border-gray-300 bg-white hover:bg-gray-50"
          }`}
          aria-label="Ildiz va kesishish nuqtalari"
          title="Ildiz va kesishish nuqtalari"
        >
          ∩
        </button>
        <button
          onClick={() => setViewport(DEFAULT_VIEWPORT)}
          className="h-8 w-8 rounded border border-gray-300 bg-white text-xs shadow-sm hover:bg-gray-50"
          aria-label="Boshlang'ich ko'rinish"
          title="Boshlang'ich ko'rinish"
        >
          ⌂
        </button>
      </div>
    </div>
  );
}
