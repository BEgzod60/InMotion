"use client";

import { useEffect, useState } from "react";
import { AlertCircle, AlertTriangle, ArrowLeft, Bookmark, CheckCircle2, ChevronRight, HelpCircle, Send } from "lucide-react";
import { QuestionOut } from "@/lib/studentApi";
import { LocalAnswer } from "@/lib/useExam";

type FilterMode = "all" | "unanswered" | "marked";

export function CheckYourWork({
  questions,
  answers,
  sectionLabel,
  submitting,
  onJump,
  onSubmit,
}: {
  questions: QuestionOut[];
  answers: Record<string, LocalAnswer>;
  sectionLabel: string;
  submitting: boolean;
  onJump: (index: number) => void;
  onSubmit: () => void;
}) {
  const [filter, setFilter] = useState<FilterMode>("all");
  const [confirming, setConfirming] = useState(false);

  const answered = questions.filter((q) => Boolean(answers[q.id]?.value));
  const unanswered = questions.filter((q) => !answers[q.id]?.value);
  const marked = questions.filter((q) => Boolean(answers[q.id]?.marked));
  const progressPercent = questions.length ? Math.round((answered.length / questions.length) * 100) : 0;

  useEffect(() => {
    if (!confirming) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !submitting && setConfirming(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirming, submitting]);

  return (
    <div className="mx-auto flex h-full max-w-4xl flex-col overflow-y-auto p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              Natijalarni tekshirish (Check Your Work)
            </h1>
            <p className="mt-1 text-sm text-muted">
              {sectionLabel} — modulni topshirishdan oldin har bir javobni tekshiring.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onJump(0)}
            className="flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-card-hover"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Savollarga qaytish</span>
          </button>
        </div>
      </div>

      {/* 3 Metric Cards */}
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {/* Answered */}
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 transition-all hover:border-emerald-500/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
              Javob berilgan
            </span>
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-300">
            {answered.length}{" "}
            <span className="text-sm font-semibold opacity-70">/ {questions.length}</span>
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-emerald-500/20">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Unanswered */}
        <div
          onClick={() => setFilter("unanswered")}
          className={`cursor-pointer rounded-2xl border p-4 transition-all ${
            unanswered.length > 0
              ? "border-rose-500/40 bg-rose-500/10 hover:border-rose-500"
              : "border-line bg-card hover:bg-card-hover"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-500 dark:text-rose-400 uppercase tracking-wider">
              Javobsiz qolgan
            </span>
            <AlertCircle className="h-5 w-5 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-rose-600 dark:text-rose-400">
            {unanswered.length}{" "}
            <span className="text-xs font-medium opacity-80">
              {unanswered.length > 0 ? "ta savol" : "Barchasiga javob berildi!"}
            </span>
          </p>
          <span className="mt-2 inline-block text-[11px] font-semibold text-rose-500 underline">
            Filtrlab ko&apos;rish
          </span>
        </div>

        {/* Marked */}
        <div
          onClick={() => setFilter("marked")}
          className="cursor-pointer rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 transition-all hover:border-amber-400"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-500 uppercase tracking-wider">
              Belgilangan savollar
            </span>
            <Bookmark className="h-5 w-5 fill-amber-400 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-500">
            {marked.length}{" "}
            <span className="text-xs font-medium opacity-80">ta belgilangan</span>
          </p>
          <span className="mt-2 inline-block text-[11px] font-semibold text-amber-500 underline">
            Filtrlab ko&apos;rish
          </span>
        </div>
      </div>

      {/* Filter row */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex gap-1.5 rounded-xl bg-card p-1 text-xs">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-lg px-3 py-1.5 font-bold transition-all ${
              filter === "all" ? "bg-primary text-on-primary shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            Barchasi ({questions.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("unanswered")}
            className={`rounded-lg px-3 py-1.5 font-bold transition-all ${
              filter === "unanswered" ? "bg-primary text-on-primary shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            Faqat javobsizlar ({unanswered.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("marked")}
            className={`rounded-lg px-3 py-1.5 font-bold transition-all ${
              filter === "marked" ? "bg-primary text-on-primary shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            Belgilanganlar ({marked.length})
          </button>
        </div>

        <p className="text-xs text-muted">
          Istalgan savol ustiga bosib, unga bevosita qaytishingiz mumkin
        </p>
      </div>

      {/* Questions Grid */}
      <div className="mb-8 grid grid-cols-5 gap-2.5 sm:grid-cols-8 md:grid-cols-10">
        {questions.map((q, i) => {
          const a = answers[q.id];
          const hasAnswer = Boolean(a?.value);
          const isMarked = Boolean(a?.marked);

          const isDimmed =
            (filter === "unanswered" && hasAnswer) ||
            (filter === "marked" && !isMarked);

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onJump(i)}
              className={`focusable group relative flex h-14 flex-col items-center justify-center rounded-2xl border text-sm font-bold transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-95 ${
                hasAnswer
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : "border-2 border-dashed border-rose-400/80 bg-rose-500/5 text-rose-500"
              } ${isDimmed ? "opacity-20" : "opacity-100"}`}
            >
              <span className="text-base font-extrabold">{i + 1}</span>
              {hasAnswer ? (
                <span className="text-[10px] font-semibold opacity-75">{a.value}</span>
              ) : (
                <span className="text-[9px] font-semibold text-rose-500">Bo&apos;sh</span>
              )}
              {isMarked && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-amber-950 shadow-sm">
                  <Bookmark className="h-2.5 w-2.5 fill-current" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom Submit Action */}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
        <button
          type="button"
          onClick={() => onJump(0)}
          className="rounded-xl border border-line bg-card px-5 py-3 font-semibold text-ink transition hover:bg-card-hover"
        >
          Savollarga qaytish
        </button>

        <button
          type="button"
          onClick={() => setConfirming(true)}
          disabled={submitting}
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-primary to-sky px-7 py-3 font-bold text-on-primary shadow-lg shadow-primary/25 transition-all hover:brightness-110 active:scale-95 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span>{submitting ? "Topshirilmoqda..." : "Modulni topshirish"}</span>
        </button>
      </div>

      {/* Final confirmation modal */}
      {confirming && (
        <div
          className="edu-fade fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={() => !submitting && setConfirming(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="finish-title"
            onMouseDown={(e) => e.stopPropagation()}
            className="edu-pop w-full max-w-md rounded-2xl border border-line bg-card p-6 shadow-2xl"
          >
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-500">
                <AlertTriangle className="h-6 w-6" aria-hidden />
              </span>
              <div>
                <h2 id="finish-title" className="text-lg font-bold text-ink">
                  Modulni yakunlamoqchimisiz?
                </h2>
                <div className="mt-2 space-y-1.5 text-sm text-muted">
                  {unanswered.length > 0 ? (
                    <p className="font-semibold text-rose-500">
                      ⚠️ Diqqat: {unanswered.length} ta savolga javob bermadingiz!
                    </p>
                  ) : (
                    <p className="font-semibold text-emerald-500">
                      ✓ Barcha savollarga to&apos;liq javob berdingiz.
                    </p>
                  )}
                  <p>
                    Topshirgandan so&apos;ng ushbu modul savollariga qaytib bo&apos;lmaydi.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirming(false)}
                className="rounded-xl border border-line bg-card px-5 py-2.5 font-semibold text-ink transition hover:bg-card-hover disabled:opacity-50"
              >
                Qaytish va tekshirish
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={onSubmit}
                className="rounded-xl bg-primary px-5 py-2.5 font-bold text-on-primary transition hover:bg-primary-soft disabled:opacity-50"
              >
                {submitting ? "Topshirilmoqda..." : "Ha, topshirish"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
