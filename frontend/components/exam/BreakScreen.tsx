"use client";

import { useEffect, useState } from "react";
import { formatClock } from "@/lib/useServerTimer";

const BREAK_MS = 10 * 60 * 1000;

/**
 * Tech spec: "Tanaffus — 10 daqiqa ortga sanash; 'Darhol davom etish'
 * tugmasi; vaqt tugaganda Math avtomatik boshlanmaydi, talaba tugmani
 * bosadi." The break clock is local on purpose — it isn't scored time, and
 * the next module's server deadline only starts when the student
 * explicitly continues.
 */
export function BreakScreen({
  onContinue,
  starting,
}: {
  onContinue: () => void;
  starting: boolean;
}) {
  const [remaining, setRemaining] = useState(BREAK_MS);

  useEffect(() => {
    const startedAt = Date.now();
    const id = window.setInterval(() => {
      setRemaining(Math.max(0, BREAK_MS - (Date.now() - startedAt)));
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  const over = remaining === 0;

  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 p-6 text-center">
      <div>
        <h1 className="text-2xl font-bold text-ink">Tanaffus</h1>
        <p className="mt-1 text-sm text-muted">
          Bu vaqt test vaqtiga kirmaydi. Dam oling va tayyor bo&apos;lganda davom eting.
        </p>
      </div>

      <div className="font-mono text-6xl font-bold tabular-nums text-ink">
        {formatClock(remaining)}
      </div>

      {over && (
        <p className="text-sm text-muted">
          Tanaffus tugadi — Math bo&apos;limi siz tugmani bosganda boshlanadi.
        </p>
      )}

      <button
        onClick={onContinue}
        disabled={starting}
        className="rounded-xl bg-primary px-6 py-3 font-bold text-on-primary disabled:opacity-50"
      >
        {starting ? "Boshlanmoqda..." : over ? "Math bo'limini boshlash" : "Darhol davom etish"}
      </button>

      <ul className="max-w-sm text-left text-sm text-muted">
        <li>• Math bo&apos;limida kalkulyator butun davomida ruxsat etiladi.</li>
        <li>• Taymer siz boshlagandan keyin ishga tushadi.</li>
      </ul>
    </div>
  );
}
