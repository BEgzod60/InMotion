"use client";

import { ReactNode, useCallback, useEffect, useRef, useState } from "react";

/**
 * Desktop: draggable, resizable window (tech spec: "kompyuterda sudrab
 * ko'chiriladi va o'lchami o'zgaradi"). Phone: full-screen sheet, and
 * closing it leaves the question exactly where it was.
 */
export function FloatingPanel({
  title,
  onClose,
  children,
  initialWidth = 340,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  initialWidth?: number;
}) {
  const [pos, setPos] = useState({ x: 80, y: 80 });
  const [width, setWidth] = useState(initialWidth);
  const dragState = useRef<{ dx: number; dy: number } | null>(null);
  const resizeState = useRef<{ startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    // Open roughly centred on first paint.
    setPos({ x: Math.max(16, window.innerWidth / 2 - initialWidth / 2), y: 96 });
  }, [initialWidth]);

  const onMouseMove = useCallback((e: MouseEvent) => {
    if (dragState.current) {
      setPos({ x: e.clientX - dragState.current.dx, y: e.clientY - dragState.current.dy });
    }
    if (resizeState.current) {
      const delta = e.clientX - resizeState.current.startX;
      setWidth(Math.max(260, Math.min(640, resizeState.current.startWidth + delta)));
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

  return (
    <>
      {/* phone: full-screen */}
      <div className="fixed inset-0 z-40 flex flex-col bg-white md:hidden">
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-gray-200 px-3">
          <span className="font-medium">{title}</span>
          <button onClick={onClose} className="text-sm text-brand">
            Yopish
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>

      {/* desktop: floating window */}
      <div
        className="fixed z-40 hidden overflow-hidden rounded-lg border border-gray-300 bg-white shadow-2xl md:block"
        style={{ left: pos.x, top: pos.y, width }}
      >
        <div
          onMouseDown={(e) => {
            dragState.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
          }}
          className="flex h-9 cursor-move items-center justify-between border-b border-gray-200 bg-gray-50 px-3 select-none"
        >
          <span className="text-sm font-medium">{title}</span>
          <button onClick={onClose} className="text-sm text-gray-500 hover:text-gray-900">
            ✕
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto">{children}</div>
        <div
          onMouseDown={(e) => {
            resizeState.current = { startX: e.clientX, startWidth: width };
          }}
          className="absolute bottom-0 right-0 h-4 w-4 cursor-ew-resize bg-gradient-to-tl from-gray-300 to-transparent"
          aria-label="O'lchamni o'zgartirish"
        />
      </div>
    </>
  );
}
