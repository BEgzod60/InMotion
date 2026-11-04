"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Download } from "lucide-react";
import { useCenter } from "@/components/education/CenterContext";
import { ErrorBox, Pager, RowsSkeleton, StatCard, inputCls } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateTime, eduApi } from "@/lib/educationApi";

const PAGE = 20;
const mmss = (s: number | null) => (s === null ? "—" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

export default function ResultsPage() {
  const { t } = useLanguage();
  const { centerId } = useParams<{ centerId: string }>();
  useCenter();
  const [f, setF] = useState({ group_id: "", test_id: "", date_from: "", date_to: "" });
  const [offset, setOffset] = useState(0);
  const groups = useAsync(() => eduApi.groups(centerId), [centerId]);
  const tests = useAsync(() => eduApi.tests(centerId, { status: "published", limit: 100 }), [centerId]);
  const { data, loading, error } = useAsync(
    () => eduApi.results(centerId, {
      group_id: f.group_id || undefined, test_id: f.test_id || undefined,
      date_from: f.date_from ? new Date(f.date_from).toISOString() : undefined,
      date_to: f.date_to ? new Date(`${f.date_to}T23:59:59`).toISOString() : undefined,
      limit: PAGE, offset,
    }),
    [centerId, f.group_id, f.test_id, f.date_from, f.date_to, offset],
  );
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => { setOffset(0); setF({ ...f, [k]: e.target.value }); };
  const s = data?.summary;
  const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${v}%`);

  return (
    <div>
      <PageHeader icon="TrendingUp" title={t("edu.nav.results")} description={t("edu.re.sub")}
        actions={<div className="flex gap-2">{(["xlsx", "pdf"] as const).map((fmt) => (
          <a key={fmt} className="btn-ghost focusable" download href={eduApi.exportUrl(centerId, fmt, { group_id: f.group_id || undefined, test_id: f.test_id || undefined, date_from: f.date_from ? new Date(f.date_from).toISOString() : undefined, date_to: f.date_to ? new Date(`${f.date_to}T23:59:59`).toISOString() : undefined })}>
            <Download className="h-4 w-4" /> {fmt === "xlsx" ? "Excel" : "PDF"}
          </a>))}</div>} />
      <ErrorBox message={error} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <select className={inputCls} aria-label={t("edu.re.group")} value={f.group_id} onChange={set("group_id")}><option value="">{t("edu.re.allGroups")}</option>{groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        <select className={inputCls} aria-label={t("edu.re.cTest")} value={f.test_id} onChange={set("test_id")}><option value="">{t("edu.re.allTests")}</option>{tests.data?.items.map((it) => <option key={it.id} value={it.id}>{it.title}</option>)}</select>
        <input type="date" className={inputCls} aria-label={t("edu.re.from")} value={f.date_from} onChange={set("date_from")} />
        <input type="date" className={inputCls} aria-label={t("edu.re.to")} value={f.date_to} onChange={set("date_to")} />
      </div>

      {s && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard index={0} label={t("edu.re.attempts")} value={s.attempts} />
          <StatCard index={1} label={t("edu.db.avg")} value={pct(s.average_percentage)} hint={t("edu.re.hint", { hi: pct(s.highest), lo: pct(s.lowest) })} />
          <StatCard index={2} label={t("edu.re.passRate")} value={pct(s.pass_rate)} />
          <div className="card flex flex-col justify-center p-5" aria-label={t("edu.re.chartAria")}>
            <p className="mb-2 text-sm text-muted">{t("edu.re.range")}</p>
            <div className="relative h-3 rounded-full bg-card-hover">
              {s.lowest !== null && s.highest !== null && <div className="absolute h-3 rounded-full bg-primary/40" style={{ left: `${s.lowest}%`, width: `${Math.max(2, s.highest - s.lowest)}%` }} />}
              {s.average_percentage !== null && <div className="absolute top-[-3px] h-[18px] w-1 rounded bg-primary" style={{ left: `${s.average_percentage}%` }} />}
            </div>
          </div>
        </div>
      )}

      {loading && !data ? <RowsSkeleton /> : data && data.items.length === 0 ? (
        <EmptyState icon="TrendingUp" title={t("edu.re.none")} description={t("edu.re.noneHint")} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-4 py-3">{t("edu.xb.colStudent")}</th><th className="px-4 py-3">{t("edu.xb.colGroup")}</th><th className="px-4 py-3">{t("edu.re.cTest")}</th><th className="px-4 py-3">{t("edu.xb.colResult")}</th><th className="px-4 py-3">{t("edu.re.cCorrect")}</th><th className="px-4 py-3">{t("edu.re.cTime")}</th><th className="px-4 py-3">{t("edu.re.cSubmitted")}</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data?.items.map((r) => (
                <tr key={r.attempt_id}>
                  <td className="px-4 py-3 font-medium text-ink">{r.student_name ?? t("edu.unnamed")}</td>
                  <td className="px-4 py-3 text-muted">{r.groups.join(", ") || "—"}</td>
                  <td className="px-4 py-3 text-ink">{r.test_title}</td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${r.passed ? "tint-green" : "tint-pink"}`}>{r.percentage}%</span></td>
                  <td className="px-4 py-3 text-muted">{r.correct} / {r.incorrect}</td>
                  <td className="px-4 py-3 text-muted">{mmss(r.duration_seconds)}</td>
                  <td className="px-4 py-3 text-muted">{dateTime(r.submitted_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager total={data.total} limit={PAGE} offset={offset} onChange={setOffset} />}
    </div>
  );
}
