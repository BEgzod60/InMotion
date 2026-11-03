"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useEffect, useId, useState } from "react";
import { ChevronDown, ChevronUp, Clock } from "lucide-react";
import { formatClock } from "@/lib/useServerTimer";

const WARNING_MS = 5 * 60 * 1000;

/**
 * Show/hide state shared by every place the clock is drawn (sidebar card and
 * the compact chip in the header), so hiding it in one hides it in both.
 *
 * Tech spec: at 5 minutes the timer is force-shown with a warning,
 * regardless of whether the student hid it.
 */
export function useTimerVisibility(remainingMs: number | null) {
  const [hidden, setHidden] = useState(false);
  const [warned, setWarned] = useState(false);
  const isWarning = remainingMs !== null && remainingMs <= WARNING_MS;

  useEffect(() => {
    if (isWarning && !warned) {
      setHidden(false);
      setWarned(true);
    }
  }, [isWarning, warned]);

  return { hidden: hidden && !isWarning, isWarning, toggle: () => setHidden((h) => !h) };
}

export type TimerVisibility = ReturnType<typeof useTimerVisibility>;

/** Sidebar card: label, big clock, hide link and a ring of time left. The ring
    drains as time passes (blue while calm, red in the last five minutes) and
    carries minute ticks, so it reads like a clock face rather than a spinner. */
export function TimerCard({
  remainingMs,
  totalMs,
  vis,
}: {
  remainingMs: number | null;
  totalMs: number;
  vis: TimerVisibility;
}) {
  const { t } = useLanguage();
  const gradientId = `timer-ring-${useId().replace(/:/g, "")}`; // unique per card, or the first gradient wins
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const fraction = remainingMs !== null && totalMs > 0 ? Math.max(0, Math.min(1, remainingMs / totalMs)) : 1;
  const warn = vis.isWarning;
  const minutesLeft = remainingMs === null ? null : Math.ceil(remainingMs / 60_000);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border p-5 transition-colors duration-500 ${
        warn ? "border-red-400/50 bg-red-500/[0.07]" : "border-line bg-surface"
      }`}
    >
      {/* soft colour wash in the corner behind the ring */}
      <div
        aria-hidden
        className={`pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full blur-2xl transition-colors duration-500 ${
          warn ? "bg-red-500/25" : "bg-primary/15"
        }`}
      />

      <div className="relative flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] ${warn ? "text-red-400" : "text-muted"}`}>
            <Clock className="h-3.5 w-3.5" aria-hidden />
            {t("ex.timeLeft")}
          </p>
          <p
            className={`mt-2 text-[34px] font-extrabold leading-none tabular-nums tracking-tight ${
              warn ? "text-red-400" : "text-ink"
            } ${vis.hidden ? "invisible" : ""} ${warn ? "edu-tick" : ""}`}
            aria-live={warn ? "assertive" : "off"}
            role="timer"
          >
            {remainingMs === null ? "--:--" : formatClock(remainingMs)}
          </p>
          <button
            type="button"
            onClick={vis.toggle}
            disabled={vis.isWarning}
            className="focusable mt-3 inline-flex items-center gap-1 rounded-md text-sm font-medium text-primary transition-colors hover:text-primary-soft disabled:opacity-40"
          >
            {vis.hidden ? "Ko'rsatish" : "Yashirish"}
            {vis.hidden ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div className="relative h-[88px] w-[88px] shrink-0" aria-hidden>
          <svg viewBox="0 0 88 88" className="h-full w-full -rotate-90">
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={warn ? "#fb7185" : "#8DCFF8"} />
                <stop offset="100%" stopColor={warn ? "#ef4444" : "#0165FE"} />
              </linearGradient>
            </defs>
            {/* 60 minute ticks */}
            <circle cx="44" cy="44" r="42" fill="none" stroke="rgb(var(--line))" strokeWidth="3" strokeDasharray="1.2 3.46" />
            <circle cx="44" cy="44" r={radius} fill="none" stroke="rgb(var(--line))" strokeWidth="7" />
            <circle
              cx="44"
              cy="44"
              r={radius}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - fraction)}
              className="transition-[stroke-dashoffset] duration-1000 ease-linear"
            />
          </svg>
          {/* minutes left in the middle of the ring */}
          <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
            <span className={`text-xl font-extrabold tabular-nums ${warn ? "text-red-400" : "text-ink"} ${vis.hidden ? "invisible" : ""}`}>
              {minutesLeft ?? "–"}
            </span>
            <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">daq</span>
          </div>
        </div>
      </div>

      {warn && (
        <p className="relative mt-4 rounded-lg bg-red-500/15 px-3 py-1.5 text-sm font-medium text-red-400">
          5 daqiqadan kam qoldi
        </p>
      )}
    </div>
  );
}

/** Header chip for screens without the sidebar. */
export function TimerChip({ remainingMs, vis }: { remainingMs: number | null; vis: TimerVisibility }) {
  return (
    <button
      type="button"
      onClick={vis.toggle}
      disabled={vis.isWarning}
      aria-label={vis.hidden ? "Taymerni ko'rsatish" : "Taymerni yashirish"}
      className={`focusable flex h-10 items-center gap-2 rounded-xl border px-3 font-mono text-base font-bold tabular-nums ${
        vis.isWarning ? "border-red-400/60 bg-red-500/15 text-red-400" : "border-line bg-card text-ink"
      }`}
    >
      <Clock className="h-4 w-4 text-primary" aria-hidden />
      <span className={vis.hidden ? "invisible" : ""}>
        {remainingMs === null ? "--:--" : formatClock(remainingMs)}
      </span>
    </button>
  );
}
