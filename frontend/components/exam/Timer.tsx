"use client";

import { useEffect, useState } from "react";
import { formatClock } from "@/lib/useServerTimer";

const WARNING_MS = 5 * 60 * 1000;

export function Timer({ remainingMs }: { remainingMs: number | null }) {
  const [hidden, setHidden] = useState(false);
  const [warned, setWarned] = useState(false);

  const isWarning = remainingMs !== null && remainingMs <= WARNING_MS;

  // Tech spec: at 5 minutes the timer is force-shown with a warning,
  // regardless of whether the student hid it.
  useEffect(() => {
    if (isWarning && !warned) {
      setHidden(false);
      setWarned(true);
    }
  }, [isWarning, warned]);

  if (remainingMs === null) {
    return <div className="font-mono text-lg text-gray-400">--:--</div>;
  }

  return (
    <div className="flex flex-col items-center">
      <div
        className={`font-mono text-2xl font-semibold tabular-nums ${
          isWarning ? "text-red-600" : "text-gray-900"
        } ${hidden ? "invisible" : ""}`}
        aria-live={isWarning ? "assertive" : "off"}
      >
        {formatClock(remainingMs)}
      </div>
      <button
        onClick={() => setHidden((h) => !h)}
        disabled={isWarning}
        className="text-xs text-gray-500 underline disabled:no-underline disabled:opacity-40"
      >
        {hidden ? "Ko'rsatish" : "Yashirish"}
      </button>
      {isWarning && (
        <span className="absolute top-full mt-1 whitespace-nowrap rounded bg-red-600 px-2 py-0.5 text-xs text-white">
          5 daqiqadan kam qoldi
        </span>
      )}
    </div>
  );
}
