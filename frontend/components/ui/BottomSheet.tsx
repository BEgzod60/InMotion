"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

/**
 * Mobile-only panel that rises from the bottom edge. Used for menus that
 * would otherwise unfold from the top bar and push the page down.
 *
 * Hidden from `lg` up, where the desktop navigation is shown instead. It
 * locks page scroll while open and closes on Escape or a tap on the scrim.
 * Render it outside any element with `backdrop-filter`, which would turn
 * `fixed` positioning into positioning relative to that element.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label={title}>
      <div
        className="absolute inset-0 animate-overlay-in bg-black/55 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[88vh] animate-sheet-up flex-col rounded-t-3xl border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] shadow-lift">
        <div className="mx-auto mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-line" aria-hidden />
        <div className="flex shrink-0 items-center justify-between px-5 pb-2 pt-3">
          <h2 className="text-base font-bold text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="focusable rounded-xl p-2 text-muted hover:bg-card-hover hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5">{children}</div>
      </div>
    </div>
  );
}
