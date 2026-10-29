"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Clock, RotateCcw, Target, Trophy, Zap } from "lucide-react";
import { MathText } from "@/components/MathText";
import { CountUp } from "@/components/ui/CountUp";
import { Reveal } from "@/components/ui/Reveal";
import { Skeleton } from "@/components/ui/Skeleton";
import { meApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import { levelFor } from "@/lib/progress";
import { api, ApiError, ResultOut, ResultQuestion } from "@/lib/studentApi";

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

const RING_RADIUS = 70;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** A friendly headline picked from how many questions were answered correctly. */
function headline(percent: number): string {
  if (percent >= 85) return "Ajoyib natija! 🏆";
  if (percent >= 65) return "Yaxshi natija! 👏";
  if (percent >= 40) return "Yaxshi boshlanish! 💪";
  return "Hammasi oldinda, mashq davom etsin!";
}

/** Total score on a ring: 400 is empty, 1600 is full. */
function ScoreRing({ score }: { score: number | null }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(score == null ? 0 : (score - 400) / 1200));
    return () => cancelAnimationFrame(frame);
  }, [score]);

  return (
    <div className="relative h-52 w-52 shrink-0 sm:h-60 sm:w-60">
      <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90">
        <circle cx="90" cy="90" r={RING_RADIUS} fill="none" strokeWidth="14" className="stroke-white/15" />
        <circle
          cx="90"
          cy="90"
          r={RING_RADIUS}
          fill="none"
          strokeWidth="14"
          strokeLinecap="round"
          stroke="url(#result-ring)"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - Math.max(0, Math.min(1, shown)))}
          style={{ transition: "stroke-dashoffset 1.8s cubic-bezier(0.22, 1, 0.36, 1)" }}
        />
        <defs>
          <linearGradient id="result-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8DCFF8" />
            <stop offset="100%" stopColor="#A78BFA" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
        <span className="text-sm font-medium text-white/75">Umumiy ball</span>
        <span className="text-6xl font-extrabold tabular-nums sm:text-7xl">
          {score == null ? "—" : <CountUp value={score} duration={1800} />}
        </span>
        <span className="text-sm text-white/65">400–1600</span>
      </div>
    </div>
  );
}

function SectionScore({
  label,
  score,
  right,
  total,
  gradient,
}: {
  label: string;
  score: number | null;
  right: number;
  total: number;
  gradient: string;
}) {
  const percent = score == null ? 0 : Math.max(0, Math.min(100, ((score - 200) / 600) * 100));
  return (
    <div className="card p-6">
      <div className="flex items-baseline justify-between">
        <h3 className="text-lg font-bold text-ink">{label}</h3>
        <span className="text-3xl font-extrabold tabular-nums text-ink">{score ?? "—"}</span>
      </div>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-line">
        <div className={`h-full rounded-full bg-gradient-to-r ${gradient}`} style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-3 text-base text-muted">
        {right} / {total} to&apos;g&apos;ri javob
      </p>
    </div>
  );
}

export default function ResultPage() {
  const params = useParams<{ attemptId: string }>();
  const router = useRouter();
  const [data, setData] = useState<ResultOut | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "wrong" | "marked">("all");
  const [open, setOpen] = useState<string | null>(null);
  const stats = useAsync(() => meApi.stats(), []);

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
      <main className="mx-auto max-w-2xl p-10 text-center">
        <p className="mb-5 text-lg text-rose-400">{error}</p>
        <button onClick={() => router.push("/app")} className="btn-primary focusable h-12 px-6 text-base">
          Kabinetga qaytish
        </button>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="mx-auto max-w-[1000px] space-y-6 p-6">
        <Skeleton className="h-[320px] w-full rounded-3xl" />
        <Skeleton className="h-[140px] w-full rounded-2xl" />
      </main>
    );
  }

  const correctCount = data.questions.filter((q) => q.correct).length;
  const wrongCount = data.questions.length - correctCount;
  const markedCount = data.questions.filter((q) => q.marked).length;
  const percent = data.questions.length ? Math.round((correctCount / data.questions.length) * 100) : 0;
  const bySection = (section: string) => data.questions.filter((q) => q.section === section);
  const rw = bySection("rw");
  const math = bySection("math");
  const level = levelFor(stats.data?.points ?? 0);
  const isBest =
    data.total_score != null && stats.data?.best_score != null && data.total_score >= stats.data.best_score;

  function reviewMistakes() {
    setFilter(wrongCount > 0 ? "wrong" : "all");
    document.getElementById("tahlil")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="min-h-screen bg-bg">
      <header className="border-b border-line bg-bg/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1000px] items-center justify-between px-4 sm:px-6">
          <Link href="/app" className="focusable flex items-center gap-2 rounded-xl" aria-label="UPscore">
            <Image src="/images/logo.png" alt="" width={32} height={32} className="h-8 w-8 object-contain" />
            <span className="text-lg font-extrabold tracking-tight text-ink">
              <span className="text-primary">UP</span>score
            </span>
          </Link>
          <Link href="/app" className="focusable rounded-lg px-3 py-2 text-base font-medium text-muted hover:text-ink">
            ← Kabinet
          </Link>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1000px] flex-col gap-12 px-4 py-10 sm:px-6">
        {/* Celebration hero */}
        <section className="relative isolate overflow-hidden rounded-3xl bg-navy">
          <Image src="/images/hero-bg.png" alt="" fill priority sizes="1000px" className="-z-20 object-cover" />
          <div
            className="absolute inset-0 -z-10 bg-[radial-gradient(800px_420px_at_85%_10%,rgba(21,101,232,0.45)_0%,rgba(10,53,127,0.88)_48%,rgba(3,27,83,0.96)_100%)]"
            aria-hidden
          />
          <div className="flex flex-col items-center gap-8 px-6 py-10 text-center sm:px-10 md:flex-row md:text-left">
            <div className="animate-fade-in">
              <ScoreRing score={data.total_score} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="animate-rise-in text-base font-medium text-white/75">{data.test_name}</p>
              <h1
                className="mt-2 animate-rise-in text-4xl font-extrabold tracking-tight text-white sm:text-5xl"
                style={{ animationDelay: "80ms" }}
              >
                {headline(percent)}
              </h1>
              <p
                className="mt-3 animate-rise-in text-lg text-white/85"
                style={{ animationDelay: "160ms" }}
              >
                {data.questions.length} ta savolning <strong className="text-white">{correctCount} tasiga</strong>{" "}
                to&apos;g&apos;ri javob berdingiz ({percent}%).
              </p>
              {isBest && (
                <p
                  className="mt-4 inline-flex animate-rise-in items-center gap-2 rounded-full bg-gold px-4 py-1.5 text-base font-bold text-[#2b2200]"
                  style={{ animationDelay: "240ms" }}
                >
                  <Trophy className="h-4 w-4" aria-hidden />
                  Bu sizning eng yaxshi natijangiz!
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Next steps: one clear main action */}
        <section className="grid gap-4 sm:grid-cols-3">
          <button
            type="button"
            onClick={reviewMistakes}
            className="btn-primary focusable h-14 gap-2 text-base sm:col-span-1"
          >
            <Target className="h-5 w-5" aria-hidden />
            {wrongCount > 0 ? `Xatolarni ko'rish (${wrongCount})` : "Savollarni ko'rish"}
          </button>
          <Link href="/app/tests" className="btn-ghost focusable h-14 gap-2 text-base">
            <RotateCcw className="h-5 w-5" aria-hidden />
            Yana test yechish
          </Link>
          <Link href="/app" className="btn-ghost focusable h-14 gap-2 text-base">
            Kabinetga qaytish
            <ArrowRight className="h-5 w-5" aria-hidden />
          </Link>
        </section>

        {/* Per-section scores */}
        <section>
          <h2 className="mb-6 text-xl font-bold text-ink">Bo&apos;limlar bo&apos;yicha</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Reveal>
              <SectionScore
                label="Reading & Writing"
                score={data.attempt.score_rw}
                right={rw.filter((q) => q.correct).length}
                total={rw.length}
                gradient="from-[#0165FE] to-[#6D4AEC]"
              />
            </Reveal>
            <Reveal delay={90}>
              <SectionScore
                label="Mathematics"
                score={data.attempt.score_math}
                right={math.filter((q) => q.correct).length}
                total={math.length}
                gradient="from-[#0E9F6E] to-[#22D3EE]"
              />
            </Reveal>
          </div>
          <p className="mt-4 text-sm text-muted">
            Taxminiy ball. Pilotdan keyin ball jadvali haqiqiy SAT natijalari asosida tuzatiladi.
          </p>
        </section>

        {/* Level */}
        {stats.data && (
          <section className="card flex flex-wrap items-center gap-6 p-6">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0165FE] to-[#8B5CF6] text-white">
              <Zap className="h-7 w-7" aria-hidden />
            </span>
            <div className="min-w-[220px] flex-1">
              <p className="text-lg font-bold text-ink">
                {level.number}-daraja · {level.name}
              </p>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-line">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#0165FE] to-[#8B5CF6]"
                  style={{ width: `${level.percent}%` }}
                />
              </div>
              <p className="mt-2 text-sm text-muted">
                {level.points}
                {level.nextAt ? ` / ${level.nextAt} ball` : " ball · eng yuqori daraja!"}
              </p>
            </div>
          </section>
        )}

        {/* Pacing */}
        <section>
          <h2 className="mb-6 flex items-center gap-2.5 text-xl font-bold text-ink">
            <Clock className="h-5 w-5 text-primary" aria-hidden />
            Vaqt bo&apos;yicha tahlil
          </h2>

          {data.pacing.advice && (
            <div className="mb-5 rounded-2xl border border-primary/30 bg-primary-tint p-5">
              <p className="text-sm font-bold uppercase tracking-wide text-primary">Maslahat</p>
              <p className="mt-1.5 text-base leading-relaxed text-ink">{data.pacing.advice}</p>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div className="card p-6">
              <h3 className="mb-3 text-lg font-bold text-ink">Vaqt yo&apos;qotgan savollar</h3>
              {data.pacing.slow_questions.length === 0 ? (
                <p className="text-base text-muted">Yo&apos;q. Tempingiz yaxshi.</p>
              ) : (
                <ul className="flex flex-col gap-2.5 text-base">
                  {data.pacing.slow_questions.map((q) => (
                    <li key={q.question_id} className="flex justify-between gap-3">
                      <span className="text-muted">
                        {q.section === "rw" ? "R&W" : "Math"} {q.order}-savol
                      </span>
                      <span className="font-semibold text-ink">
                        {seconds(q.time_spent_ms)}
                        <span className="font-normal text-muted"> (o&apos;rtacha {seconds(q.median_time_ms ?? 0)})</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="card p-6">
              <h3 className="mb-3 text-lg font-bold text-ink">Shoshilgan savollar</h3>
              {data.pacing.rushed_questions.length === 0 ? (
                <p className="text-base text-muted">Yo&apos;q.</p>
              ) : (
                <ul className="flex flex-col gap-2.5 text-base">
                  {data.pacing.rushed_questions.map((q) => (
                    <li key={q.question_id} className="flex justify-between gap-3">
                      <span className="text-muted">
                        {q.section === "rw" ? "R&W" : "Math"} {q.order}-savol
                      </span>
                      <span className="font-semibold text-rose-400">{seconds(q.time_spent_ms)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* Question review */}
        <section id="tahlil" className="scroll-mt-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-ink">Savollar tahlili</h2>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["all", "Hammasi", data.questions.length],
                  ["wrong", "Xatolar", wrongCount],
                  ["marked", "Belgilangan", markedCount],
                ] as const
              ).map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`focusable rounded-full px-4 py-2 text-base font-semibold transition-colors ${
                    filter === key ? "bg-primary text-on-primary" : "bg-card-hover text-muted hover:text-ink"
                  }`}
                >
                  {label} ({count})
                </button>
              ))}
            </div>
          </div>

          <ul className="flex flex-col gap-3">
            {filtered.map((q) => (
              <QuestionReview
                key={q.question_id}
                question={q}
                expanded={open === q.question_id}
                onToggle={() => setOpen(open === q.question_id ? null : q.question_id)}
              />
            ))}
            {filtered.length === 0 && (
              <li className="rounded-2xl border border-dashed border-line p-8 text-center text-base text-muted">
                Bu filtrda savol yo&apos;q.
              </li>
            )}
          </ul>
        </section>
      </main>
    </div>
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
    <li className={`rounded-2xl border bg-card ${question.correct ? "border-line" : "border-rose-500/40"}`}>
      <button onClick={onToggle} className="focusable flex w-full items-center gap-4 rounded-2xl p-4 text-left">
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            question.correct ? "bg-primary text-on-primary" : "bg-rose-500 text-white"
          }`}
        >
          {question.correct ? "✓" : "✕"}
        </span>
        <span className="min-w-0 flex-1">
          {/* Plain text here: KaTeX spans don't truncate cleanly on one line. */}
          <span className="block truncate text-base font-medium text-ink">{plainSummary(question.prompt)}</span>
          <span className="text-sm text-muted">
            {question.section === "rw" ? "R&W" : "Math"} · {question.order}-savol ·{" "}
            {seconds(question.time_spent_ms)}
            {question.marked ? " · 🔖" : ""}
          </span>
        </span>
        <span className="text-muted">{expanded ? "▴" : "▾"}</span>
      </button>

      {expanded && (
        <div className="border-t border-line p-4 text-base">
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
                        ? "bg-primary/15 text-primary"
                        : isStudent
                          ? "bg-rose-500/15 text-rose-200"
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
              <code className={question.correct ? "text-primary" : "text-rose-300"}>
                {question.student_answer || "—"}
              </code>
              {" · "}To&apos;g&apos;ri javob: <code>{question.correct_answer}</code>
            </p>
          )}

          {question.explanation_uz ? (
            <div className="rounded bg-card-hover p-3">
              <div className="mb-1 text-xs font-medium text-muted">Tushuntirish</div>
              <p className="text-ink">{question.explanation_uz}</p>
            </div>
          ) : (
            <p className="text-muted">Tushuntirish hali tayyorlanmagan.</p>
          )}
        </div>
      )}
    </li>
  );
}
