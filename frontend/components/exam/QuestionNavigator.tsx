"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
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
  const { t } = useLanguage();
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center md:items-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-lg rounded-t-2xl border border-line bg-surface p-4 text-ink shadow-xl md:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-medium">{t("ex.questions")}</h2>
          <button onClick={onClose} className="focusable rounded-lg px-2 py-1 text-sm text-muted hover:bg-card-hover">
            {t("ex.close")}
          </button>
        </div>

        <div className="mb-3 flex flex-wrap gap-3 text-xs text-muted">
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded bg-primary" /> joriy
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded bg-muted/60" />{" "}
            javob berilmagan
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded bg-emerald-500" /> javob berilgan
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
                className={`relative flex h-10 items-center justify-center rounded-lg text-sm font-semibold ${
                  answered
                    ? "border border-emerald-500/60 bg-emerald-500/15 text-emerald-400"
                    : "bg-card-hover text-ink"
                } ${isCurrent ? "ring-2 ring-primary" : ""}`}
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
            className="mt-4 w-full rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary"
          >
            Check your work
          </button>
        )}
      </div>
    </div>
  );
}
