"use client";

import { useState } from "react";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { useToast } from "@/components/admin/AdminProviders";
import { ErrorBox, RowsSkeleton, inputCls } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { eduApi, errorText, type ParentPrefs } from "@/lib/educationApi";
import type { MessageKey } from "@/lib/i18n/messages";

function Switch({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`flex items-start justify-between gap-4 py-3 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <span><span className="block text-sm font-semibold text-ink">{label}</span>{hint && <span className="mt-0.5 block text-xs text-muted">{hint}</span>}</span>
      <input type="checkbox" role="switch" className="mt-1 h-5 w-5 shrink-0 accent-[rgb(var(--primary))]" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export default function ParentSettings() {
  const { t } = useLanguage();
  const toast = useToast();
  const prefs = useAsync(() => eduApi.parentPrefs(), []);
  const [error, setError] = useState<string | null>(null);
  const [botUrl, setBotUrl] = useState<string | null>(null);

  const save = async (patch: Partial<ParentPrefs>) => {
    setError(null);
    try {
      await eduApi.setParentPrefs(patch);
      toast.success(t("edu.ps.saved"));
      prefs.reload();
    } catch (e) {
      setError(errorText(e));
    }
  };
  const connect = async () => {
    setError(null);
    try {
      setBotUrl((await eduApi.telegramLinkToken()).deep_link);
    } catch (e) {
      setError(errorText(e));
    }
  };
  const p = prefs.data;
  const weekly: [ParentPrefs["weekly_report"], MessageKey][] = [["off", "edu.ps.weeklyOff"], ["weekly", "edu.ps.weeklyWeekly"], ["monthly", "edu.ps.weeklyMonthly"]];

  return (
    <div className="mx-auto w-full max-w-4xl">
      <PageHeader icon="Bell" title={t("edu.ps.title")} description={t("edu.ps.sub")} />
      <ErrorBox message={error ?? prefs.error} />
      {prefs.loading && !p ? <RowsSkeleton rows={3} /> : p && (
        <div className="space-y-5">
          <section className="card p-5">
            <h2 className="font-bold text-ink">{t("edu.ps.tg")}</h2>
            <p className="mt-1 text-xs text-muted">{t("edu.ps.tgHint")}</p>
            {p.telegram_problem && (
              <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {t("edu.ps.tgProblem")}
              </p>
            )}
            {!p.telegram_linked && (
              <div className="mt-3 rounded-xl bg-card-hover p-3 text-sm text-muted">
                <p>{t("edu.ps.tgNotLinked")}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button type="button" className="btn-primary focusable" onClick={connect}>{t("edu.ps.tgConnect")}</button>
                  {botUrl && <a href={botUrl} target="_blank" rel="noreferrer" className="btn-ghost focusable"><ExternalLink className="h-4 w-4" aria-hidden /> {t("edu.ps.tgOpen")}</a>}
                </div>
              </div>
            )}
            <div className="mt-2 divide-y divide-line">
              <Switch label={t("edu.ps.tg")} checked={p.telegram_enabled} disabled={!p.telegram_linked && !p.telegram_enabled} onChange={(v) => save({ telegram_enabled: v })} />
              <Switch label={t("edu.ps.scores")} hint={t("edu.ps.scoresHint")} checked={p.include_scores} disabled={!p.telegram_enabled} onChange={(v) => save({ include_scores: v })} />
            </div>
          </section>

          <section className="card p-5">
            <h2 className="font-bold text-ink">{t("edu.ps.categories")}</h2>
            <div className="mt-1 divide-y divide-line">
              <Switch label={t("edu.ps.exams")} checked={p.notify_exams} onChange={(v) => save({ notify_exams: v })} />
              <Switch label={t("edu.ps.results")} checked={p.notify_results} onChange={(v) => save({ notify_results: v })} />
              <Switch label={t("edu.ps.news")} checked={p.notify_announcements} onChange={(v) => save({ notify_announcements: v })} />
            </div>
          </section>

          <section className="card p-5">
            <h2 className="font-bold text-ink">{t("edu.ps.weekly")}</h2>
            <select className={`${inputCls} mt-3 max-w-xs`} aria-label={t("edu.ps.weekly")} value={p.weekly_report} onChange={(e) => save({ weekly_report: e.target.value as ParentPrefs["weekly_report"] })}>
              {weekly.map(([v, key]) => <option key={v} value={v}>{t(key)}</option>)}
            </select>
          </section>
        </div>
      )}
    </div>
  );
}
