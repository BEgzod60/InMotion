"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { Bookmark, CheckCircle2, ChevronDown, ChevronUp, HelpCircle, LayoutGrid, Settings, Type } from "lucide-react";
import { useState } from "react";
import { QuestionOut } from "@/lib/studentApi";
import { LocalAnswer } from "@/lib/useExam";

type FilterMode = "all" | "unanswered" | "marked";

export function QuestionSidebar({
  questions,
  answers,
  currentIndex,
  currentMarked,
  onJump,
  onToggleMark,
  fontStep,
  onFontStep,
  lineReaderOn,
  onToggleLineReader,
}: {
  questions: QuestionOut[];
  answers: Record<string, LocalAnswer>;
  currentIndex: number;
  currentMarked: boolean;
  onJump: (index: number) => void;
  onToggleMark: () => void;
  fontStep: number;
  onFontStep: (step: number) => void;
  lineReaderOn: boolean;
  onToggleLineReader: () => void;
}) {
  const { t } = useLanguage();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [filter, setFilter] = useState<FilterMode>("all");

  const answeredCount = questions.filter((q) => Boolean(answers[q.id]?.value)).length;
  const markedCount = questions.filter((q) => Boolean(answers[q.id]?.marked)).length;
  const unansweredCount = questions.length - answeredCount;
  const progressPercent = questions.length ? Math.round((answeredCount / questions.length) * 100) : 0;

  const action =
    "focusable flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition hover:bg-card-hover";
  const iconBox =
    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary";

  return (
    <div className="flex flex-col rounded-2xl border border-line bg-surface p-4 shadow-sm">
      {/* Header & Progress */}
      <div className="border-b border-line pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-primary" />
            <h2 className="text-base font-bold text-ink">{t("ex.questions")}</h2>
          </div>
          <span className="rounded-lg bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
            {currentIndex + 1} / {questions.length}
          </span>
        </div>

        {/* Completion Progress Bar */}
        <div className="mt-3">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-muted">Bajarildi:</span>
            <span className="tabular-nums text-ink">{answeredCount} ta ({progressPercent}%)</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-line/80">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary to-sky transition-all duration-500 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="mt-3 flex gap-1 rounded-xl bg-card p-1 text-xs">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`flex-1 rounded-lg py-1 font-semibold transition-all ${
            filter === "all"
              ? "bg-primary text-on-primary shadow-sm"
              : "text-muted hover:text-ink"
          }`}
        >
          Hammasi ({questions.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter("unanswered")}
          className={`flex-1 rounded-lg py-1 font-semibold transition-all ${
            filter === "unanswered"
              ? "bg-primary text-on-primary shadow-sm"
              : "text-muted hover:text-ink"
          }`}
        >
          Javobsiz ({unansweredCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter("marked")}
          className={`flex-1 rounded-lg py-1 font-semibold transition-all ${
            filter === "marked"
              ? "bg-primary text-on-primary shadow-sm"
              : "text-muted hover:text-ink"
          }`}
        >
          Belgi ({markedCount})
        </button>
      </div>

      {/* Questions Grid */}
      <div className="mt-3 grid grid-cols-5 gap-2 overflow-y-auto pr-0.5">
        {questions.map((q, i) => {
          const a = answers[q.id];
          const answered = Boolean(a?.value);
          const current = i === currentIndex;
          const isMarked = Boolean(a?.marked);

          // Filtering visibility
          const isDimmed =
            (filter === "unanswered" && answered) ||
            (filter === "marked" && !isMarked);

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onJump(i)}
              aria-current={current ? "true" : undefined}
              aria-label={`${i + 1}-savol${answered ? ", javob berilgan" : ""}${isMarked ? ", belgilangan" : ""}`}
              className={`focusable relative flex h-11 items-center justify-center rounded-xl text-sm font-bold transition-all duration-150 active:scale-90 ${
                current
                  ? "border-2 border-primary bg-primary text-on-primary shadow-[0_4px_16px_-2px_rgb(var(--primary)/0.5)] scale-105 z-10"
                  : answered
                    ? "border border-emerald-500/60 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25"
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

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-y-1.5 border-t border-line pt-3 text-[11px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          <span>Javob berilgan</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-primary" />
          <span>Joriy</span>
        </span>
        <span className="flex items-center gap-1.5">
          <Bookmark className="h-3 w-3 fill-amber-400 text-amber-400" />
          <span>Belgilangan</span>
        </span>
      </div>

      {/* Quick Tools Box */}
      <div className="mt-4 rounded-xl border border-line bg-card/50 p-1.5">
        <button
          type="button"
          onClick={onToggleMark}
          aria-pressed={currentMarked}
          className={action}
        >
          <span className={`${iconBox} ${currentMarked ? "bg-amber-400/20 text-amber-500" : ""}`}>
            <Bookmark className={`h-5 w-5 ${currentMarked ? "fill-amber-400 text-amber-500" : ""}`} />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-bold text-ink">
              {currentMarked ? "Belgini olib tashlash" : "Savolni belgilash"}
            </span>
            <span className="block text-[11px] text-muted">Keyinroq tekshirish uchun</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen((o) => !o)}
          aria-expanded={settingsOpen}
          className={action}
        >
          <span className={iconBox}>
            <Settings className="h-5 w-5" />
          </span>
          <span className="flex flex-1 items-center justify-between min-w-0">
            <div>
              <span className="block text-xs font-bold text-ink">{t("ex.settings")}</span>
              <span className="block text-[11px] text-muted">Shrift va chizg&apos;ich</span>
            </div>
            {settingsOpen ? <ChevronUp className="h-4 w-4 text-muted" /> : <ChevronDown className="h-4 w-4 text-muted" />}
          </span>
        </button>

        {settingsOpen && (
          <div className="edu-pop mx-1.5 mb-2 mt-2 rounded-xl border border-line bg-surface p-3 text-xs">
            <div className="mb-2 flex items-center gap-1.5 font-bold text-muted">
              <Type className="h-3.5 w-3.5" />
              <span>{t("ex.fontSize")}</span>
            </div>
            <div className="flex gap-1.5">
              {[0, 1, 2].map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => onFontStep(step)}
                  aria-pressed={fontStep === step}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-bold transition-all ${
                    fontStep === step
                      ? "border-primary bg-primary text-on-primary shadow-sm"
                      : "border-line bg-card text-ink hover:bg-card-hover"
                  }`}
                >
                  {["Oddiy", "Katta", "Kattaroq"][step]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleLineReader}
              aria-pressed={lineReaderOn}
              className={`mt-2.5 w-full rounded-lg border py-1.5 text-xs font-semibold transition-all ${
                lineReaderOn
                  ? "border-primary bg-primary text-on-primary"
                  : "border-line bg-card text-ink hover:bg-card-hover"
              }`}
            >
              Line Reader {lineReaderOn ? "(Yoqilgan)" : "(O'chirilgan)"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
