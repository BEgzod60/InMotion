"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CalendarClock, CheckCircle2, Clock, Lock, ShieldCheck, XCircle } from "lucide-react";
import { TrendLine } from "@/components/education/charts";
import { relationLabel } from "@/components/education/guardian";
import { CenterLogo, ErrorBox, RowsSkeleton, StatCard, stagger } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { Avatar } from "@/components/ui/Avatar";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi } from "@/lib/educationApi";

/** Read-only progress report. The API already limits it to released center results and the schedule. */
export default function ChildPage() {
  const { t } = useLanguage();
  const { studentId } = useParams<{ studentId: string }>();
  const { data, loading, error } = useAsync(() => eduApi.child(studentId), [studentId]);

  return (
    <div className="mx-auto w-full max-w-4xl">
      <Link href="/parent" className="focusable mb-4 inline-flex items-center gap-1.5 rounded text-sm text-muted hover:text-primary"><ArrowLeft className="h-4 w-4" /> {t("edu.pa.back")}</Link>
      {error ? <ErrorBox message={t("edu.pa.notFound")} /> : loading && !data ? <RowsSkeleton rows={3} /> : data && (
        <>
          <header className="edu-hero edu-rise mb-6 flex flex-wrap items-center gap-4 rounded-3xl p-5 text-white sm:p-6">
            <Avatar name={data.name} src={data.avatar_url} className="h-16 w-16 rounded-full ring-2 ring-white/40" />
            <div className="relative z-10 min-w-0">
              <h1 className="truncate text-2xl font-extrabold tracking-tight">{data.name ?? "—"}</h1>
              <p className="text-sm text-white/75">{relationLabel(t, data.relationship)}</p>
              {data.centers.length > 0 && (
                <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-white/80">
                  <span className="font-semibold uppercase tracking-wide">{t("edu.pa.centers")}:</span>
                  {data.centers.map((c) => <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1"><CenterLogo src={c.logo_url} name={c.name} size={16} />{c.name}</span>)}
                </p>
              )}
            </div>
          </header>

          <div className="grid gap-4 sm:grid-cols-2">
            <StatCard index={0} label={t("edu.pa.completed")} value={data.tests_completed} />
            <StatCard index={1} tone="green" label={t("edu.pa.average")} value={data.average_percentage} suffix="%" />
          </div>

          <section className="card edu-rise mt-6 p-5" style={stagger(2)}>
            <h2 className="mb-3 flex items-center gap-2 font-bold text-ink"><CalendarClock className="h-5 w-5 text-primary" aria-hidden /> {t("edu.pa.upcoming")}</h2>
            {data.upcoming.length === 0 ? <p className="text-sm text-muted">{t("edu.pa.noUpcoming")}</p> : (
              <ul className="divide-y divide-line">
                {data.upcoming.map((e, i) => (
                  <li key={i} className="py-2.5">
                    <p className="font-semibold text-ink">{e.title}</p>
                    <p className="flex items-center gap-1.5 text-sm text-muted"><Clock className="h-3.5 w-3.5" aria-hidden /> {t("edu.pa.examLine", { center: e.center_name, date: dateTime(e.start_at), minutes: e.duration_minutes })}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {data.trend.length > 0 && (
            <section className="card edu-rise mt-6 p-5" style={stagger(3)}>
              <h2 className="mb-3 font-bold text-ink">{t("edu.pa.trend")}</h2>
              <TrendLine points={data.trend} />
            </section>
          )}

          <section className="mt-6">
            <h2 className="mb-3 text-lg font-bold text-ink">{t("edu.pa.results")}</h2>
            {data.results.length === 0 ? <p className="rounded-xl bg-card-hover p-4 text-sm text-muted">{t("edu.pa.noResults")}</p> : (
              <div className="card divide-y divide-line">
                {data.results.map((r, i) => (
                  <div key={i} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink">{r.test_title}</span>
                      <span className="block text-xs text-muted">{r.center_name}{r.subject ? ` · ${r.subject}` : ""}{r.submitted_at ? ` · ${dateTime(r.submitted_at)}` : ""}</span>
                    </span>
                    {r.released ? (
                      <span className="flex items-center gap-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${r.passed ? "tint-green" : "tint-pink"}`}>{r.percentage}%</span>
                        <span className="flex items-center gap-1 text-xs text-muted">{r.passed ? <CheckCircle2 className="h-4 w-4 text-green-600" aria-hidden /> : <XCircle className="h-4 w-4 text-red-500" aria-hidden />}{r.passed ? t("edu.pa.passed") : t("edu.pa.failed")}</span>
                      </span>
                    ) : <span className="flex items-center gap-1.5 text-xs text-muted"><Lock className="h-3.5 w-3.5" aria-hidden /> {t("edu.pa.hidden")}</span>}
                  </div>
                ))}
              </div>
            )}
          </section>
          <p className="mt-6 flex items-start gap-2 text-xs text-muted"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-green-600" aria-hidden /> {t("edu.pa.privacy")}</p>
        </>
      )}
    </div>
  );
}
