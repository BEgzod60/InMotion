"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Counts from 0 up to `value` the first time it scrolls into view, easing
 * out so it races through the early numbers and settles on the last few.
 *
 * Nothing runs until `ready` is true, so a number that is still loading is
 * shown as 0 rather than counting up to a figure that is about to change.
 * With reduced motion (or no IntersectionObserver) the final value is shown
 * immediately.
 */
export function CountUp({
  value,
  ready = true,
  suffix = "",
  duration = 1800,
  className = "",
}: {
  value: number;
  ready?: boolean;
  suffix?: string;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!ready || !visible) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || value === 0) {
      setDisplay(value);
      return;
    }

    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      // easeOutExpo
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      setDisplay(Math.round(value * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ready, visible, value, duration]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {display.toLocaleString("en-US")}
      {suffix}
    </span>
  );
}
