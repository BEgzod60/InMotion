"use client";

import { Minus, X, Maximize2 } from "lucide-react";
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

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * The calculator's window (Reference and the other tools keep the original
 * `FloatingPanel`). Desktop: draggable (mouse + touch + pen), resizable window that can be
 * minimised to a small pill. Phone: bottom sheet that leaves the top of the
 * question visible, also minimisable.
 *
 * Only one of the two layouts is mounted at a time — rendering both and
 * hiding one with CSS would duplicate `children`, which for the graphing
 * calculator meant two canvases and two expression lists fighting over the
 * same state.
 *
 * `open={false}` hides the panel without unmounting it, so a tool keeps its
 * state (history, typed expressions) while the student closes and reopens it.
 */
export function CalculatorPanel({
  title,
  onClose,
  children,
  initialWidth = 340,
  initialHeight,
  resizable = false,
  open = true,
  variant = "light",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  initialWidth?: number;
  /** Fixed body height; enables vertical resizing when `resizable` is set. */
  initialHeight?: number;
  resizable?: boolean;
  open?: boolean;
  /** "navy" matches the InMotion calculator; "light" is the plain tool window. */
  variant?: "light" | "navy";
}) {
  const isDesktop = useIsDesktop();
  const [pos, setPos] = useState({ x: 80, y: 80 });
  const [size, setSize] = useState({ width: initialWidth, height: initialHeight ?? 0 });
  const [minimized, setMinimized] = useState(false);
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

  const onPointerMove = useCallback((e: PointerEvent) => {
    if (dragState.current) {
      // Keep the title bar reachable so the panel can never be lost off-screen.
      setPos({
        x: clamp(e.clientX - dragState.current.dx, 8 - 200, window.innerWidth - 80),
        y: clamp(e.clientY - dragState.current.dy, 0, window.innerHeight - 40),
      });
    }
    if (resizeState.current) {
      const { startX, startY, startWidth, startHeight } = resizeState.current;
      setSize({
        width: clamp(startWidth + (e.clientX - startX), 280, 900),
        height: startHeight ? clamp(startHeight + (e.clientY - startY), 240, 720) : 0,
      });
    }
  }, []);

  const onPointerUp = useCallback(() => {
    dragState.current = null;
    resizeState.current = null;
  }, []);

  useEffect(() => {
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [onPointerMove, onPointerUp]);

  const navy = variant === "navy";
  const shell = navy
    ? "border-[#4C1D95] bg-[#150A22] text-white"
    : "border-gray-300 bg-white text-gray-900";
  const bar = navy ? "border-[#4C1D95] bg-[#100618]" : "border-gray-200 bg-gray-50";
  const iconBtn = navy
    ? "text-[#D8B4FE] hover:bg-white/10 hover:text-white"
    : "text-gray-500 hover:bg-gray-200 hover:text-gray-900";

  const controls = (
    <div className="flex items-center gap-0.5" onPointerDown={(e) => e.stopPropagation()}>
      <button
        onClick={() => setMinimized((m) => !m)}
        aria-label={minimized ? "Kattalashtirish" : "Kichraytirish"}
        className={`flex h-7 w-7 items-center justify-center rounded ${iconBtn}`}
      >
        {minimized ? <Maximize2 className="h-3.5 w-3.5" /> : <Minus className="h-4 w-4" />}
      </button>
      <button
        onClick={onClose}
        aria-label="Yopish"
        className={`flex h-7 w-7 items-center justify-center rounded ${iconBtn}`}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );

  if (!isDesktop) {
    // Bottom sheet: the question's top stays visible above it.
    return (
      <div
        className={`fixed inset-x-0 bottom-0 z-40 flex flex-col overflow-hidden rounded-t-2xl border-t shadow-2xl ${shell}`}
        style={{ display: open ? undefined : "none", maxHeight: "78vh" }}
      >
        <div className={`flex h-11 shrink-0 items-center justify-between border-b px-3 ${bar}`}>
          <span className="text-sm font-semibold">{title}</span>
          {controls}
        </div>
        {/* Kept mounted while minimised so the tool's state survives. */}
        <div className="min-h-0 flex-1 overflow-y-auto" style={{ display: minimized ? "none" : undefined }}>
          {children}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`fixed z-40 flex flex-col overflow-hidden rounded-xl border shadow-2xl ${shell}`}
      style={{
        left: pos.x,
        top: pos.y,
        width: minimized ? 220 : size.width,
        display: open ? undefined : "none",
      }}
    >
      <div
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          dragState.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
        }}
        className={`flex h-9 shrink-0 cursor-move touch-none select-none items-center justify-between border-b pl-3 pr-1 ${bar}`}
      >
        <span className="text-sm font-semibold">{title}</span>
        {controls}
      </div>

      <div
        className="min-h-0 overflow-y-auto"
        style={
          minimized
            ? { display: "none" }
            : size.height
              ? { height: size.height }
              : { maxHeight: "70vh" }
        }
      >
        {children}
      </div>

      {!minimized && (
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            resizeState.current = {
              startX: e.clientX,
              startY: e.clientY,
              startWidth: size.width,
              startHeight: size.height,
            };
          }}
          className={`absolute bottom-0 right-0 h-4 w-4 touch-none bg-gradient-to-tl ${
            navy ? "from-[#4a64a8]" : "from-gray-300"
          } to-transparent ${resizable && size.height ? "cursor-nwse-resize" : "cursor-ew-resize"}`}
          aria-label="O'lchamni o'zgartirish"
        />
      )}
    </div>
  );
}
