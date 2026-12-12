"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { Bookmark, Check, HelpCircle, Scissors, Undo2 } from "lucide-react";
import { QuestionOut } from "@/lib/studentApi";
import { LocalAnswer } from "@/lib/useExam";
import { MathText } from "@/components/MathText";
import { SprAnswer } from "./SprAnswer";

const LETTERS = ["A", "B", "C", "D"];

export function QuestionPane({
  question,
  number,
  total,
  answer,
  eliminatorOn,
  onToggleEliminator,
  onChange,
}: {
  question: QuestionOut;
  number: number;
  total: number;
  answer: LocalAnswer;
  eliminatorOn: boolean;
  onToggleEliminator: () => void;
  onChange: (patch: Partial<LocalAnswer>) => void;
}) {
  const { t } = useLanguage();
  const eliminated = answer.eliminated ?? [];

  function select(letter: string) {
    if (eliminated.includes(letter)) return;
    onChange({ value: answer.value === letter ? null : letter });
  }

  function toggleEliminated(letter: string) {
    const next = eliminated.includes(letter)
      ? eliminated.filter((l) => l !== letter)
      : [...eliminated, letter];
    onChange({
      eliminated: next,
      ...(next.includes(letter) && answer.value === letter ? { value: null } : {}),
    });
  }

  const isSpr = question.type === "spr";

  return (
    <div key={question.id} className="edu-pop flex h-full flex-col overflow-y-auto p-4 md:p-6">
      {/* Top action row */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 items-center gap-1.5 rounded-xl bg-primary/10 px-3 text-sm font-bold text-primary">
            <span>Savol {number}</span>
            <span className="text-primary/60 font-normal">/ {total}</span>
          </span>
          <span className="hidden items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-medium text-muted sm:inline-flex">
            {isSpr ? "Javob kiritish (SPR)" : "Bir tanlovli savol"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!isSpr && (
            <button
              type="button"
              onClick={onToggleEliminator}
              aria-pressed={eliminatorOn}
              title="Noto'g'ri variantlarni chizib tashlash (Eliminator)"
              className={`focusable flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-all duration-200 active:scale-95 ${
                eliminatorOn
                  ? "border-primary bg-primary text-on-primary shadow-sm"
                  : "border-line bg-card text-muted hover:border-primary/40 hover:text-ink"
              }`}
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden xs:inline">Chizib tashlash</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onChange({ marked: !answer.marked })}
            className={`focusable flex h-10 items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-all duration-200 active:scale-95 ${
              answer.marked
                ? "border-amber-400 bg-amber-400/20 text-amber-500 shadow-[0_0_15px_-3px_rgba(251,191,36,0.3)] dark:text-amber-300"
                : "border-line bg-card text-muted hover:border-amber-400/50 hover:text-ink"
            }`}
            aria-pressed={answer.marked}
          >
            <Bookmark
              className={`h-4 w-4 transition-transform duration-200 ${
                answer.marked ? "scale-110 fill-amber-400 text-amber-500" : ""
              }`}
              aria-hidden
            />
            <span>{answer.marked ? "Belgilangan" : "Belgilash"}</span>
          </button>
        </div>
      </div>

      {/* Question prompt card */}
      <div className="relative mb-5 rounded-2xl border border-line/70 bg-card p-5 text-ink shadow-sm transition-all md:p-6">
        <div className="whitespace-pre-wrap text-base font-medium leading-relaxed sm:text-lg">
          <MathText images={question.images}>{question.prompt}</MathText>
        </div>
      </div>

      {/* Answer options or SPR input */}
      {isSpr ? (
        <div className="rounded-2xl border border-line/60 bg-card/50 p-5 md:p-6">
          <SprAnswer value={answer.value} onChange={(value) => onChange({ value })} />
        </div>
      ) : (
        <div className="space-y-3">
          <ul className="flex flex-col gap-2.5">
            {LETTERS.filter((l) => question.options[l] !== undefined).map((letter) => {
              const isSelected = answer.value === letter;
              const isEliminated = eliminated.includes(letter);
              return (
                <li key={letter} className="group flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => select(letter)}
                    disabled={isEliminated}
                    aria-pressed={isSelected}
                    className={`focusable flex min-h-[58px] flex-1 items-center justify-between gap-4 rounded-xl border p-3.5 text-left transition-all duration-200 active:scale-[0.99] ${
                      isSelected
                        ? "border-primary bg-primary/10 shadow-[0_4px_18px_-4px_rgb(var(--primary)/0.35)] ring-1.5 ring-primary"
                        : "border-line bg-card hover:border-primary/50 hover:bg-card-hover"
                    } ${isEliminated ? "cursor-not-allowed opacity-35" : ""}`}
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 text-base font-extrabold transition-all duration-200 ${
                          isSelected
                            ? "border-primary bg-primary text-on-primary shadow-sm scale-105"
                            : "border-line bg-card-hover text-ink group-hover:border-primary/60 group-hover:text-primary"
                        }`}
                      >
                        {isSelected ? <Check className="h-5 w-5 stroke-[2.5]" /> : letter}
                      </span>
                      <span
                        className={`text-base font-medium leading-normal text-ink sm:text-lg ${
                          isEliminated ? "line-through text-muted" : ""
                        }`}
                      >
                        <MathText images={question.images}>{question.options[letter]}</MathText>
                      </span>
                    </div>

                    <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
                      <kbd className="rounded border border-line/70 bg-card-hover px-1.5 py-0.5 text-[11px] font-mono text-muted/80">
                        {letter}
                      </kbd>
                    </div>
                  </button>

                  {eliminatorOn && (
                    <button
                      type="button"
                      onClick={() => toggleEliminated(letter)}
                      className={`focusable flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-sm font-semibold transition-all duration-150 active:scale-95 ${
                        isEliminated
                          ? "border-red-400/60 bg-red-500/15 text-red-500"
                          : "border-line bg-card text-muted hover:border-red-400/40 hover:text-ink"
                      }`}
                      aria-label={`${letter} variantini chizib tashlash`}
                      title={isEliminated ? "Chizishni bekor qilish" : "Variantni chizib tashlash"}
                    >
                      <span className={isEliminated ? "font-bold text-red-400" : "line-through"}>
                        {letter}
                      </span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {eliminatorOn && eliminated.length > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => onChange({ eliminated: [] })}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary transition-colors hover:text-primary-soft hover:underline"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>Barcha chizib tashlanganlarni tiklash</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Helpful keyboard hint bar */}
      <div className="mt-auto hidden pt-6 sm:block">
        <div className="flex items-center justify-between rounded-xl border border-line/60 bg-card/40 px-3.5 py-2 text-xs text-muted">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-3.5 w-3.5 text-primary" />
            <span>Klaviatura yordamchilari:</span>
          </div>
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded border border-line bg-card px-1.5 py-0.5 font-mono text-[10px]">A-D</kbd> Tanlash
            </span>
            <span>
              <kbd className="rounded border border-line bg-card px-1.5 py-0.5 font-mono text-[10px]">← / →</kbd> Oldingi / Keyingi
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
