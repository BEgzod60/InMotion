"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, X, XCircle } from "lucide-react";

/* ------------------------------------------------------------------ toasts */

type ToastKind = "success" | "error";
interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
}

interface ToastApi {
  success: (text: string) => void;
  error: (text: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** Short, self-dismissing feedback for admin actions ("Saqlandi", errors). */
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <AdminProviders>");
  return ctx;
}

/* ----------------------------------------------------------------- confirm */

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  /** Red button for destructive actions. */
  danger?: boolean;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<ConfirmFn | null>(null);

/** `await confirm({...})` — a styled replacement for window.confirm. */
export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used inside <AdminProviders>");
  return ctx;
}

export function AdminProviders({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const push = useCallback((kind: ToastKind, text: string) => {
    const id = nextId.current++;
    setToasts((list) => [...list, { id, kind, text }]);
    // Errors stay a little longer: they are the ones worth reading.
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), kind === "error" ? 6000 : 3200);
  }, []);

  const toastApi = useRef<ToastApi>({
    success: (text) => push("success", text),
    error: (text) => push("error", text),
  }).current;

  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const confirm = useCallback<ConfirmFn>(
    (options) => new Promise<boolean>((resolve) => setDialog({ ...options, resolve })),
    [],
  );
  const close = (ok: boolean) => {
    dialog?.resolve(ok);
    setDialog(null);
  };

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  return (
    <ToastContext.Provider value={toastApi}>
      <ConfirmContext.Provider value={confirm}>
        {children}

        <div className="pointer-events-none fixed bottom-5 right-5 z-[120] flex w-[min(380px,calc(100vw-2.5rem))] flex-col gap-3">
          {toasts.map((t) => (
            <div
              key={t.id}
              role={t.kind === "error" ? "alert" : "status"}
              className={`pointer-events-auto flex animate-fade-up items-start gap-3 rounded-2xl border bg-card p-4 shadow-lift ${
                t.kind === "error" ? "border-rose-500/50" : "border-[#0E9F6E]/50"
              }`}
            >
              {t.kind === "error" ? (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" aria-hidden />
              ) : (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0E9F6E]" aria-hidden />
              )}
              <p className="flex-1 text-base text-ink">{t.text}</p>
              <button
                type="button"
                onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))}
                aria-label="Yopish"
                className="focusable rounded-lg p-0.5 text-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        {dialog && (
          <div
            className="fixed inset-0 z-[130] flex items-center justify-center bg-navy/60 p-4 backdrop-blur-sm"
            onClick={(e) => e.target === e.currentTarget && close(false)}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="confirm-title"
              className="w-full max-w-md animate-fade-up rounded-3xl bg-card p-7 shadow-2xl"
            >
              <div className="flex items-start gap-4">
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                    dialog.danger ? "bg-rose-500/15 text-rose-500" : "bg-primary-tint text-primary"
                  }`}
                >
                  <AlertTriangle className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <h2 id="confirm-title" className="text-xl font-bold text-ink">
                    {dialog.title}
                  </h2>
                  {dialog.message && <p className="mt-2 text-base leading-relaxed text-muted">{dialog.message}</p>}
                </div>
              </div>
              <div className="mt-7 flex justify-end gap-3">
                <button type="button" onClick={() => close(false)} className="btn-ghost focusable h-11 px-5 text-base">
                  Bekor qilish
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => close(true)}
                  className={`focusable btn h-11 px-5 text-base ${
                    dialog.danger ? "bg-rose-600 text-white hover:bg-rose-700" : "bg-primary text-on-primary hover:bg-primary-soft"
                  }`}
                >
                  {dialog.confirmLabel ?? "Tasdiqlash"}
                </button>
              </div>
            </div>
          </div>
        )}
      </ConfirmContext.Provider>
    </ToastContext.Provider>
  );
}
