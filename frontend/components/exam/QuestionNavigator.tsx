"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { Bookmark, CheckCircle2, ChevronRight, LayoutGrid, X } from "lucide-react";
import { useState } from "react";
import { QuestionOut } from "@/lib/studentApi";
import { LocalAnswer } from "@/lib/useExam";

type FilterMode = "all" | "unanswered" | "marked";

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
  const [filter, setFilter] = useState<FilterMode>("all");

  const answeredCount = questions.filter((q) => Boolean(answers[q.id]?.value)).length;
  const markedCount = questions.filter((q) => Boolean(answers[q.id]?.marked)).length;
  const unansweredCount = questions.length - answeredCount;

  return (
    <div className="edu-fade fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="edu-pop relative max-h-[85vh] w-full max-w-xl overflow-hidden rounded-t-3xl border border-line bg-surface p-5 text-ink shadow-2xl sm:rounded-2xl sm:p-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <LayoutGrid className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink sm:text-lg">{t("ex.questions")}</h2>
              <p className="text-xs text-muted">
                {answeredCount} ta javob berilgan · {unansweredCount} ta qoldi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="focusable flex h-8 w-8 items-center justify-center rounded-xl text-muted transition hover:bg-card-hover hover:text-ink"
            aria-label={t("ex.close")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Filters */}
        <div className="mt-3 flex gap-1.5 rounded-xl bg-card p-1 text-xs">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`flex-1 rounded-lg py-1.5 font-bold transition-all ${
              filter === "all" ? "bg-primary text-on-primary shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            Hammasi ({questions.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("unanswered")}
            className={`flex-1 rounded-lg py-1.5 font-bold transition-all ${
              filter === "unanswered" ? "bg-primary text-on-primary shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            Javobsiz ({unansweredCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter("marked")}
            className={`flex-1 rounded-lg py-1.5 font-bold transition-all ${
              filter === "marked" ? "bg-primary text-on-primary shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            Belgilangan ({markedCount})
          </button>
        </div>

        {/* Question Grid */}
        <div className="mt-4 grid max-h-[46vh] grid-cols-6 gap-2 overflow-y-auto p-1 sm:grid-cols-8">
          {questions.map((q, i) => {
            const a = answers[q.id];
            const answered = Boolean(a?.value);
            const isCurrent = i === currentIndex;
            const isMarked = Boolean(a?.marked);

            const isDimmed =
              (filter === "unanswered" && answered) ||
              (filter === "marked" && !isMarked);

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  onJump(i);
                  onClose();
                }}
                className={`focusable relative flex h-11 items-center justify-center rounded-xl text-sm font-bold transition-all duration-150 active:scale-95 ${
                  isCurrent
                    ? "border-2 border-primary bg-primary text-on-primary shadow-md scale-105 z-10"
                    : answered
                      ? "border border-emerald-500/60 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "border border-line/70 bg-card text-ink hover:border-primary/50 hover:bg-card-hover"
                } ${isDimmed ? "opacity-25" : "opacity-100"}`}
              >
                <span>{i + 1}</span>
                {isMarked && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-amber-950 shadow-sm">
                    <Bookmark className="h-2.5 w-2.5 fill-current" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Footer actions */}
        <div className="mt-4 flex items-center gap-3 border-t border-line pt-4">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-line bg-card py-2.5 text-xs font-bold text-ink transition hover:bg-card-hover sm:text-sm"
          >
            Davom etish
          </button>
          {onReview && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onReview();
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary py-2.5 text-xs font-bold text-on-primary shadow-md transition hover:bg-primary-soft sm:text-sm"
            >
              <span>Tekshirish sahifasi</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
