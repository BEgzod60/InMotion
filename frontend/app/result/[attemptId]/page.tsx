"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { api, ApiError, ResultOut, ResultQuestion } from "@/lib/studentApi";
import { MathText } from "@/components/MathText";

/** Strips math delimiters and figure placeholders for one-line summaries. */
function plainSummary(text: string): string {
  return text
    .replace(/\$\$?([^$]*)\$\$?/g, "$1")
    .replace(/\[IMG_\d+\]/g, "")
    .trim();
}

function seconds(ms: number): string {
  if (ms < 60_000) return `${Math.round(ms / 1000)} s`;
  const m = Math.floor(ms / 60_000);
  const s = Math.round((ms % 60_000) / 1000);
  return `${m} daq ${s} s`;
}

export default function ResultPage() {
  const params = useParams<{ attemptId: string }>();
  const router = useRouter();
  const [data, setData] = useState<ResultOut | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "wrong" | "marked">("all");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    api<ResultOut>(`/attempts/${params.attemptId}/result`)
      .then(setData)
      .catch((e: unknown) => setError(e instanceof ApiError ? e.message : "Xatolik"));
  }, [params.attemptId]);

  const filtered = useMemo(() => {
    if (!data) return [];
    if (filter === "wrong") return data.questions.filter((q) => !q.correct);
    if (filter === "marked") return data.questions.filter((q) => q.marked);
    return data.questions;
  }, [data, filter]);

  if (error) {
    return (
      <main className="mx-auto max-w-2xl p-8 text-center">
        <p className="mb-4 text-red-600">{error}</p>
        <button onClick={() => router.push("/app")} className="rounded bg-brand px-4 py-2 text-white">
          Kabinetga qaytish
        </button>
      </main>
    );
  }

  if (!data) return <p className="p-8 text-gray-500">Yuklanmoqda...</p>;

  const correctCount = data.questions.filter((q) => q.correct).length;
  const bySection = (section: string) => data.questions.filter((q) => q.section === section);

  return (
    <main className="mx-auto max-w-3xl p-6">
      <Link href="/app" className="text-sm text-gray-500 hover:underline">
        ← Kabinet
      </Link>

      <h1 className="mt-3 text-2xl font-semibold">{data.test_name} — natija</h1>
      <p className="mb-6 text-sm text-gray-500">
        Taxminiy ball. Pilotdan keyin ball jadvali haqiqiy SAT natijalari asosida tuzatiladi.
      </p>

      <section className="mb-8 rounded-xl border border-gray-200 p-6 text-center">
        <div className="text-sm uppercase tracking-wide text-gray-500">Umumiy ball</div>
        <div className="my-1 text-6xl font-bold tabular-nums">{data.total_score ?? "—"}</div>
        <div className="text-sm text-gray-500">400–1600 oralig&apos;ida</div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-gray-50 p-3">
            <div className="text-xs text-gray-500">Reading &amp; Writing</div>
            <div className="text-2xl font-semibold">{data.attempt.score_rw ?? "—"}</div>
            <div className="text-xs text-gray-400">
              {bySection("rw").filter((q) => q.correct).length}/{bySection("rw").length} to&apos;g&apos;ri
            </div>
          </div>
          <div className="rounded-lg bg-gray-50 p-3">
            <div className="text-xs text-gray-500">Math</div>
            <div className="text-2xl font-semibold">{data.attempt.score_math ?? "—"}</div>
            <div className="text-xs text-gray-400">
              {bySection("math").filter((q) => q.correct).length}/{bySection("math").length}{" "}
              to&apos;g&apos;ri
            </div>
          </div>
        </div>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-medium">Vaqt bo&apos;yicha tahlil</h2>

        {data.pacing.advice && (
          <div className="mb-4 rounded-lg border-l-4 border-brand bg-brand/5 p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-brand">Maslahat</div>
            <p className="mt-1 text-sm text-gray-800">{data.pacing.advice}</p>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-gray-200 p-4">
            <h3 className="mb-2 text-sm font-medium">Vaqt yo&apos;qotgan savollar</h3>
            {data.pacing.slow_questions.length === 0 ? (
              <p className="text-sm text-gray-400">Yo&apos;q — tempingiz yaxshi.</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {data.pacing.slow_questions.map((q) => (
                  <li key={q.question_id} className="flex justify-between gap-2">
                    <span className="text-gray-700">
                      {q.section === "rw" ? "R&W" : "Math"} {q.order}-savol
                    </span>
                    <span className="text-gray-900">
                      {seconds(q.time_spent_ms)}
                      <span className="text-gray-400">
                        {" "}
                        (o&apos;rtacha {seconds(q.median_time_ms ?? 0)})
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-lg border border-gray-200 p-4">
            <h3 className="mb-2 text-sm font-medium">Shoshilgan savollar</h3>
            {data.pacing.rushed_questions.length === 0 ? (
              <p className="text-sm text-gray-400">Yo&apos;q.</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {data.pacing.rushed_questions.map((q) => (
                  <li key={q.question_id} className="flex justify-between gap-2">
                    <span className="text-gray-700">
                      {q.section === "rw" ? "R&W" : "Math"} {q.order}-savol
                    </span>
                    <span className="text-red-600">{seconds(q.time_spent_ms)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-medium">
            Savollar tahlili ({correctCount}/{data.questions.length})
          </h2>
          <div className="flex gap-1 text-sm">
            {(
              [
                ["all", "Hammasi"],
                ["wrong", "Xatolar"],
                ["marked", "Belgilangan"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`rounded px-2 py-1 ${
                  filter === key ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <ul className="flex flex-col gap-2">
          {filtered.map((q) => (
            <QuestionReview
              key={q.question_id}
              question={q}
              expanded={open === q.question_id}
              onToggle={() => setOpen(open === q.question_id ? null : q.question_id)}
            />
          ))}
          {filtered.length === 0 && (
            <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-gray-400">
              Bu filtrda savol yo&apos;q.
            </p>
          )}
        </ul>
      </section>

      <div className="mt-8 flex gap-3">
        <Link href="/app" className="rounded-lg bg-brand px-5 py-2.5 text-white">
          Keyingi mock
        </Link>
      </div>
    </main>
  );
}

function QuestionReview({
  question,
  expanded,
  onToggle,
}: {
  question: ResultQuestion;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <li className={`rounded-lg border ${question.correct ? "border-gray-200" : "border-red-200"}`}>
      <button onClick={onToggle} className="flex w-full items-center gap-3 p-3 text-left">
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-medium text-white ${
            question.correct ? "bg-green-600" : "bg-red-500"
          }`}
        >
          {question.correct ? "✓" : "✕"}
        </span>
        <span className="min-w-0 flex-1">
          {/* Plain text here: KaTeX spans don't truncate cleanly on one line. */}
          <span className="block truncate text-sm">{plainSummary(question.prompt)}</span>
          <span className="text-xs text-gray-500">
            {question.section === "rw" ? "R&W" : "Math"} · {question.order}-savol ·{" "}
            {seconds(question.time_spent_ms)}
            {question.marked ? " · 🔖" : ""}
          </span>
        </span>
        <span className="text-gray-400">{expanded ? "▴" : "▾"}</span>
      </button>

      {expanded && (
        <div className="border-t border-gray-100 p-3 text-sm">
          <div className="mb-3 whitespace-pre-wrap">
            <MathText images={question.images}>{question.prompt}</MathText>
          </div>
          {question.type === "mcq" ? (
            <ul className="mb-3 flex flex-col gap-1">
              {Object.entries(question.options).map(([letter, text]) => {
                const isCorrect = letter === question.correct_answer;
                const isStudent = letter === question.student_answer;
                return (
                  <li
                    key={letter}
                    className={`rounded px-2 py-1 ${
                      isCorrect
                        ? "bg-green-50 text-green-900"
                        : isStudent
                          ? "bg-red-50 text-red-900"
                          : ""
                    }`}
                  >
                    <b>{letter}.</b>{" "}
                    <MathText images={question.images}>{text}</MathText>
                    {isCorrect && <span className="ml-2 text-xs">to&apos;g&apos;ri javob</span>}
                    {isStudent && !isCorrect && (
                      <span className="ml-2 text-xs">sizning javobingiz</span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mb-3">
              Sizning javobingiz:{" "}
              <code className={question.correct ? "text-green-700" : "text-red-700"}>
                {question.student_answer || "—"}
              </code>
              {" · "}To&apos;g&apos;ri javob: <code>{question.correct_answer}</code>
            </p>
          )}

          {question.explanation_uz ? (
            <div className="rounded bg-gray-50 p-3">
              <div className="mb-1 text-xs font-medium text-gray-500">Tushuntirish</div>
              <p className="text-gray-800">{question.explanation_uz}</p>
            </div>
          ) : (
            <p className="text-gray-400">Tushuntirish hali tayyorlanmagan.</p>
          )}
        </div>
      )}
    </li>
  );
}
