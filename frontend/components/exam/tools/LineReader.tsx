"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Tech spec tool #8: "Matn ustida bir necha qatorni ochiq qoldirib,
 * qolganini xiralashtiruvchi chiziq; sudrab yuriladi." Two dimmed bands
 * with a transparent window between them, draggable with mouse or touch.
 */
export function LineReader({ onClose }: { onClose: () => void }) {
  const [top, setTop] = useState(240);
  const [height, setHeight] = useState(96);
  const dragging = useRef<number | null>(null);

  const move = useCallback((clientY: number) => {
    if (dragging.current === null) return;
    setTop(Math.max(56, clientY - dragging.current));
  }, []);

  useEffect(() => {
    function onMouseMove(e: MouseEvent) {
      move(e.clientY);
    }
    function onTouchMove(e: TouchEvent) {
      if (dragging.current !== null) {
        e.preventDefault();
        move(e.touches[0].clientY);
      }
    }
    function stop() {
      dragging.current = null;
    }
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", stop);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", stop);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", stop);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", stop);
    };
  }, [move]);

  return (
    <div className="pointer-events-none fixed inset-0 z-30">
      <div
        className="pointer-events-auto absolute inset-x-0 top-0 bg-gray-900/55"
        style={{ height: top }}
      />
      <div
        className="pointer-events-auto absolute inset-x-0 bg-gray-900/55"
        style={{ top: top + height, bottom: 0 }}
      />

      <div
        className="pointer-events-auto absolute inset-x-0 cursor-grab border-y-2 border-brand active:cursor-grabbing"
        style={{ top, height }}
        onMouseDown={(e) => {
          dragging.current = e.clientY - top;
        }}
        onTouchStart={(e) => {
          dragging.current = e.touches[0].clientY - top;
        }}
      >
        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 gap-1">
          <button
            onClick={() => setHeight((h) => Math.max(48, h - 24))}
            className="rounded bg-white/90 px-2 py-0.5 text-xs shadow"
          >
            −
          </button>
          <button
            onClick={() => setHeight((h) => Math.min(320, h + 24))}
            className="rounded bg-white/90 px-2 py-0.5 text-xs shadow"
          >
            +
          </button>
          <button onClick={onClose} className="rounded bg-white/90 px-2 py-0.5 text-xs shadow">
            Yopish
          </button>
        </div>
      </div>
    </div>
  );
}
