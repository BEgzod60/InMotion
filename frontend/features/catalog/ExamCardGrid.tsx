"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ClipboardList, Clock, FileQuestion, Users } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { api, ApiError } from "@/lib/studentApi";
import type { ExamCard } from "@/types/catalog";

const LEVEL_LABEL: Record<string, string> = {
  easy: "Oson",
  medium: "O'rta",
  hard: "Qiyin",
};

const LEVEL_DOT: Record<string, string> = {
  easy: "bg-[#0E9F6E]",
  medium: "bg-[#F5B731]",
  hard: "bg-[#E0398B]",
};

// Chip colour per direction, picked from the name so a direction keeps the
// same colour everywhere without a lookup table.
const TINTS = ["tint-blue", "tint-violet", "tint-green", "tint-amber", "tint-pink"];
function tintFor(name: string | null): string {
  const key = name ?? "";
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return TINTS[hash % TINTS.length];
}

/**
 * Columns for `count` cards, at most `max`: prefers a count that divides
 * evenly (4 cards -> 2x2, 6 -> 3x2) and otherwise uses `max` columns, where
 * the last card stretches over the leftover cells.
 */
function fitColumns(count: number, max: number): number {
  if (count <= 1) return 1;
  for (let cols = Math.min(max, count); cols >= 2; cols--) {
    if (count % cols === 0) return cols;
  }
  return Math.min(max, count);
}

const fillSpan = (count: number, cols: number) => (cols - (count % cols)) % cols + 1;

export function ExamCardGrid({
  exams,
  loading,
  emptyTitle = "Nashr qilingan test yo'q",
  emptyDescription = "Admin panelda testni 'published' holatiga o'tkazing.",
}: {
  exams: ExamCard[];
  loading: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const router = useRouter();
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const colsMd = fitColumns(exams.length, 2);
  const colsXl = fitColumns(exams.length, 3);

  async function start(examId: string) {
    setStarting(examId);
    setError(null);
    try {
      const state = await api<{ attempt: { id: string } }>(`/tests/${examId}/attempts`, {
        method: "POST",
      });
      router.push(`/exam/${state.attempt.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Testni boshlab bo'lmadi");
      setStarting(null);
    }
  }

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-[180px] w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  return (
    <>
      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-base text-rose-400">
          {error}
        </p>
      )}
      <div
        className={`${rail ? "rail " : ""}fit-grid grid gap-3 md:gap-6`}
        style={{ "--cols-md": colsMd, "--cols-xl": colsXl } as React.CSSProperties}
      >
        {exams.map((exam, index) => (
          <article
            key={exam.id}
            style={
              index === exams.length - 1
                ? ({
                    "--span-3": fillSpan(exams.length, colsMd),
                    "--span-lg": fillSpan(exams.length, colsMd),
                    "--span-xl": fillSpan(exams.length, colsXl),
                  } as React.CSSProperties)
                : undefined
            }
            className={`${index === exams.length - 1 ? "last-fill " : ""}card flex flex-col p-4 transition-all sm:p-6 duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-card`}
          >
            <div className="flex items-start gap-4">
              <span
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${tintFor(exam.category_name)}`}
              >
                <ClipboardList className="h-7 w-7" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-bold leading-snug text-ink">{exam.name}</h3>
                <p className="mt-0.5 text-sm text-muted">
                  {exam.category_name ?? "Umumiy"}
                  {exam.language_name ? ` · ${exam.language_name}` : ""}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${
                  exam.price_type === "free" ? "tint-green" : "tint-amber"
                }`}
              >
                {exam.price_type === "free" ? "Bepul" : "Pullik"}
              </span>
            </div>

            {exam.description && (
              <p className="mt-4 line-clamp-2 text-base leading-relaxed text-muted">{exam.description}</p>
            )}

            <dl className="mt-5 flex flex-wrap gap-x-5 gap-y-2.5 text-base text-ink">
              <div className="flex items-center gap-2">
                <Clock className="h-[18px] w-[18px] text-muted" aria-hidden />
                <dt className="sr-only">Davomiyligi</dt>
                <dd>{exam.duration_minutes} daqiqa</dd>
              </div>
              <div className="flex items-center gap-2">
                <FileQuestion className="h-[18px] w-[18px] text-muted" aria-hidden />
                <dt className="sr-only">Savollar soni</dt>
                <dd>{exam.question_count} savol</dd>
              </div>
              <div className="flex items-center gap-2">
                <span className={`h-3 w-3 rounded-full ${LEVEL_DOT[exam.level] ?? "bg-line"}`} aria-hidden />
                <dt className="sr-only">Daraja</dt>
                <dd>{LEVEL_LABEL[exam.level] ?? exam.level}</dd>
              </div>
            </dl>

            {exam.attempts_count > 0 && (
              <p className="mt-4 flex items-center gap-2 text-sm text-muted">
                <Users className="h-4 w-4" aria-hidden />
                {exam.attempts_count} marta ishlangan
              </p>
            )}

            <button
              type="button"
              onClick={() => start(exam.id)}
              disabled={starting === exam.id}
              className="btn-primary focusable group mt-6 h-12 w-full text-base"
            >
              {starting === exam.id ? (
                "Boshlanmoqda..."
              ) : (
                <>
                  Boshlash
                  <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </>
              )}
            </button>
          </article>
        ))}

        {exams.length === 0 && (
          <EmptyState icon="ClipboardList" title={emptyTitle} description={emptyDescription} />
        )}
      </div>
    </>
  );
}
