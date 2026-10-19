"use client";

import { QuestionOut } from "@/lib/studentApi";
import { LocalAnswer } from "@/lib/useExam";

/**
 * Tech spec tool #4: "Modul savollari to'ri: joriy, javob berilmagan,
 * belgilangan holatlar alohida belgilar bilan". Renders as a bottom sheet
 * on phones and a popover-style panel on desktop.
 */
export function QuestionNavigator({
  questions,
  answers,
  currentIndex,
  onJump,
  onClose,
  onReview,
}: {
  questions: QuestionOut[];
  answers: Record<string, LocalAnswer>;
  currentIndex: number;
  onJump: (index: number) => void;
  onClose: () => void;
  onReview?: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center md:items-center">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-lg rounded-t-2xl border border-gray-200 bg-white p-4 shadow-xl md:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-medium">Savollar</h2>
          <button onClick={onClose} className="text-sm text-gray-500">
            Yopish
          </button>
        </div>

        <div className="mb-3 flex flex-wrap gap-3 text-xs text-gray-600">
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded border-2 border-brand" /> joriy
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded border border-dashed border-gray-400" />{" "}
            javob berilmagan
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded bg-gray-900" /> javob berilgan
          </span>
          <span className="flex items-center gap-1">
            <span aria-hidden>🔖</span> belgilangan
          </span>
        </div>

        <div className="grid grid-cols-7 gap-2 sm:grid-cols-9">
          {questions.map((q, i) => {
            const a = answers[q.id];
            const answered = Boolean(a?.value);
            const isCurrent = i === currentIndex;
            return (
              <button
                key={q.id}
                onClick={() => {
                  onJump(i);
                  onClose();
                }}
                className={`relative flex h-10 items-center justify-center rounded text-sm font-medium ${
                  answered
                    ? "bg-gray-900 text-white"
                    : "border border-dashed border-gray-400 text-gray-700"
                } ${isCurrent ? "ring-2 ring-brand ring-offset-1" : ""}`}
              >
                {i + 1}
                {a?.marked && (
                  <span className="absolute -right-1 -top-1 text-[10px]" aria-hidden>
                    🔖
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {onReview && (
          <button
            onClick={() => {
              onClose();
              onReview();
            }}
            className="mt-4 w-full rounded-lg bg-brand px-4 py-2 text-white"
          >
            Check your work
          </button>
        )}
      </div>
    </div>
  );
}
