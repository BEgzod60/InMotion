"use client";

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
  // "SAT · UPscore Demo Mock #1" — where the best score was earned.
  const bestWhere = [stats?.best_score_category, stats?.best_score_test].filter(Boolean).join(" · ");

  const all = [
    { key: "done", icon: CheckCircle2, label: "Yakunlangan testlar", value: stats?.completed_exams ?? null },
    { key: "avg", icon: BarChart3, label: "O'rtacha ball", value: stats?.average_score ?? null },
    {
      key: "best",
      icon: Trophy,
      label: "Eng yaxshi ball",
      value: stats?.best_score ?? null,
      hint: bestWhere || undefined,
    },
    { key: "acc", icon: Target, label: "Aniqlik", value: stats?.accuracy_percent ?? null, suffix: "%" },
    { key: "q", icon: HelpCircle, label: "Yechilgan savollar", value: stats?.questions_answered ?? null },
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
        <Reveal key={label} delay={index * 80} className="flex items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-card text-primary">
            <IconComponent className="h-6 w-6" aria-hidden />
          </span>
          <div className="min-w-0">
            <dt className="text-base font-medium text-muted">{label}</dt>
            <dd className="text-3xl font-bold tracking-tight text-ink">
              {!loading && value === null ? (
                "—"
              ) : (
                <CountUp value={value ?? 0} ready={!loading} suffix={suffix} />
              )}
            </dd>
            {hint && value !== null && (
              <dd className="mt-0.5 truncate text-sm font-medium text-primary" title={hint}>
                {hint}
              </dd>
            )}
          </div>
        </Reveal>
      ))}
    </dl>
  );
}
