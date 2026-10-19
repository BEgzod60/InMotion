"use client";

import { ReactNode, useCallback, useEffect, useRef, useState } from "react";

/** Tracks the md breakpoint so the panel renders one layout, not both. */
function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return isDesktop;
}

/**
 * Desktop: draggable, resizable window (tech spec: "kompyuterda sudrab
 * ko'chiriladi va o'lchami o'zgaradi"). Phone: full-screen sheet, and
 * closing it leaves the question exactly where it was.
 *
 * Only one of the two layouts is mounted at a time — rendering both and
 * hiding one with CSS would duplicate `children`, which for the graphing
 * calculator meant two canvases and two expression lists fighting over the
 * same state.
 */
export function FloatingPanel({
  title,
  onClose,
  children,
  initialWidth = 340,
  initialHeight,
  resizable = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  initialWidth?: number;
  /** Fixed body height; enables vertical resizing when `resizable` is set. */
  initialHeight?: number;
  resizable?: boolean;
}) {
  const isDesktop = useIsDesktop();
  const [pos, setPos] = useState({ x: 80, y: 80 });
  const [size, setSize] = useState({ width: initialWidth, height: initialHeight ?? 0 });
  const dragState = useRef<{ dx: number; dy: number } | null>(null);
  const resizeState = useRef<{
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
  } | null>(null);

  useEffect(() => {
    // Open roughly centred on first paint, clamped to the viewport.
    setPos({
      x: Math.max(16, window.innerWidth / 2 - initialWidth / 2),
      y: Math.max(16, Math.min(96, window.innerHeight - (initialHeight ?? 320) - 80)),
    });
  }, [initialHeight, initialWidth]);

  const onMouseMove = useCallback((e: MouseEvent) => {
    if (dragState.current) {
      setPos({ x: e.clientX - dragState.current.dx, y: e.clientY - dragState.current.dy });
    }
    if (resizeState.current) {
      const { startX, startY, startWidth, startHeight } = resizeState.current;
      setSize({
        width: Math.max(280, Math.min(900, startWidth + (e.clientX - startX))),
        height: startHeight
          ? Math.max(240, Math.min(720, startHeight + (e.clientY - startY)))
          : 0,
      });
    }
  }, []);

  const onMouseUp = useCallback(() => {
    dragState.current = null;
    resizeState.current = null;
  }, []);

  useEffect(() => {
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [onMouseMove, onMouseUp]);

  if (!isDesktop) {
    return (
      <div className="fixed inset-0 z-40 flex flex-col bg-white">
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-gray-200 px-3">
          <span className="font-medium">{title}</span>
          <button onClick={onClose} className="text-sm text-brand">
            Yopish
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    );
  }

  return (
    <div
      className="fixed z-40 flex flex-col overflow-hidden rounded-lg border border-gray-300 bg-white shadow-2xl"
      style={{ left: pos.x, top: pos.y, width: size.width }}
    >
      <div
        onMouseDown={(e) => {
          dragState.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
        }}
        className="flex h-9 shrink-0 cursor-move select-none items-center justify-between border-b border-gray-200 bg-gray-50 px-3"
      >
        <span className="text-sm font-medium">{title}</span>
        <button onClick={onClose} className="text-sm text-gray-500 hover:text-gray-900">
          ✕
        </button>
      </div>

      <div
        className="min-h-0 overflow-y-auto"
        style={size.height ? { height: size.height } : { maxHeight: "70vh" }}
      >
        {children}
      </div>

      <div
        onMouseDown={(e) => {
          resizeState.current = {
            startX: e.clientX,
            startY: e.clientY,
            startWidth: size.width,
            startHeight: size.height,
          };
        }}
        className={`absolute bottom-0 right-0 h-4 w-4 bg-gradient-to-tl from-gray-300 to-transparent ${
          resizable && size.height ? "cursor-nwse-resize" : "cursor-ew-resize"
        }`}
        aria-label="O'lchamni o'zgartirish"
      />
    </div>
  );
}
