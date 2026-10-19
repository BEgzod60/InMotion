"use client";

import { Fragment, useMemo } from "react";
import katex from "katex";

/**
 * Renders question text that mixes prose with LaTeX, which is how imported
 * content arrives (tech spec: "Word formulalari avtomatik LaTeX'ga aylanadi
 * (KaTeX'da ko'rsatiladi)").
 *
 *   "If $3x + 5 = 20$, what is $x$?"       → inline math
 *   "$$\\frac{a}{b} = \\sqrt{c}$$"          → display math on its own line
 *   "[IMG_2]"                               → an attached figure
 *
 * Unparseable LaTeX falls back to the raw source rather than throwing, so a
 * bad import never blanks out a question mid-exam.
 */

type Segment =
  | { type: "text"; value: string }
  | { type: "math"; value: string; display: boolean }
  | { type: "image"; index: number };

const TOKEN = /(\$\$[^$]+\$\$|\$[^$\n]+\$|\[IMG_(\d+)\])/g;

function tokenize(input: string): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;

  for (const match of input.matchAll(TOKEN)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      segments.push({ type: "text", value: input.slice(cursor, start) });
    }

    const token = match[1];
    if (token.startsWith("[IMG_")) {
      segments.push({ type: "image", index: Number(match[2]) });
    } else if (token.startsWith("$$")) {
      segments.push({ type: "math", value: token.slice(2, -2).trim(), display: true });
    } else {
      segments.push({ type: "math", value: token.slice(1, -1).trim(), display: false });
    }
    cursor = start + token.length;
  }

  if (cursor < input.length) {
    segments.push({ type: "text", value: input.slice(cursor) });
  }
  return segments;
}

function renderMath(latex: string, display: boolean): string | null {
  try {
    return katex.renderToString(latex, {
      displayMode: display,
      throwOnError: true,
      strict: false,
    });
  } catch {
    return null;
  }
}

export function MathText({
  children,
  images,
  className,
}: {
  children: string;
  /** `[IMG_n]` placeholders resolve against this list, in order. */
  images?: string[];
  className?: string;
}) {
  const segments = useMemo(() => tokenize(children ?? ""), [children]);

  return (
    <span className={className}>
      {segments.map((segment, i) => {
        if (segment.type === "text") {
          return <Fragment key={i}>{segment.value}</Fragment>;
        }

        if (segment.type === "image") {
          const src = images?.[segment.index - 1];
          if (!src) {
            return (
              <span key={i} className="text-xs text-gray-400">
                [rasm {segment.index} topilmadi]
              </span>
            );
          }
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={i}
              src={src}
              alt={`Savol rasmi ${segment.index}`}
              className="my-2 block max-h-80 max-w-full rounded border border-gray-200"
            />
          );
        }

        const html = renderMath(segment.value, segment.display);
        if (html === null) {
          // Keep the raw LaTeX visible so the editor can spot and fix it.
          return (
            <code key={i} className="rounded bg-red-50 px-1 text-red-700" title="LaTeX xatosi">
              {segment.value}
            </code>
          );
        }
        return (
          <span
            key={i}
            className={segment.display ? "my-2 block overflow-x-auto" : ""}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
}
