"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { HBars, Histogram, Ring, TrendLine } from "@/components/education/charts";
import { ErrorBox, stagger } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi } from "@/lib/educationApi";

function Panel({ title, i, children, className = "" }: { title: string; i: number; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card edu-rise p-5 ${className}`} style={stagger(i)}>
      <h2 className="mb-4 font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export default function AnalyticsPage() {
  const { t } = useLanguage();
  const { centerId } = useParams<{ centerId: string }>();
  const [days, setDays] = useState(30);
  const { data, loading, error } = useAsync(() => eduApi.analytics(centerId, days), [centerId, days]);
  const empty = data && data.trend.length === 0;

  return (
    <div>
      <PageHeader icon="BarChart3" title={t("edu.nav.analytics")} description={t("edu.ay.sub")}
        actions={<select aria-label={t("edu.ay.period")} className="focusable rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink" value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>{t("edu.ay.d7")}</option><option value={30}>{t("edu.ay.d30")}</option><option value={90}>{t("edu.ay.d90")}</option><option value={365}>{t("edu.ay.d365")}</option></select>} />
      <ErrorBox message={error} />
      {loading && !data ? <div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-56" />)}</div> : empty ? (
        <EmptyState icon="BarChart3" title={t("edu.ay.none")} description={t("edu.ay.noneHint")} />
      ) : data && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel i={0} title={t("edu.ay.center")}><div className="flex flex-wrap items-start justify-around gap-4"><Ring value={data.center_average} label={t("edu.db.avg")} size={104} /><Ring value={data.completion_rate} label={t("edu.ay.completed")} size={104} /></div></Panel>
          <Panel i={1} title={t("edu.ay.trend")} className="lg:col-span-2"><TrendLine points={data.trend} /></Panel>
          <Panel i={2} title={t("edu.ay.dist")}><Histogram bars={data.distribution} /></Panel>
          <Panel i={3} title={t("edu.ay.groups")}><HBars rows={data.group_averages.map((g) => ({ label: g.group, value: g.average, hint: t("edu.ay.nAttempts", { n: g.attempts }) }))} /></Panel>
          <Panel i={4} title={t("edu.ay.subjects")}><HBars rows={data.subject_performance.map((s) => ({ label: s.subject, value: s.average, hint: t("edu.ay.nAttempts", { n: s.attempts }) }))} /></Panel>
          <Panel i={5} title={t("edu.ay.tests")} className="lg:col-span-3"><HBars rows={data.test_averages.map((ta) => ({ label: ta.test, value: ta.average, hint: t("edu.ay.testHint", { n: ta.attempts, p: ta.pass_rate }) }))} /></Panel>
          <Panel i={6} title={t("edu.ay.hardest")} className="lg:col-span-3">
            {data.hardest_questions.length === 0 ? <p className="text-sm text-muted">{t("edu.ay.need3")}</p> : (
              <HBars rows={data.hardest_questions.map((q) => ({ label: q.prompt, value: q.correct_rate, hint: q.test }))} />
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
