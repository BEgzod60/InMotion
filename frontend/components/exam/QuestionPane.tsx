"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { Bookmark } from "lucide-react";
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
    if (eliminated.includes(letter)) return; // tech spec: crossed-out options aren't selectable
    onChange({ value: answer.value === letter ? null : letter });
  }

  function toggleEliminated(letter: string) {
    const next = eliminated.includes(letter)
      ? eliminated.filter((l) => l !== letter)
      : [...eliminated, letter];
    // Clearing the selected option if it just got crossed out.
    onChange({
      eliminated: next,
      ...(next.includes(letter) && answer.value === letter ? { value: null } : {}),
    });
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4 md:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-ink">
          Savol <span className="text-primary">{number}</span>
          <span className="text-primary"> / {total}</span>
        </h2>
        <button
          onClick={() => onChange({ marked: !answer.marked })}
          className={`focusable flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition ${
            answer.marked
              ? "border-amber-400/70 bg-amber-400/15 text-amber-400"
              : "border-line bg-card text-ink hover:bg-card-hover"
          }`}
          aria-pressed={answer.marked}
        >
          <Bookmark className={`h-4 w-4 ${answer.marked ? "fill-amber-400" : ""}`} aria-hidden />
          {t("ex.mark")}
        </button>
      </div>

      {/* The prompt stays on a light card in both themes, like a printed page. */}
      <div className="relative mb-5 rounded-2xl bg-white p-5 pr-20 text-gray-900 shadow-card md:p-7 md:pr-24">
        {question.type === "mcq" && (
          <button
            onClick={onToggleEliminator}
            className={`focusable absolute right-4 top-4 rounded-lg border px-2.5 py-1.5 text-sm font-semibold ${
              eliminatorOn
                ? "border-primary bg-primary text-white"
                : "border-gray-300 bg-white text-gray-600 hover:bg-gray-100"
            }`}
            aria-pressed={eliminatorOn}
            title="Option eliminator"
          >
            <span className="line-through">ABC</span>
          </button>
        )}
        <div className="whitespace-pre-wrap leading-relaxed">
          <MathText images={question.images}>{question.prompt}</MathText>
        </div>
      </div>

      {question.type === "spr" ? (
        <SprAnswer value={answer.value} onChange={(value) => onChange({ value })} />
      ) : (
        <ul className="flex flex-col gap-3">
          {LETTERS.filter((l) => question.options[l] !== undefined).map((letter) => {
            const isSelected = answer.value === letter;
            const isEliminated = eliminated.includes(letter);
            return (
              <li key={letter} className="flex items-center gap-2">
                <button
                  onClick={() => select(letter)}
                  disabled={isEliminated}
                  aria-pressed={isSelected}
                  className={`focusable flex min-h-[56px] flex-1 items-center gap-4 rounded-xl border px-4 py-2.5 text-left text-lg transition ${
                    isSelected
                      ? "border-primary bg-primary/15 ring-1 ring-primary"
                      : "border-line bg-card hover:border-primary/50 hover:bg-card-hover"
                  } ${isEliminated ? "opacity-40" : ""}`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-base font-bold ${
                      isSelected
                        ? "border-primary bg-primary text-on-primary"
                        : "border-primary/70 text-ink"
                    }`}
                  >
                    {letter}
                  </span>
                  <span className={`min-w-0 text-ink ${isEliminated ? "line-through" : ""}`}>
                    <MathText images={question.images}>{question.options[letter]}</MathText>
                  </span>
                </button>
                {eliminatorOn && (
                  <button
                    onClick={() => toggleEliminated(letter)}
                    className="focusable h-11 w-11 shrink-0 rounded-xl border border-line bg-card text-sm font-semibold text-muted hover:bg-card-hover"
                    aria-label={`${letter} variantini chizib tashlash`}
                  >
                    <span className={isEliminated ? "" : "line-through"}>{letter}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {eliminatorOn && eliminated.length > 0 && (
        <button
          onClick={() => onChange({ eliminated: [] })}
          className="mt-3 self-start text-sm text-primary underline"
        >
          {t("ex.undo")}
        </button>
      )}
    </div>
  );
}
