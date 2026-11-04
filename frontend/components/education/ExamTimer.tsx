"use client";

import { Hourglass } from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import type { MessageKey } from "@/lib/i18n/messages";

/** "1:05:09" for an hour or more, otherwise "05:09". */
function clock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

type Tone = { ring: string; glow: string; text: string; label: MessageKey; bg: string };

// Calm blue while there is plenty of time, amber from 10 minutes, red in the last minute.
function toneFor(ms: number): Tone {
  if (ms < 60_000) return { ring: "#ef4444", glow: "rgb(239 68 68 / 0.35)", text: "text-red-600 dark:text-red-400", label: "edu.timer.urgent", bg: "bg-red-500/10 border-red-500/40" };
  if (ms < 10 * 60_000) return { ring: "#f59e0b", glow: "rgb(245 158 11 / 0.3)", text: "text-amber-600 dark:text-amber-400", label: "edu.timer.low", bg: "bg-amber-500/10 border-amber-500/40" };
  return { ring: "rgb(var(--primary))", glow: "rgb(var(--primary) / 0.25)", text: "text-ink", label: "edu.timer.label", bg: "bg-card border-line" };
}

/** Countdown card: a ring that drains with the remaining share of the exam,
    big tabular digits and a label whose colour escalates as time runs out. */
export function ExamTimer({ remainingMs, totalMs }: { remainingMs: number | null; totalMs: number }) {
  const { t } = useLanguage();
  const R = 24;
  const C = 2 * Math.PI * R;
  const ready = remainingMs !== null && totalMs > 0;
  const share = ready ? Math.max(0, Math.min(1, remainingMs / totalMs)) : 1;
  const tone = toneFor(remainingMs ?? Infinity);
  const urgent = remainingMs !== null && remainingMs < 60_000;

  return (
    <div
      role="timer"
      aria-label={ready ? `${t("edu.timer.label")}: ${clock(remainingMs)}` : t("edu.timer.label")}
      className={`flex items-center gap-3 rounded-2xl border py-2 pl-2.5 pr-4 shadow-sm transition-colors duration-500 ${tone.bg} ${urgent ? "edu-tick" : ""}`}
      style={{ boxShadow: `0 6px 22px -10px ${tone.glow}` }}
    >
      <span className="relative flex h-[56px] w-[56px] shrink-0 items-center justify-center">
        <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90" aria-hidden>
          <circle cx="28" cy="28" r={R} fill="none" stroke="rgb(var(--line))" strokeWidth="5" />
          <circle
            cx="28" cy="28" r={R} fill="none" stroke={tone.ring} strokeWidth="5" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - share)}
            style={{ transition: "stroke-dashoffset 1s linear, stroke 0.5s" }}
          />
        </svg>
        <Hourglass className={`absolute h-[18px] w-[18px] ${tone.text}`} aria-hidden />
      </span>
      <span className="leading-tight">
        <span className={`block text-[11px] font-semibold uppercase tracking-wider ${urgent || (remainingMs ?? Infinity) < 10 * 60_000 ? tone.text : "text-muted"}`}>{t(tone.label)}</span>
        <span className={`block text-[28px] font-extrabold tabular-nums tracking-tight ${tone.text}`}>{ready ? clock(remainingMs) : "--:--"}</span>
      </span>
    </div>
  );
}
