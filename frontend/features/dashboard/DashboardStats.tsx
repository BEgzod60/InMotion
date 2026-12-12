"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { BarChart3, CheckCircle2, HelpCircle, Target, Trophy } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { Reveal } from "@/components/ui/Reveal";
import type { DashboardStats } from "@/types/catalog";

/**
 * Personal numbers from /me/stats, counted up like the landing strip.
 * `compact` keeps the three that matter at a glance; the profile shows all.
 */
export function DashboardStatsStrip({
  stats,
  loading,
  compact = false,
  stacked = false,
}: {
  stats: DashboardStats | null;
  loading: boolean;
  compact?: boolean;
  /** Vertical list that fills a side column next to another block (lg+). */
  stacked?: boolean;
}) {
  const { t, tx } = useLanguage();
  // "SAT · InMotion Demo Mock #1" — where the best score was earned.
  const bestWhere = [tx(stats?.best_score_category), stats?.best_score_test].filter(Boolean).join(" · ");

  const all = [
    { key: "done", icon: CheckCircle2, label: t("st.done"), value: stats?.completed_exams ?? null },
    { key: "avg", icon: BarChart3, label: t("st.avg"), value: stats?.average_score ?? null },
    {
      key: "best",
      icon: Trophy,
      label: t("st.best"),
      value: stats?.best_score ?? null,
      hint: bestWhere || undefined,
    },
    { key: "acc", icon: Target, label: t("st.acc"), value: stats?.accuracy_percent ?? null, suffix: "%" },
    { key: "q", icon: HelpCircle, label: t("st.q"), value: stats?.questions_answered ?? null },
  ];
  const items = compact ? all.filter((i) => ["done", "avg", "best"].includes(i.key)) : all;

  return (
    <dl
      className={`grid gap-2 rounded-2xl bg-primary-tint p-2.5 sm:gap-6 sm:rounded-3xl sm:px-6 sm:py-7 lg:px-8 ${
        stacked
          ? "h-full grid-cols-3 lg:grid-cols-1 lg:content-between lg:gap-5 lg:p-6"
          : compact
            ? "grid-cols-3 lg:grid-cols-3"
            : "grid-cols-2 sm:grid-cols-2 lg:grid-cols-5"
      }`}
    >
      {items.map(({ icon: IconComponent, label, value, suffix, hint }, index) => (
        <Reveal key={label} delay={index * 80} className="flex flex-col gap-1.5 rounded-xl bg-card/60 p-2.5 sm:flex-row sm:items-center sm:gap-4 sm:bg-transparent sm:p-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-card text-primary sm:h-12 sm:w-12 sm:rounded-2xl">
            <IconComponent className="h-4 w-4 sm:h-6 sm:w-6" aria-hidden />
          </span>
          <div className="min-w-0">
            <dt className="text-[11px] font-medium leading-tight text-muted sm:text-base">{label}</dt>
            <dd className="text-xl font-bold tracking-tight text-ink sm:text-3xl">
              {!loading && value === null ? (
                "—"
              ) : (
                <CountUp value={value ?? 0} ready={!loading} suffix={suffix} />
              )}
            </dd>
            {hint && value !== null && (
              <dd className="mt-0.5 hidden truncate text-sm font-medium text-primary sm:block" title={hint}>
                {hint}
              </dd>
            )}
          </div>
        </Reveal>
      ))}
    </dl>
  );
}
