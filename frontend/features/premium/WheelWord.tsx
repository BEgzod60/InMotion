"use client";

import { useEffect, useState } from "react";

/**
 * A word on a vertical drum, like the iPhone date picker. The words sit on the
 * faces of a cylinder that keeps turning downward: the next word arrives from
 * above, the current one settles in the middle, and the one that has just left
 * stays visible, faded, below. Because it is a real cylinder (CSS 3D), the
 * words curve away at the edges instead of sliding in a flat line.
 *
 * Geometry: with `faces` faces the angle between two neighbours is 360/faces,
 * and the drum radius that makes their edges touch is
 * (lineHeight / 2) / tan(180 / faces), here written in `em`.
 */
export function WheelWord({
  words,
  interval = 2200,
  className = "",
  activeColor = "#EC4899",
  idleColor = "#3B0764",
  bandClassName = "border-white/60 bg-white/40",
}: {
  words: string[];
  interval?: number;
  className?: string;
  /** Colour of the word in the middle / of the faded neighbours (any CSS colour). */
  activeColor?: string;
  idleColor?: string;
  /** Tailwind classes for the selection band (it sits on a photo in the banner, on a card elsewhere). */
  bandClassName?: string;
}) {
  const faces = words.length * 2; // two laps of the word list so a 360° turn shows each word twice
  const step = 360 / faces;
  const LINE = 1.2; // em
  const radius = LINE / 2 / Math.tan(Math.PI / faces);
  const [tick, setTick] = useState(0); // only ever increases, so the drum always turns the same way

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setTick((t) => t + 1), interval);
    return () => window.clearInterval(id);
  }, [interval]);

  // The widest word fixes the width, so the sentence around it never jiggles.
  const widest = words.reduce((a, b) => (b.length > a.length ? b : a), "");

  return (
    <>
      <span className="sr-only">{words.join(", ")}</span>
      <span
        aria-hidden
        className={`relative mx-[0.28em] inline-block align-middle ${className}`}
        style={{ height: `${LINE}em`, perspective: "26em" }}
      >
        {/* selection band, as on the iOS picker */}
        <span className={`absolute -inset-x-[0.3em] inset-y-[0.04em] rounded-[0.4em] border ${bandClassName} shadow-[0_2px_10px_-4px_rgb(236_72_153/0.5)] backdrop-blur-[1px]`} />

        <span className="invisible block px-[0.1em] text-center leading-[1.2]" style={{ height: `${LINE}em` }}>
          {widest}
        </span>

        <span
          className="absolute inset-0 block"
          style={{
            transformStyle: "preserve-3d",
            transform: `translateZ(-${radius}em) rotateX(${-tick * step}deg)`,
            transition: "transform 900ms cubic-bezier(0.25, 0.9, 0.25, 1)",
          }}
        >
          {Array.from({ length: faces }, (_, k) => {
            // signed distance (in faces) from the front of the drum
            const d = ((((k - tick) % faces) + faces + faces / 2) % faces) - faces / 2;
            const front = d === 0;
            return (
              <span
                key={k}
                className="absolute inset-0 flex items-center justify-center font-extrabold leading-none"
                style={{
                  transform: `rotateX(${k * step}deg) translateZ(${radius}em)`,
                  backfaceVisibility: "hidden",
                  opacity: front ? 1 : Math.abs(d) === 1 ? 0.38 : 0,
                  color: front ? activeColor : idleColor,
                  transition: "opacity 900ms ease, color 900ms ease",
                }}
              >
                {words[k % words.length]}
              </span>
            );
          })}
        </span>
      </span>
    </>
  );
}
