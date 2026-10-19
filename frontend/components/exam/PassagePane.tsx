"use client";

import { useCallback, useRef, useState } from "react";
import { Highlight } from "@/lib/studentApi";

const COLORS = [
  { key: "yellow", className: "bg-yellow-200", label: "Sariq" },
  { key: "green", className: "bg-green-200", label: "Yashil" },
  { key: "blue", className: "bg-sky-200", label: "Ko'k" },
];

function colorClass(color: string): string {
  return COLORS.find((c) => c.key === color)?.className ?? "bg-yellow-200";
}

interface Segment {
  text: string;
  start: number;
  highlight?: Highlight;
}

function buildSegments(text: string, highlights: Highlight[]): Segment[] {
  const sorted = [...highlights]
    .filter((h) => h.start < h.end && h.start >= 0 && h.end <= text.length)
    .sort((a, b) => a.start - b.start);

  const segments: Segment[] = [];
  let cursor = 0;
  for (const h of sorted) {
    if (h.start < cursor) continue; // skip overlaps — first one wins
    if (h.start > cursor) {
      segments.push({ text: text.slice(cursor, h.start), start: cursor });
    }
    segments.push({ text: text.slice(h.start, h.end), start: h.start, highlight: h });
    cursor = h.end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), start: cursor });
  }
  return segments;
}

function offsetOf(container: HTMLElement, node: Node, nodeOffset: number): number {
  let el: Node | null = node;
  while (el && el !== container) {
    if (el instanceof HTMLElement && el.dataset.start !== undefined) {
      return Number(el.dataset.start) + nodeOffset;
    }
    el = el.parentNode;
  }
  return -1;
}

export function PassagePane({
  passage,
  highlights,
  highlightingEnabled,
  images,
  onChange,
}: {
  passage: string;
  highlights: Highlight[];
  highlightingEnabled: boolean;
  /** Figures shown under the text — kept out of the flow so highlight
   * character offsets stay aligned with the raw passage string. */
  images?: string[];
  onChange: (highlights: Highlight[]) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pendingRange, setPendingRange] = useState<{ start: number; end: number } | null>(null);
  const [openNote, setOpenNote] = useState<Highlight | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  const handleMouseUp = useCallback(() => {
    if (!highlightingEnabled) return;
    const selection = window.getSelection();
    const container = containerRef.current;
    if (!selection || selection.isCollapsed || !container) return;

    const range = selection.getRangeAt(0);
    const start = offsetOf(container, range.startContainer, range.startOffset);
    const end = offsetOf(container, range.endContainer, range.endOffset);
    if (start < 0 || end < 0 || start === end) return;

    setPendingRange({ start: Math.min(start, end), end: Math.max(start, end) });
  }, [highlightingEnabled]);

  function addHighlight(color: string) {
    if (!pendingRange) return;
    onChange([...highlights, { ...pendingRange, color }]);
    setPendingRange(null);
    window.getSelection()?.removeAllRanges();
  }

  function removeHighlight(target: Highlight) {
    onChange(highlights.filter((h) => !(h.start === target.start && h.end === target.end)));
    setOpenNote(null);
  }

  function saveNote() {
    if (!openNote) return;
    onChange(
      highlights.map((h) =>
        h.start === openNote.start && h.end === openNote.end ? { ...h, note: noteDraft } : h
      )
    );
    setOpenNote(null);
  }

  const segments = buildSegments(passage, highlights);

  return (
    <div className="relative h-full overflow-y-auto p-4 md:p-6">
      <div
        ref={containerRef}
        onMouseUp={handleMouseUp}
        onTouchEnd={handleMouseUp}
        className="whitespace-pre-wrap leading-relaxed text-gray-900 selection:bg-brand/20"
      >
        {segments.map((seg, i) =>
          seg.highlight ? (
            <mark
              key={`${seg.start}-${i}`}
              data-start={seg.start}
              onClick={() => {
                setOpenNote(seg.highlight!);
                setNoteDraft(seg.highlight!.note ?? "");
              }}
              className={`${colorClass(seg.highlight.color)} cursor-pointer rounded-sm ${
                seg.highlight.note ? "underline decoration-dotted underline-offset-4" : ""
              }`}
              title={seg.highlight.note || "Izoh qo'shish"}
            >
              {seg.text}
            </mark>
          ) : (
            <span key={`${seg.start}-${i}`} data-start={seg.start}>
              {seg.text}
            </span>
          )
        )}
      </div>

      {images && images.length > 0 && (
        <div className="mt-4 flex flex-col gap-3">
          {images.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src}
              src={src}
              alt={`Matn rasmi ${i + 1}`}
              className="max-h-96 max-w-full rounded border border-gray-200"
            />
          ))}
        </div>
      )}

      {highlights.some((h) => h.note) && (
        <div className="mt-6 border-t border-gray-200 pt-3">
          <div className="mb-2 text-xs font-medium text-gray-500">Izohlar</div>
          <ul className="flex flex-col gap-2">
            {highlights
              .filter((h) => h.note)
              .map((h, i) => (
                <li key={i} className="text-sm">
                  <span className={`${colorClass(h.color)} rounded-sm px-1`}>
                    {passage.slice(h.start, h.end).slice(0, 40)}
                  </span>
                  <span className="text-gray-600"> — {h.note}</span>
                </li>
              ))}
          </ul>
        </div>
      )}

      {pendingRange && (
        <div className="sticky bottom-2 z-10 mt-4 flex items-center gap-2 rounded-lg border border-gray-200 bg-white p-2 shadow-lg">
          <span className="text-sm text-gray-500">Rang:</span>
          {COLORS.map((c) => (
            <button
              key={c.key}
              onClick={() => addHighlight(c.key)}
              className={`h-7 w-7 rounded ${c.className} border border-gray-300`}
              aria-label={c.label}
            />
          ))}
          <button
            onClick={() => setPendingRange(null)}
            className="ml-auto text-sm text-gray-500 underline"
          >
            Bekor
          </button>
        </div>
      )}

      {openNote && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl">
            <div className="mb-2 text-sm font-medium">Izoh</div>
            <div className={`mb-3 rounded px-2 py-1 text-sm ${colorClass(openNote.color)}`}>
              {passage.slice(openNote.start, openNote.end)}
            </div>
            <textarea
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              rows={3}
              className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
              placeholder="Eslatma yozing..."
            />
            <div className="mt-3 flex gap-2">
              <button
                onClick={saveNote}
                className="rounded bg-brand px-3 py-1.5 text-sm text-white"
              >
                Saqlash
              </button>
              <button
                onClick={() => removeHighlight(openNote)}
                className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-600"
              >
                Belgini o&apos;chirish
              </button>
              <button
                onClick={() => setOpenNote(null)}
                className="ml-auto px-3 py-1.5 text-sm text-gray-500"
              >
                Yopish
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
