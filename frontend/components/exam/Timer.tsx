"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useEffect, useState } from "react";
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

/** Sidebar card: label, big clock, hide link and a ring of time left. */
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
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const fraction = remainingMs !== null && totalMs > 0 ? Math.min(1, remainingMs / totalMs) : 1;

  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-base font-medium text-primary">{t("ex.timeLeft")}</p>
          <div className="mt-2 flex items-center gap-3">
            <Clock className={`h-7 w-7 ${vis.isWarning ? "text-red-400" : "text-primary"}`} aria-hidden />
            <span
              className={`font-mono text-3xl font-bold tabular-nums ${
                vis.isWarning ? "text-red-400" : "text-ink"
              } ${vis.hidden ? "invisible" : ""}`}
              aria-live={vis.isWarning ? "assertive" : "off"}
            >
              {remainingMs === null ? "--:--" : formatClock(remainingMs)}
            </span>
          </div>
          <button
            type="button"
            onClick={vis.toggle}
            disabled={vis.isWarning}
            className="focusable mt-2 flex items-center gap-1 text-sm font-medium text-primary underline disabled:no-underline disabled:opacity-40"
          >
            {vis.hidden ? "Ko'rsatish" : "Yashirish"}
            {vis.hidden ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>

        <svg viewBox="0 0 76 76" className="h-[76px] w-[76px] shrink-0 -rotate-90" aria-hidden>
          <circle cx="38" cy="38" r={radius} fill="none" stroke="rgb(var(--line))" strokeWidth="7" />
          <circle
            cx="38"
            cy="38"
            r={radius}
            fill="none"
            stroke={vis.isWarning ? "#f87171" : "#FACC5C"}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - fraction)}
            className="transition-[stroke-dashoffset] duration-1000 ease-linear"
          />
        </svg>
      </div>
      {vis.isWarning && (
        <p className="mt-3 rounded-lg bg-red-500/15 px-3 py-1.5 text-sm font-medium text-red-400">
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
