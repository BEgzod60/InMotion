"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/studentApi";

/**
 * Countdown driven by the server's clock, not the device's.
 *
 * Tech spec: "klient qolgan vaqtni deadline − server_now dan hisoblaydi va
 * har 30 soniyada sinxronlaydi" — we keep an offset between the device
 * clock and the server clock, re-fetch it every 30s, and derive the
 * remaining time from that. Changing the phone's clock does nothing.
 */
export function useServerTimer(deadlineIso: string | undefined, serverNowIso: string | undefined) {
  const offsetMs = useRef(0);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);

  const computeOffset = useCallback((serverNow: string) => {
    offsetMs.current = new Date(serverNow).getTime() - Date.now();
  }, []);

  useEffect(() => {
    if (serverNowIso) computeOffset(serverNowIso);
  }, [computeOffset, serverNowIso]);

  const tick = useCallback(() => {
    if (!deadlineIso) return;
    const serverNow = Date.now() + offsetMs.current;
    setRemainingMs(Math.max(0, new Date(deadlineIso).getTime() - serverNow));
  }, [deadlineIso]);

  useEffect(() => {
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [tick]);

  // Re-sync with the server every 30 seconds.
  useEffect(() => {
    const id = window.setInterval(async () => {
      try {
        const { server_now } = await api<{ server_now: string }>("/time");
        computeOffset(server_now);
      } catch {
        // keep using the last known offset while offline
      }
    }, 30_000);
    return () => window.clearInterval(id);
  }, [computeOffset]);

  return remainingMs;
}

export function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
