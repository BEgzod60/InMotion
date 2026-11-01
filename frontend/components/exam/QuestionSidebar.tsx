"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import type { MessageKey } from "@/lib/i18n/messages";
import { Bookmark, LayoutGrid, Settings } from "lucide-react";
import { useState } from "react";
import { QuestionOut } from "@/lib/studentApi";
import { LocalAnswer } from "@/lib/useExam";

const LEGEND: { label: MessageKey; dot: string; bookmark?: boolean }[] = [
  { label: "ex.legend.answered", dot: "bg-emerald-500" },
  { label: "ex.legend.current", dot: "bg-primary" },
  { label: "ex.legend.unanswered", dot: "bg-muted/60" },
  { label: "ex.legend.marked", dot: "bg-amber-400", bookmark: true },
];

/**
 * Left column (xl+): the question grid with its legend, plus the three quick
 * actions — mark, full list, settings. Everything here drives state the page
 * already owns; nothing is stored locally except whether settings is open.
 */
export function QuestionSidebar({
  questions,
  answers,
  currentIndex,
  currentMarked,
  onJump,
  onToggleMark,
  onOpenNavigator,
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
  onOpenNavigator: () => void;
  fontStep: number;
  onFontStep: (step: number) => void;
  lineReaderOn: boolean;
  onToggleLineReader: () => void;
}) {
  const { t } = useLanguage();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const action =
    "focusable flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition hover:bg-card-hover";
  const iconBox = "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary";

  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-bold text-ink">{t("ex.questions")}</h2>
        <span className="font-bold text-ink">
          {currentIndex + 1} / {questions.length}
        </span>
      </div>

      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm text-muted">
        {LEGEND.map((item) => (
          <li key={item.label} className="flex items-center gap-2">
            {item.bookmark ? (
              <Bookmark className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden />
            ) : (
              <span className={`h-3 w-3 rounded-full ${item.dot}`} aria-hidden />
            )}
            {t(item.label)}
          </li>
        ))}
      </ul>

      <div className="mt-4 grid grid-cols-5 gap-2">
        {questions.map((q, i) => {
          const a = answers[q.id];
          const answered = Boolean(a?.value);
          const current = i === currentIndex;
          return (
            <button
              key={q.id}
              onClick={() => onJump(i)}
              aria-current={current ? "true" : undefined}
              aria-label={`${i + 1}-savol${answered ? ", javob berilgan" : ""}${a?.marked ? ", belgilangan" : ""}`}
              className={`focusable relative flex h-11 items-center justify-center rounded-xl text-base font-bold transition ${
                current
                  ? "bg-primary text-on-primary shadow-[0_0_18px_-4px_rgb(var(--primary))]"
                  : answered
                    ? "border border-emerald-500/60 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25"
                    : "bg-card-hover text-ink hover:bg-line"
              }`}
            >
              {i + 1}
              {a?.marked && (
                <Bookmark
                  className="absolute -right-1 -top-1 h-4 w-4 fill-amber-400 text-amber-400"
                  aria-hidden
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-5 rounded-xl bg-card/60 p-1.5">
        <button type="button" onClick={onToggleMark} aria-pressed={currentMarked} className={action}>
          <span className={iconBox}>
            <Bookmark className={`h-5 w-5 ${currentMarked ? "fill-amber-400 text-amber-400" : ""}`} />
          </span>
          <span className="min-w-0">
            <span className="block font-semibold text-ink">{currentMarked ? t("ex.unmark") : t("ex.markQ")}</span>
            <span className="block text-sm text-muted">{t("ex.markHint")}</span>
          </span>
        </button>
        <button type="button" onClick={onOpenNavigator} className={action}>
          <span className={iconBox}>
            <LayoutGrid className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block font-semibold text-ink">{t("ex.qList")}</span>
            <span className="block text-sm text-muted">{t("ex.qListHint")}</span>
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
          <span className="min-w-0">
            <span className="block font-semibold text-ink">{t("ex.settings")}</span>
            <span className="block text-sm text-muted">{t("ex.settingsHint")}</span>
          </span>
        </button>

        {settingsOpen && (
          <div className="mx-2 mb-2 mt-1 rounded-xl border border-line bg-surface p-3">
            <p className="mb-1.5 text-xs font-medium text-muted">{t("ex.fontSize")}</p>
            <div className="flex gap-1.5">
              {[0, 1, 2].map((step) => (
                <button
                  key={step}
                  onClick={() => onFontStep(step)}
                  aria-pressed={fontStep === step}
                  className={`flex-1 rounded-lg border py-1.5 text-sm font-semibold ${
                    fontStep === step
                      ? "border-primary bg-primary text-on-primary"
                      : "border-line text-ink hover:bg-card-hover"
                  }`}
                >
                  {["A", "A+", "A++"][step]}
                </button>
              ))}
            </div>
            <button
              onClick={onToggleLineReader}
              aria-pressed={lineReaderOn}
              className={`mt-3 w-full rounded-lg border py-1.5 text-sm font-semibold ${
                lineReaderOn
                  ? "border-primary bg-primary text-on-primary"
                  : "border-line text-ink hover:bg-card-hover"
              }`}
            >
              Line Reader {lineReaderOn ? "(yoqilgan)" : ""}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
