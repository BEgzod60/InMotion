"use client";

import { useState } from "react";

/** "Begzod Mavlonov" → "BM", "Begzod" → "B", nothing → "U". */
export function initialsOf(name?: string | null): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "U";
  const letters = words.length === 1 ? [words[0]] : [words[0], words[words.length - 1]];
  return letters.map((w) => w.charAt(0).toUpperCase()).join("");
}

/**
 * The user's photo (Google) when there is one, otherwise their initials on a
 * brand gradient. A photo that fails to load also falls back to the initials,
 * never to an empty circle.
 *
 * Sizing and shape come from `className` (e.g. "h-11 w-11 rounded-full").
 */
export function Avatar({
  name,
  src,
  className = "h-10 w-10 rounded-full",
  textClassName = "text-sm",
}: {
  name?: string | null;
  src?: string | null;
  className?: string;
  textClassName?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (src && failedSrc !== src) {
    return (
      // Plain <img>: the photo host is external and already sized by the provider.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        // Google answers 429 (an HTML page the browser blocks) when the request carries a Referer.
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(src)}
        className={`shrink-0 object-cover ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={`flex shrink-0 select-none items-center justify-center bg-gradient-to-br from-[#EC4899] to-[#8B5CF6] font-extrabold tracking-wide text-white ${textClassName} ${className}`}
    >
      {initialsOf(name)}
    </span>
  );
}
