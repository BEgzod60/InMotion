"use client";

import Link from "next/link";
import { Play } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import type { ContinueOut } from "@/types/catalog";

export function ContinueLearning({
  data,
  loading,
}: {
  data: ContinueOut | null;
  loading: boolean;
}) {
  const exams = data?.exams ?? [];
  const isEmpty = !loading && exams.length === 0;

  return (
    <section className="flex flex-col">
      <SectionHeader icon="Flame" title="Davom eting" href="/app/results" />

      <div
        className={`rail grid flex-1 gap-4 ${
          // One card must use the full width on phones, not the 82% rail slot
          // that leaves an empty strip on the right.
          exams.length > 1 ? "md:grid-cols-2" : "[&>*]:!flex-[0_0_100%]"
        }`}
      >
        {loading &&
          Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-[132px] w-full rounded-2xl" />
          ))}

        {exams.map((exam) => {
          const percent = exam.total ? (exam.answered / exam.total) * 100 : 0;
          return (
            <article key={exam.attempt_id} className="card-interactive flex flex-col justify-between p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-card-hover text-primary">
                  <Play className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-base font-semibold text-ink sm:text-lg">{exam.test_name}</h3>
                  <p className="text-sm text-muted">
                    {exam.awaiting_break ? "Tanaffusda" : "Sessiya saqlangan"} ·{" "}
                    {new Date(exam.started_at).toLocaleDateString("uz-UZ", {
                      day: "numeric",
                      month: "short",
                    })}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex justify-between text-sm text-muted">
                  <span>
                    {exam.answered} / {exam.total} savol
                  </span>
                  <span className="font-semibold text-primary">{Math.round(percent)}%</span>
                </div>
                <ProgressBar value={percent} label={`${exam.test_name} progress`} />
              </div>

              <Link
                href={`/exam/${exam.attempt_id}`}
                className="btn-primary focusable mt-3 w-full sm:mt-4"
              >
                Davom ettirish
              </Link>
            </article>
          );
        })}


        {isEmpty && (
          <EmptyState
            icon="Flame"
            title="Hali boshlangan test yo'q"
            description="Birinchi testni boshlang. Tugatmasangiz, u shu yerda saqlanadi."
            action={
              <Link href="/app/tests" className="btn-primary focusable mt-2 h-12 px-6 text-base">
                Testni boshlash
              </Link>
            }
          />
        )}
      </div>
    </section>
  );
}
