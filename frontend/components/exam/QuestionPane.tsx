"use client";

import { QuestionOut } from "@/lib/studentApi";
import { LocalAnswer } from "@/lib/useExam";
import { MathText } from "@/components/MathText";
import { SprAnswer } from "./SprAnswer";

const LETTERS = ["A", "B", "C", "D"];

export function QuestionPane({
  question,
  number,
  answer,
  eliminatorOn,
  onToggleEliminator,
  onChange,
}: {
  question: QuestionOut;
  number: number;
  answer: LocalAnswer;
  eliminatorOn: boolean;
  onToggleEliminator: () => void;
  onChange: (patch: Partial<LocalAnswer>) => void;
}) {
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
      <div className="mb-4 flex items-center gap-2 border-b border-gray-200 pb-3">
        <span className="flex h-7 w-7 items-center justify-center rounded bg-gray-900 text-sm font-semibold text-white">
          {number}
        </span>
        <button
          onClick={() => onChange({ marked: !answer.marked })}
          className={`flex items-center gap-1.5 rounded px-2 py-1 text-sm ${
            answer.marked ? "bg-amber-100 text-amber-800" : "text-gray-600 hover:bg-gray-100"
          }`}
          aria-pressed={answer.marked}
        >
          <span aria-hidden>{answer.marked ? "🔖" : "🏳"}</span>
          <span className="hidden sm:inline">Mark for Review</span>
          <span className="sm:hidden">Belgilash</span>
        </button>

        {question.type === "mcq" && (
          <button
            onClick={onToggleEliminator}
            className={`ml-auto rounded border px-2 py-1 text-sm ${
              eliminatorOn
                ? "border-brand bg-brand text-white"
                : "border-gray-300 text-gray-600 hover:bg-gray-100"
            }`}
            aria-pressed={eliminatorOn}
            title="Option eliminator"
          >
            <span className="line-through">ABC</span>
          </button>
        )}
      </div>

      <div className="mb-5 whitespace-pre-wrap leading-relaxed text-gray-900">
        <MathText images={question.images}>{question.prompt}</MathText>
      </div>

      {question.type === "spr" ? (
        <SprAnswer value={answer.value} onChange={(value) => onChange({ value })} />
      ) : (
        <ul className="flex flex-col gap-2">
          {LETTERS.filter((l) => question.options[l] !== undefined).map((letter) => {
            const isSelected = answer.value === letter;
            const isEliminated = eliminated.includes(letter);
            return (
              <li key={letter} className="flex items-center gap-2">
                <button
                  onClick={() => select(letter)}
                  disabled={isEliminated}
                  className={`flex min-h-[44px] flex-1 items-center gap-3 rounded-lg border px-3 py-2 text-left transition ${
                    isSelected
                      ? "border-brand bg-brand/5 ring-1 ring-brand"
                      : "border-gray-300 hover:border-gray-400"
                  } ${isEliminated ? "opacity-40" : ""}`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-sm font-medium ${
                      isSelected ? "border-brand bg-brand text-white" : "border-gray-400 text-gray-700"
                    }`}
                  >
                    {letter}
                  </span>
                  <span className={isEliminated ? "line-through" : ""}>
                    <MathText images={question.images}>{question.options[letter]}</MathText>
                  </span>
                </button>
                {eliminatorOn && (
                  <button
                    onClick={() => toggleEliminated(letter)}
                    className="h-9 w-9 shrink-0 rounded border border-gray-300 text-sm text-gray-600 hover:bg-gray-100"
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
          className="mt-3 self-start text-sm text-brand underline"
        >
          Undo — chiziqlarni tiklash
        </button>
      )}
    </div>
  );
}
