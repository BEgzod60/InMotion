"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { HBars, Histogram, Ring, TrendLine } from "@/components/education/charts";
import { ErrorBox, stagger } from "@/components/education/ui";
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
  const { centerId } = useParams<{ centerId: string }>();
  const [days, setDays] = useState(30);
  const { data, loading, error } = useAsync(() => eduApi.analytics(centerId, days), [centerId, days]);
  const empty = data && data.trend.length === 0;

  return (
    <div>
      <PageHeader icon="BarChart3" title="Analitika" description="Natijalar, guruhlar va qiyin savollar"
        actions={<select aria-label="Davr" className="focusable rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink" value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>So&apos;nggi 7 kun</option><option value={30}>So&apos;nggi 30 kun</option><option value={90}>So&apos;nggi 90 kun</option><option value={365}>So&apos;nggi yil</option></select>} />
      <ErrorBox message={error} />
      {loading && !data ? <div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-56" />)}</div> : empty ? (
        <EmptyState icon="BarChart3" title="Hali ma'lumot yo'q" description="O'quvchilar test topshirgach, grafiklar shu yerda paydo bo'ladi." />
      ) : data && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel i={0} title="Markaz ko'rsatkichlari"><div className="flex flex-wrap items-start justify-around gap-4"><Ring value={data.center_average} label="O'rtacha natija" size={104} /><Ring value={data.completion_rate} label="Topshirilgan" size={104} /></div></Panel>
          <Panel i={1} title="Natijalar dinamikasi" className="lg:col-span-2"><TrendLine points={data.trend} /></Panel>
          <Panel i={2} title="Natijalar taqsimoti"><Histogram bars={data.distribution} /></Panel>
          <Panel i={3} title="Guruhlar o'rtachasi"><HBars rows={data.group_averages.map((g) => ({ label: g.group, value: g.average, hint: `${g.attempts} ta` }))} /></Panel>
          <Panel i={4} title="Fanlar bo'yicha"><HBars rows={data.subject_performance.map((s) => ({ label: s.subject, value: s.average, hint: `${s.attempts} ta` }))} /></Panel>
          <Panel i={5} title="Testlar o'rtachasi" className="lg:col-span-3"><HBars rows={data.test_averages.map((t) => ({ label: t.test, value: t.average, hint: `${t.attempts} ta · o'tish ${t.pass_rate}%` }))} /></Panel>
          <Panel i={6} title="Eng qiyin savollar (to'g'ri javoblar ulushi eng past)" className="lg:col-span-3">
            {data.hardest_questions.length === 0 ? <p className="text-sm text-muted">Kamida 3 ta urinish kerak.</p> : (
              <HBars rows={data.hardest_questions.map((q) => ({ label: q.prompt, value: q.correct_rate, hint: q.test }))} />
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
