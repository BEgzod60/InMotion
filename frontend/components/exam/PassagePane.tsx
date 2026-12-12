"use client";

import { useCallback, useRef, useState } from "react";
import { Highlight } from "@/lib/studentApi";
import { FileText, Highlighter, PenLine, Trash2, X } from "lucide-react";

const COLORS = [
  { key: "yellow", className: "bg-amber-200 text-amber-950 dark:bg-amber-400 dark:text-amber-950", dot: "bg-amber-300", label: "Sariq" },
  { key: "green", className: "bg-emerald-200 text-emerald-950 dark:bg-emerald-400 dark:text-emerald-950", dot: "bg-emerald-400", label: "Yashil" },
  { key: "blue", className: "bg-sky-200 text-sky-950 dark:bg-sky-400 dark:text-sky-950", dot: "bg-sky-400", label: "Ko'k" },
];

function colorClass(color: string): string {
  return COLORS.find((c) => c.key === color)?.className ?? "bg-amber-200 text-amber-950";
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
    if (h.start < cursor) continue; // skip overlaps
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
    <div className="relative flex h-full flex-col overflow-y-auto p-4 md:p-6">
      {/* Passage Header */}
      <div className="mb-3 flex items-center justify-between border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold tracking-tight text-ink uppercase">Matn</h3>
        </div>
        {highlightingEnabled && (
          <span className="flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
            <Highlighter className="h-3 w-3" />
            <span>Belgilash faol</span>
          </span>
        )}
      </div>

      <div
        ref={containerRef}
        onMouseUp={handleMouseUp}
        onTouchEnd={handleMouseUp}
        className="flex-1 whitespace-pre-wrap text-base font-normal leading-relaxed text-ink selection:bg-primary/20 sm:text-lg"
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
              className={`${colorClass(seg.highlight.color)} cursor-pointer rounded px-0.5 transition-opacity hover:opacity-85 ${
                seg.highlight.note ? "underline decoration-dotted underline-offset-4" : ""
              }`}
              title={seg.highlight.note || "Izoh qo'shish yoki o'chirish uchun bosing"}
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
        <div className="mt-5 flex flex-col gap-4">
          {images.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src}
              src={src}
              alt={`Matn rasmi ${i + 1}`}
              className="max-h-96 max-w-full rounded-xl border border-line object-contain shadow-sm"
            />
          ))}
        </div>
      )}

      {highlights.some((h) => h.note) && (
        <div className="mt-6 rounded-xl border border-line bg-card/60 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-muted uppercase">
            <PenLine className="h-3.5 w-3.5 text-primary" />
            <span>Kiritilgan izohlar</span>
          </div>
          <ul className="flex flex-col gap-1.5">
            {highlights
              .filter((h) => h.note)
              .map((h, i) => (
                <li key={i} className="flex items-start gap-2 text-xs sm:text-sm">
                  <span className={`${colorClass(h.color)} shrink-0 rounded px-1 font-medium`}>
                    {passage.slice(h.start, h.end).slice(0, 30)}...
                  </span>
                  <span className="font-medium text-ink">— {h.note}</span>
                </li>
              ))}
          </ul>
        </div>
      )}

      {/* Floating Highlight Toolbar */}
      {pendingRange && (
        <div className="edu-pop sticky bottom-3 z-30 mt-4 flex items-center gap-2.5 rounded-2xl border border-line bg-card p-2.5 shadow-lift">
          <span className="text-xs font-bold text-muted">Rang tanlang:</span>
          <div className="flex items-center gap-1.5">
            {COLORS.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => addHighlight(c.key)}
                className={`flex h-8 w-8 items-center justify-center rounded-xl ${c.dot} shadow-sm transition-transform hover:scale-110 active:scale-95`}
                aria-label={c.label}
                title={c.label}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPendingRange(null)}
            className="focusable ml-auto flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-card-hover hover:text-ink"
            aria-label="Bekor qilish"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Note modal */}
      {openNote && (
        <div className="edu-fade fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="edu-pop w-full max-w-sm rounded-2xl border border-line bg-card p-5 shadow-lift">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="font-bold text-ink">Belgilangan matn va izoh</h4>
              <button
                type="button"
                onClick={() => setOpenNote(null)}
                className="rounded-lg p-1 text-muted hover:bg-card-hover"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className={`mb-3 line-clamp-3 rounded-xl p-2.5 text-xs font-medium ${colorClass(openNote.color)}`}>
              &quot;{passage.slice(openNote.start, openNote.end)}&quot;
            </div>
            <textarea
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              rows={3}
              className="w-full rounded-xl border border-line bg-bg p-3 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none"
              placeholder="O'zingiz uchun qisqa eslatma yozing..."
            />
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={saveNote}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-on-primary hover:bg-primary-soft"
              >
                Saqlash
              </button>
              <button
                type="button"
                onClick={() => removeHighlight(openNote)}
                className="flex items-center gap-1 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>O&apos;chirish</span>
              </button>
              <button
                type="button"
                onClick={() => setOpenNote(null)}
                className="ml-auto text-xs font-medium text-muted hover:text-ink"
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
