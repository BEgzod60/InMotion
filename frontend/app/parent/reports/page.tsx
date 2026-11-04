"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarClock, Flame } from "lucide-react";
import { HBars } from "@/components/education/charts";
import { ErrorBox, RowsSkeleton, StatCard, stagger } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi } from "@/lib/educationApi";

/** Weekly/monthly summary per child. Every number is measured; a comparison appears only when both periods have data. */
export default function ParentReports() {
  const { t } = useLanguage();
  const [days, setDays] = useState(7);
  const { data, loading, error } = useAsync(() => eduApi.parentReports(days), [days]);

  return (
    <div className="mx-auto w-full max-w-4xl">
      <PageHeader icon="BarChart3" title={t("edu.pr.title")} description={t("edu.pr.sub")}
        actions={<select aria-label={t("edu.ay.period")} className="focusable rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[7, 14, 30].map((n) => <option key={n} value={n}>{t("edu.pr.days", { n })}</option>)}
        </select>} />
      <ErrorBox message={error} />
      {loading && !data ? <RowsSkeleton rows={2} /> : data && data.length === 0 ? (
        <EmptyState icon="BarChart3" title={t("edu.pr.noKids")} />
      ) : (
        <div className="space-y-6">
          {data?.map((r, i) => (
            <section key={r.student_id} className="card edu-rise p-5" style={stagger(i)}>
              <div className="mb-4 flex items-center gap-3">
                <Avatar name={r.name} src={r.avatar_url} className="h-11 w-11 rounded-full" />
                <div className="min-w-0 flex-1"><p className="truncate text-lg font-bold text-ink">{r.name ?? "—"}</p><p className="truncate text-xs text-muted">{r.centers.join(", ")}</p></div>
                <Link href={`/parent/children/${r.student_id}`} className="btn-ghost focusable">{t("edu.pa.open")}</Link>
              </div>
              {r.tests_completed === 0 ? <p className="rounded-xl bg-card-hover p-3 text-sm text-muted">{t("edu.pr.empty")}</p> : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <StatCard index={0} label={t("edu.pr.tests")} value={r.tests_completed} hint={r.hidden_results ? t("edu.pr.hiddenN", { n: r.hidden_results }) : undefined} />
                    <StatCard index={1} tone="green" label={t("edu.pr.avg")} value={r.average_percentage} suffix="%" hint={r.change !== null ? t("edu.pr.change", { v: `${r.change > 0 ? "+" : ""}${r.change}` }) : t("edu.pr.noCompare")} />
                  </div>
                  <p className="mt-3 flex items-center gap-2 text-sm text-ink"><Flame className="h-4 w-4 text-primary" aria-hidden /> {t("edu.pr.consistency", { n: r.active_days })}</p>
                  {r.by_subject.length > 0 && (
                    <div className="mt-4">
                      <h3 className="mb-2 text-sm font-bold text-ink">{t("edu.pr.subjects")}</h3>
                      <HBars rows={r.by_subject.map((s) => ({ label: s.subject, value: s.average, hint: t("edu.ay.nAttempts", { n: s.tests }) }))} />
                    </div>
                  )}
                  {r.needs_attention.length > 0 && (
                    <p className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      <span><b>{t("edu.pr.attention", { list: r.needs_attention.join(", ") })}</b><br />{t("edu.pr.attentionNote")}</span>
                    </p>
                  )}
                </>
              )}
              {r.upcoming_exams > 0 && <p className="mt-3 flex items-center gap-2 text-sm text-muted"><CalendarClock className="h-4 w-4 text-primary" aria-hidden /> {t("edu.pr.upcomingN", { n: r.upcoming_exams })}</p>}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
