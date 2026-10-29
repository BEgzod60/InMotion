"use client";

import { useEffect, useState } from "react";

/**
 * Cycles through `words`, replacing the visible one every `interval` ms.
 * The `key` on the span remounts it for each word, which replays the
 * `word-in` entrance animation.
 */
export function RotatingWord({
  words,
  interval = 2400,
  className = "",
}: {
  words: string[];
  interval?: number;
  className?: string;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setIndex((i) => (i + 1) % words.length), interval);
    return () => clearInterval(timer);
  }, [words.length, interval]);

  return (
    <>
      {/* Screen readers get the full list once instead of a changing word. */}
      <span className="sr-only">{words.join(", ")}</span>
      <span aria-hidden className={`inline-block ${className}`}>
        <span key={words[index]} className="inline-block animate-word-in">
          {words[index]}
        </span>
      </span>
    </>
  );
}
