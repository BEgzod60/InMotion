"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { Award, CheckCircle2, FileText, HelpCircle, Star, Users } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { Reveal } from "@/components/ui/Reveal";
import type { PlatformStats } from "@/types/catalog";

/** Headline numbers, counted from the database by GET /catalog/stats. */
export function StatsStrip({ stats, loading }: { stats: PlatformStats | null; loading: boolean }) {
  const { t } = useLanguage();
  const items = [
    { icon: Users, label: t("stats.students"), value: stats?.active_students ?? 0 },
    { icon: FileText, label: t("stats.tests"), value: stats?.tests ?? 0 },
    { icon: HelpCircle, label: t("stats.questions"), value: stats?.questions ?? 0 },
    { icon: CheckCircle2, label: t("stats.attempts"), value: stats?.completed_attempts ?? 0 },
    {
      icon: Star,
      label: t("stats.satisfaction"),
      value: stats?.satisfaction_percent ?? 0,
      suffix: "%",
      // No reviews yet is "unknown", not 0%.
      unknown: !loading && stats?.satisfaction_percent == null,
    },
  ];

  return (
    <section className="mx-auto mt-12 max-w-[1320px] px-4 sm:px-6">
      <dl className="grid gap-6 rounded-3xl bg-primary-tint px-6 py-7 sm:grid-cols-2 lg:grid-cols-5 lg:px-8">
        {items.map(({ icon: IconComponent, label, value, suffix, unknown }, index) => (
          <Reveal key={label} delay={index * 90} className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-card text-primary">
              <IconComponent className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <dt className="sr-only">{label}</dt>
              <dd className="text-2xl font-bold tracking-tight text-ink">
                {unknown ? (
                  "—"
                ) : (
                  <CountUp value={value} ready={!loading && stats !== null} suffix={suffix} />
                )}
              </dd>
              <dd className="text-sm text-muted">{label}</dd>
            </div>
          </Reveal>
        ))}
      </dl>
    </section>
  );
}
