"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Check, CreditCard, Lock, ShieldCheck, X } from "lucide-react";
import { paymentApi, som } from "@/lib/paymentApi";
import { useAsync } from "@/lib/hooks/useAsync";
import type { Plan } from "@/features/premium/plans";

type Method = "click" | "payme" | "card";
type Provider = "click" | "payme";

/** Payme and Click both take bank cards, so "Karta" opens whichever of the two is switched on. */
function providerFor(method: Method, enabled: Record<Provider, boolean>): Provider | null {
  if (method === "card") return enabled.payme ? "payme" : enabled.click ? "click" : null;
  return enabled[method] ? method : null;
}

const METHODS: { id: Method; title: string; hint: string; badge: React.ReactNode }[] = [
  {
    id: "click",
    title: "Click",
    hint: "Click ilovasi yoki karta orqali",
    badge: <span className="flex h-11 w-[68px] items-center justify-center rounded-xl bg-[#0A84FF] text-[15px] font-extrabold text-white">Click</span>,
  },
  {
    id: "payme",
    title: "Payme",
    hint: "Payme ilovasi yoki karta orqali",
    badge: <span className="flex h-11 w-[68px] items-center justify-center rounded-xl bg-[#00CCCC] text-[15px] font-extrabold text-[#003b3b]">Payme</span>,
  },
  {
    id: "card",
    title: "Bank kartasi",
    hint: "Uzcard · Humo · Visa · Mastercard",
    badge: (
      <span className="flex h-11 w-[68px] items-center justify-center rounded-xl bg-gradient-to-br from-[#3B0764] to-[#EC4899] text-white">
        <CreditCard className="h-6 w-6" aria-hidden />
      </span>
    ),
  },
];

/** The checkout sheet: mascot hero with the price, then the payment methods. */
export function PayModal({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const providers = useAsync(() => paymentApi.providers(), []);
  const [method, setMethod] = useState<Method | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden"; // keep the page still behind the sheet
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [busy, onClose]);

  const enabled: Record<Provider, boolean> = { click: !!providers.data?.click, payme: !!providers.data?.payme };
  const available = METHODS.filter((m) => providerFor(m.id, enabled));
  const selected = method ?? available[0]?.id ?? null; // first available is pre-selected

  const pay = async () => {
    const provider = selected ? providerFor(selected, enabled) : null;
    if (!provider) return;
    setBusy(true);
    setError(null);
    try {
      const r = await paymentApi.checkout(plan.slug, provider);
      window.location.href = r.url; // Payme / Click take over and send the user back to /app/payments
    } catch (e) {
      setError(e instanceof Error ? e.message : "Xatolik yuz berdi");
      setBusy(false);
    }
  };

  return (
    <div
      className="edu-fade fixed inset-0 z-50 flex items-end justify-center bg-navy/60 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
      onMouseDown={() => !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="To'lov usulini tanlang"
        onMouseDown={(e) => e.stopPropagation()}
        className="edu-pop max-h-[94vh] w-full overflow-y-auto rounded-t-[28px] border border-line bg-card shadow-lift sm:max-w-[460px] sm:rounded-[28px]"
      >
        {/* ---- hero ---- */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#3B0764] via-[#7E22CE] to-[#EC4899] px-6 pb-6 pt-6 text-white">
          <div aria-hidden className="absolute -right-10 -top-16 h-52 w-52 rounded-full bg-[#D8B4FE]/35 blur-3xl" />
          <div aria-hidden className="absolute -bottom-20 left-10 h-44 w-44 rounded-full bg-[#EC4899]/60 blur-3xl" />
          {/* little sparkles */}
          <span aria-hidden className="edu-tick absolute right-[46%] top-5 text-lg text-[#FACC5C]">✦</span>
          <span aria-hidden className="edu-tick absolute right-6 top-[55%] text-sm text-white/70" style={{ animationDelay: "0.5s" }}>✦</span>

          <button
            type="button"
            aria-label="Yopish"
            disabled={busy}
            onClick={onClose}
            className="focusable absolute right-3 top-3 z-20 rounded-full bg-white/15 p-1.5 text-white backdrop-blur hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="relative z-10 flex items-end justify-between gap-2">
            <div className="min-w-0 pb-1">
              <p className="inline-block rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] backdrop-blur">{plan.name}</p>
              <p className="mt-3 whitespace-nowrap text-[27px] font-extrabold leading-none tracking-tight sm:text-[34px]">{som(plan.price_per_month)}</p>
              <p className="mt-1.5 text-sm text-white/75">30 kunlik obuna</p>
              <ul className="mt-3 space-y-1 text-[13px] text-white/90">
                {plan.features.slice(0, 2).map((f) => (
                  <li key={f} className="flex items-start gap-1.5">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7CF2C1]" aria-hidden />
                    <span className="line-clamp-1">{f}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Image
              src="/images/tolov-logo-hero.png"
              alt="InMotion maskoti bank kartasini ko'tarib turibdi"
              width={600}
              height={600}
              priority
              className="animate-float -mb-3 -mr-2 h-[158px] w-auto shrink-0 drop-shadow-[0_14px_18px_rgb(0_0_40/0.35)]"
            />
          </div>
        </div>

        {/* ---- methods ---- */}
        <div className="p-5 sm:p-6">
          <p className="mb-3 text-sm font-semibold text-ink">To&apos;lov usulini tanlang</p>

          {providers.loading ? (
            <div className="space-y-3"><div className="skeleton h-[68px]" /><div className="skeleton h-[68px]" /><div className="skeleton h-[68px]" /></div>
          ) : available.length === 0 ? (
            <p className="rounded-2xl bg-card-hover p-4 text-sm text-muted">To&apos;lov usullari hozircha ulanmagan. Iltimos, keyinroq urinib ko&apos;ring.</p>
          ) : (
            <div role="radiogroup" aria-label="To'lov usuli" className="space-y-2.5">
              {available.map((m, i) => {
                const on = selected === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={busy}
                    onClick={() => setMethod(m.id)}
                    style={{ "--i": i } as React.CSSProperties}
                    className={`edu-rise focusable flex w-full items-center gap-3.5 rounded-2xl border-2 p-3 text-left transition-all duration-200 active:scale-[0.99] disabled:opacity-60 ${
                      on ? "border-primary bg-primary-tint shadow-[0_10px_26px_-14px_rgb(var(--primary)/0.8)]" : "border-line bg-card hover:-translate-y-0.5 hover:border-primary/40"
                    }`}
                  >
                    {m.badge}
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold text-ink">{m.title}</span>
                      <span className="block truncate text-xs text-muted">{m.hint}</span>
                    </span>
                    <span
                      aria-hidden
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${on ? "border-primary bg-primary text-on-primary" : "border-line"}`}
                    >
                      {on && <Check className="edu-pop h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">{error}</p>}

          <div className="mt-5 flex items-center justify-between rounded-2xl bg-card-hover px-4 py-3">
            <span className="text-sm text-muted">Jami to&apos;lov</span>
            <span className="text-xl font-extrabold tabular-nums text-ink">{som(plan.price_per_month)}</span>
          </div>

          <button
            type="button"
            className="btn-primary focusable mt-4 h-[52px] w-full text-base"
            disabled={busy || !selected || available.length === 0}
            onClick={pay}
          >
            <Lock className="h-4 w-4" aria-hidden /> {busy ? "Ochilmoqda…" : "To'lovga o'tish"}
          </button>

          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-green-600" aria-hidden />
            Karta ma&apos;lumotlari InMotion&apos;da saqlanmaydi: to&apos;lov Payme/Click himoyalangan sahifasida amalga oshadi.
          </p>
        </div>
      </div>
    </div>
  );
}
