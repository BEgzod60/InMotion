"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useEffect, useState } from "react";
import { formatClock } from "@/lib/useServerTimer";
import { ArrowRight, Coffee, Eye, Loader2, Sparkles } from "lucide-react";

const BREAK_MS = 10 * 60 * 1000;
const RADIUS = 72;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function BreakScreen({
  onContinue,
  starting,
}: {
  onContinue: () => void;
  starting: boolean;
}) {
  const { t } = useLanguage();
  const [remaining, setRemaining] = useState(BREAK_MS);

  useEffect(() => {
    const startedAt = Date.now();
    const id = window.setInterval(() => {
      setRemaining(Math.max(0, BREAK_MS - (Date.now() - startedAt)));
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  const fraction = Math.max(0, Math.min(1, remaining / BREAK_MS));
  const over = remaining === 0;

  return (
    <div className="edu-fade mx-auto flex h-full max-w-xl flex-col items-center justify-center p-6 text-center">
      {/* Top Badge */}
      <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/10 px-4 py-1.5 text-xs font-bold text-sky-500">
        <Coffee className="h-4 w-4" />
        <span>Tanaffus vaqti (Break Time)</span>
      </div>

      <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
        Dam oling va kuch to&apos;plang
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted">
        Birinchi qism muvaffaqiyatli topshirildi. Keyingi qism boshlanishidan oldin biroz hordiq chiqaring.
      </p>

      {/* Circular Animated Clock */}
      <div className="relative my-8 h-52 w-52">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
          <circle
            cx="80"
            cy="80"
            r={RADIUS}
            fill="none"
            stroke="rgb(var(--line))"
            strokeWidth="8"
          />
          <circle
            cx="80"
            cy="80"
            r={RADIUS}
            fill="none"
            stroke="rgb(var(--primary))"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
            className="transition-all duration-700 ease-linear"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-4xl font-extrabold tracking-tight text-ink tabular-nums">
            {formatClock(remaining)}
          </span>
          <span className="mt-1 text-xs font-semibold uppercase tracking-wider text-muted">
            Qolgan vaqt
          </span>
        </div>
      </div>

      {/* Advice items */}
      <div className="mb-8 grid w-full max-w-md grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-xl border border-line bg-card/60 p-3 text-left">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-500">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="text-xs font-medium text-ink">Biroz suv iching</span>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-line bg-card/60 p-3 text-left">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
            <Eye className="h-4 w-4" />
          </span>
          <span className="text-xs font-medium text-ink">Ko&apos;zlarga dam bering</span>
        </div>
      </div>

      {/* Continue button */}
      <button
        type="button"
        onClick={onContinue}
        disabled={starting}
        className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-primary to-sky px-8 py-3.5 text-base font-bold text-on-primary shadow-lg shadow-primary/25 transition-all hover:brightness-110 active:scale-95 disabled:opacity-50"
      >
        {starting ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Yuklanmoqda...</span>
          </>
        ) : over ? (
          <>
            <span>Keyingi qismni boshlash</span>
            <ArrowRight className="h-5 w-5" />
          </>
        ) : (
          <>
            <span>Darhol davom etish</span>
            <ArrowRight className="h-5 w-5" />
          </>
        )}
      </button>

      <p className="mt-4 text-xs text-muted">
        Vaqt tugasa ham test avtomatik boshlanmaydi — tayyor bo&apos;lgach tugmani bosing.
      </p>
    </div>
  );
}
