"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, X } from "lucide-react";
import { paymentApi, PROVIDER_LABEL, som } from "@/lib/paymentApi";
import { useAsync } from "@/lib/hooks/useAsync";
import type { Plan } from "@/features/premium/plans";

const BRAND: Record<"payme" | "click", string> = {
  payme: "bg-[#00CCCC] text-[#003b3b]",
  click: "bg-[#0A84FF] text-white",
};

/** Pick Payme or Click, then the browser is sent to the provider's checkout. */
export function PayModal({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const providers = useAsync(() => paymentApi.providers(), []);
  const [busy, setBusy] = useState<"payme" | "click" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const pay = async (provider: "payme" | "click") => {
    setBusy(provider);
    setError(null);
    try {
      const r = await paymentApi.checkout(plan.slug, provider);
      window.location.href = r.url; // leave for Payme / Click; they return the user to /app/payments
    } catch (e) {
      setError(e instanceof Error ? e.message : "Xatolik yuz berdi");
      setBusy(null);
    }
  };

  const enabled = (["payme", "click"] as const).filter((p) => providers.data?.[p]);

  return (
    <div className="edu-fade fixed inset-0 z-50 flex items-end justify-center bg-navy/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={() => !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="To'lov usulini tanlang" onMouseDown={(e) => e.stopPropagation()} className="edu-pop w-full rounded-t-3xl border border-line bg-card p-6 shadow-lift sm:max-w-md sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{plan.name}</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">{som(plan.price_per_month)}</h2>
            <p className="text-sm text-muted">30 kunlik obuna</p>
          </div>
          <button type="button" aria-label="Yopish" disabled={!!busy} onClick={onClose} className="focusable rounded-lg p-1.5 text-muted hover:bg-card-hover hover:text-ink"><X className="h-5 w-5" /></button>
        </div>

        <p className="mb-3 mt-6 text-sm font-semibold text-ink">To&apos;lov usulini tanlang</p>
        {providers.loading ? (
          <div className="space-y-3"><div className="skeleton h-14" /><div className="skeleton h-14" /></div>
        ) : enabled.length === 0 ? (
          <p className="rounded-xl bg-card-hover p-4 text-sm text-muted">To&apos;lov usullari hozircha ulanmagan. Iltimos, keyinroq urinib ko&apos;ring.</p>
        ) : (
          <div className="space-y-3">
            {enabled.map((p) => (
              <button key={p} type="button" disabled={!!busy} onClick={() => pay(p)} className={`focusable flex h-14 w-full items-center justify-center rounded-2xl text-lg font-extrabold tracking-wide transition-transform hover:-translate-y-0.5 active:scale-[0.99] disabled:opacity-60 ${BRAND[p]}`}>
                {busy === p ? "Ochilmoqda…" : PROVIDER_LABEL[p]}
              </button>
            ))}
          </div>
        )}
        {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">{error}</p>}
        <p className="mt-5 flex items-center gap-2 text-xs text-muted"><ShieldCheck className="h-4 w-4 shrink-0 text-green-600" /> Karta ma&apos;lumotlari UPscore&apos;da saqlanmaydi: to&apos;lov Payme/Click sahifasida amalga oshadi.</p>
      </div>
    </div>
  );
}
