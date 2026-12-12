"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { X } from "lucide-react";

/**
 * Phone navigation: a panel that slides in from the left over a dimmed scrim.
 *
 * It is portalled to <body> because the site headers use `backdrop-blur`,
 * which turns the header into the containing block for `fixed` children and
 * would pin the drawer inside the 64px bar instead of the viewport.
 * The panel stays mounted so the slide works in both directions; while closed
 * it is `invisible` (and `inert`), so it cannot take focus.
 */
export function MobileDrawer({
  open,
  onClose,
  homeHref,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  homeHref: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { t } = useLanguage();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Lock page scroll while open and close on Escape.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!mounted) return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-[60] xl:hidden ${open ? "" : "pointer-events-none invisible delay-300"}`}
      style={{ transitionProperty: "visibility" }}
    >
      <div
        onClick={onClose}
        aria-hidden
        className={`absolute inset-0 bg-black/55 backdrop-blur-[2px] transition-opacity duration-300 ${
          open ? "opacity-100" : "opacity-0"
        }`}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t("drawer.menu")}
        // @ts-expect-error `inert` is valid HTML but missing from React 18 types
        inert={open ? undefined : ""}
        className={`absolute inset-y-0 left-0 flex w-[min(86vw,22rem)] flex-col border-r border-line bg-bg shadow-[8px_0_40px_-8px_rgb(0_0_0/0.5)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
          <Link href={homeHref} onClick={onClose} className="focusable flex items-center gap-2 rounded-xl" aria-label="InMotion">
            <Image src="/images/m-logo.png" alt="" width={32} height={32} className="h-8 w-8 object-contain" />
            <span className="text-xl font-extrabold tracking-tight text-ink">
              <span className="text-primary">In</span>Motion
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("drawer.close")}
            className="focusable rounded-xl p-2.5 text-muted transition-colors hover:bg-card-hover hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">{children}</div>

        {footer && (
          <div className="shrink-0 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>
        )}
      </aside>
    </div>,
    document.body,
  );
}
