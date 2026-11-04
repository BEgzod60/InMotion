"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { Ring } from "@/components/education/charts";
import { ErrorBox, StatCard, stagger } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi } from "@/lib/educationApi";

export default function ResultPage() {
  const { t } = useLanguage();
  const { centerId, attemptId } = useParams<{ centerId: string; attemptId: string }>();
  const { data, loading, error } = useAsync(() => eduApi.result(attemptId), [attemptId]);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <Link href={`/education/${centerId}`} className="focusable mb-4 inline-flex items-center gap-1.5 rounded text-sm text-muted hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> {t("edu.rs.back")}
      </Link>
      <ErrorBox message={error} />
      {loading && !data ? (
        <div className="skeleton h-64 w-full" />
      ) : data ? (
        <>
          <h1 className="mb-1 text-2xl font-extrabold text-ink">{data.test_title}</h1>
          <p className="mb-5 text-sm text-muted">{t("edu.rs.finished", { date: dateTime(data.submitted_at) })}</p>
          {!data.show_results || data.percentage === null ? (
            <div className="card p-6 text-center">
              <p className="font-semibold text-ink">{t("edu.rs.testDone")}</p>
              <p className="mt-1 text-sm text-muted">{t("edu.rs.centerReleases")}</p>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="card edu-rise flex flex-col items-center p-4"><Ring value={data.percentage} label={data.passed ? t("edu.rs.passed") : t("edu.rs.failed")} size={120} /></div>
                <StatCard index={1} label={t("edu.rs.correct")} value={`${data.correct_count}/${data.total_questions}`} />
                <StatCard index={2} label={t("edu.rs.time")} value={data.duration_seconds !== null ? t("edu.rs.timeFmt", { m: Math.floor(data.duration_seconds / 60), s: data.duration_seconds % 60 }) : "—"} />
              </div>
              {data.questions && (
                <div className="mt-6 space-y-3">
                  <h2 className="text-lg font-bold text-ink">{t("edu.rs.review")}</h2>
                  {data.questions.map((q, i) => (
                    <div key={q.id} className="card edu-rise p-4" style={stagger(Math.min(i, 8))}>
                      <p className="flex items-start gap-2 font-medium text-ink">
                        {q.correct ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />}
                        <span className="whitespace-pre-line">{i + 1}. {q.prompt}</span>
                      </p>
                      <p className="mt-2 text-sm text-muted">
                        {t("edu.rs.yourAnswer")} <b className="text-ink">{q.student_answer ? (q.options[q.student_answer] ?? q.student_answer) : t("edu.rs.noAnswer")}</b>
                      </p>
                      {!q.correct && (
                        <p className="text-sm text-muted">{t("edu.rs.rightAnswer")} <b className="text-ink">{q.options[q.correct_answer] ?? q.correct_answer}</b></p>
                      )}
                      {q.explanation_uz && <p className="mt-2 rounded-lg bg-card-hover p-3 text-sm text-ink">{q.explanation_uz}</p>}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
