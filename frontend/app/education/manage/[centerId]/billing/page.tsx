"use client";

import { useParams } from "next/navigation";
import { AlertTriangle, Check, Lock } from "lucide-react";
import { useCenter } from "@/components/education/CenterContext";
import { ErrorBox, RowsSkeleton, StatCard } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAsync } from "@/lib/hooks/useAsync";
import { dateOnly, eduApi, isManager } from "@/lib/educationApi";
import { FEATURE_KEY, FEATURE_LIST } from "@/components/education/features";
import type { MessageKey } from "@/lib/i18n/messages";

const STATUS_KEY: Record<string, MessageKey> = {
  legacy: "edu.bl.s.legacy", trial: "edu.bl.s.trial", active: "edu.bl.s.active", past_due: "edu.bl.s.past_due", expired: "edu.bl.s.expired",
};
const STATUS_TONE: Record<string, string> = { legacy: "tint-blue", trial: "tint-violet", active: "tint-green", past_due: "tint-amber", expired: "tint-pink" };

/** Plan, usage against the limits and what the plan includes. Owner and center admin only. */
export default function BillingPage() {
  const { t } = useLanguage();
  const { centerId } = useParams<{ centerId: string }>();
  const center = useCenter();
  const { data, loading, error } = useAsync(() => eduApi.billing(centerId), [centerId]);

  if (!isManager(center.my_role)) return <ErrorBox message={t("edu.set.ownerOnly")} />;
  const usage = (used: number, max: number | null) => (max === null ? t("edu.bl.noLimit", { used }) : t("edu.bl.of", { used, max }));

  return (
    <div className="max-w-3xl">
      <PageHeader icon="Award" title={t("edu.bl.title")} description={t("edu.bl.sub")} />
      <ErrorBox message={error} />
      {loading && !data ? <RowsSkeleton rows={3} /> : data && (
        <>
          {!data.writable && (
            <p role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {t("edu.bl.readOnly")}
            </p>
          )}
          {data.over_limit && (
            <p role="note" className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {t("edu.bl.overLimit")}
            </p>
          )}
          <section className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <p className="text-sm text-muted">{t("edu.bl.plan")}</p>
              <p className="text-2xl font-extrabold text-ink">{data.plan_name ?? t("edu.bl.legacy")}</p>
              {data.current_period_end && <p className="mt-1 text-sm text-muted">{t("edu.bl.until")}: {dateOnly(data.current_period_end)}</p>}
              {data.grace_until && data.status === "past_due" && <p className="text-sm text-amber-700 dark:text-amber-300">{t("edu.bl.graceUntil", { date: dateOnly(data.grace_until) })}</p>}
            </div>
            <span className={`rounded-full px-3 py-1 text-sm font-bold ${STATUS_TONE[data.status]}`}>{t(STATUS_KEY[data.status])}</span>
          </section>
          <div className="mb-4 grid gap-4 sm:grid-cols-2">
            <StatCard index={0} label={t("edu.bl.students")} value={usage(data.students, data.max_students)} />
            <StatCard index={1} tone="violet" label={t("edu.bl.staff")} value={usage(data.staff, data.max_staff)} />
          </div>
          <section className="card p-5">
            <h2 className="mb-3 font-bold text-ink">{t("edu.bl.features")}</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {FEATURE_LIST.map((f) => {
                const on = data.features.includes(f);
                return (
                  <li key={f} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${on ? "tint-green" : "bg-card-hover text-muted"}`}>
                    {on ? <Check className="h-4 w-4" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}
                    <span className="font-medium">{t(FEATURE_KEY[f])}</span>
                    <span className="ml-auto text-xs">{on ? t("edu.bl.included") : t("edu.bl.notIncluded")}</span>
                  </li>
                );
              })}
            </ul>
          </section>
          <p className="mt-4 text-sm text-muted">{t("edu.bl.contact")}</p>
        </>
      )}
    </div>
  );
}
