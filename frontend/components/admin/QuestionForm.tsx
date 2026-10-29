"use client";

import { FormEvent, useState } from "react";
import { Field, inputClass, textareaClass } from "@/components/admin/AdminPage";

export interface QuestionValues {
  type: "mcq" | "spr";
  passage: string;
  prompt: string;
  /** Option texts keyed by letter; only used by multiple-choice questions. */
  options: Record<string, string>;
  answer: string;
  domain: string;
  explanation: string;
}

export const EMPTY_QUESTION: QuestionValues = {
  type: "mcq",
  passage: "",
  prompt: "",
  options: { A: "", B: "", C: "", D: "" },
  answer: "A",
  domain: "",
  explanation: "",
};

const LETTERS = ["A", "B", "C", "D"];

/** The body the admin API expects, built from the form (or an explanation of what is wrong). */
export function toPayload(values: QuestionValues): { body: Record<string, unknown> } | { error: string } {
  const prompt = values.prompt.trim();
  if (!prompt) return { error: "Savol matnini kiriting." };

  let options: Record<string, string> = {};
  let answer = values.answer.trim();

  if (values.type === "mcq") {
    options = Object.fromEntries(
      LETTERS.map((letter) => [letter, (values.options[letter] ?? "").trim()]).filter(([, text]) => text),
    );
    if (Object.keys(options).length < 2) return { error: "Kamida ikkita variant kiriting." };
    if (!options[answer]) return { error: `To'g'ri javob (${answer}) bo'sh variantni ko'rsatyapti.` };
  } else if (!answer) {
    return { error: "To'g'ri javobni kiriting." };
  }

  return {
    body: {
      type: values.type,
      passage: values.passage.trim() || null,
      prompt,
      options,
      answer,
      domain: values.domain.trim() || null,
      explanation_uz: values.explanation.trim() || null,
    },
  };
}

/**
 * One form for adding and for editing a question. Options are four separate
 * inputs: the old "A:text,B:text" single line broke as soon as an option
 * itself contained a comma.
 */
export function QuestionForm({
  initial = EMPTY_QUESTION,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: QuestionValues;
  submitLabel: string;
  onSubmit: (body: Record<string, unknown>) => Promise<void>;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState<QuestionValues>(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof QuestionValues>(key: K, value: QuestionValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const result = toPayload(values);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onSubmit(result.body);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5 md:grid-cols-2">
      <Field label="Savol turi">
        <select
          value={values.type}
          onChange={(e) => {
            const type = e.target.value as "mcq" | "spr";
            setValues((v) => ({ ...v, type, answer: type === "mcq" ? "A" : "" }));
          }}
          className={inputClass}
        >
          <option value="mcq">Variantli (A, B, C, D)</option>
          <option value="spr">Javobni o&apos;zi yozadi</option>
        </select>
      </Field>

      <Field label="Yo'nalish / mavzu (ixtiyoriy)" hint="Masalan: algebra, grammatika">
        <input value={values.domain} onChange={(e) => set("domain", e.target.value)} className={inputClass} />
      </Field>

      <div className="md:col-span-2">
        <Field label="Matn (passage, ixtiyoriy)" hint="Savol tayanadigan matn bo'lsa kiriting">
          <textarea value={values.passage} onChange={(e) => set("passage", e.target.value)} className={textareaClass} />
        </Field>
      </div>

      <div className="md:col-span-2">
        <Field label="Savol">
          <textarea
            value={values.prompt}
            onChange={(e) => set("prompt", e.target.value)}
            className={textareaClass}
            required
          />
        </Field>
      </div>

      {values.type === "mcq" ? (
        <>
          {LETTERS.map((letter) => (
            <Field key={letter} label={`${letter} variant`}>
              <input
                value={values.options[letter] ?? ""}
                onChange={(e) => set("options", { ...values.options, [letter]: e.target.value })}
                className={inputClass}
              />
            </Field>
          ))}
          <Field label="To'g'ri javob">
            <select value={values.answer} onChange={(e) => set("answer", e.target.value)} className={inputClass}>
              {LETTERS.map((letter) => (
                <option key={letter} value={letter}>
                  {letter}
                </option>
              ))}
            </select>
          </Field>
        </>
      ) : (
        <Field label="To'g'ri javob" hint="Masalan: 5/2">
          <input value={values.answer} onChange={(e) => set("answer", e.target.value)} className={inputClass} />
        </Field>
      )}

      <div className="md:col-span-2">
        <Field label="O'zbekcha tushuntirish (ixtiyoriy)" hint="Natija sahifasida talabaga ko'rsatiladi">
          <textarea value={values.explanation} onChange={(e) => set("explanation", e.target.value)} className={textareaClass} />
        </Field>
      </div>

      {error && (
        <p role="alert" className="text-base text-rose-500 md:col-span-2">
          {error}
        </p>
      )}

      <div className="flex gap-3 md:col-span-2">
        <button type="submit" disabled={busy} className="btn-primary focusable h-11 px-6 text-base">
          {busy ? "Saqlanmoqda…" : submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-ghost focusable h-11 px-6 text-base">
            Bekor qilish
          </button>
        )}
      </div>
    </form>
  );
}
