"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { BarChart3, Clock, Target, TrendingUp } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import type { DashboardStats } from "@/types/catalog";

function formatDuration(seconds: number, t: ReturnType<typeof useLanguage>["t"]): string {
  if (seconds <= 0) return "—";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (!hours) return t("dur.min", { n: minutes });
  return minutes ? t("dur.hm", { h: hours, m: minutes }) : t("dur.h", { h: hours });
}

export function StatsRow({ stats, loading }: { stats: DashboardStats | null; loading: boolean }) {
  const { t } = useLanguage();
  const cards = [
    {
      icon: Target,
      label: t("sr.done"),
      value: stats ? String(stats.completed_exams) : "—",
      hint: stats?.streak_days ? t("streak.days", { n: stats.streak_days }) : t("sr.firstHint"),
    },
    {
      icon: BarChart3,
      label: t("sr.avg"),
      value: stats?.average_score != null ? String(stats.average_score) : "—",
      hint: stats?.best_score != null ? t("sr.best", { n: stats.best_score }) : t("sr.noScore"),
    },
    {
      icon: Clock,
      label: t("sr.time"),
      value: stats ? formatDuration(stats.total_test_seconds, t) : "—",
      hint: stats ? t("sr.questionsN", { n: stats.questions_answered }) : "",
    },
    {
      icon: TrendingUp,
      label: t("sr.acc"),
      value: stats?.accuracy_percent != null ? `${stats.accuracy_percent}%` : "—",
      hint: stats ? t("sr.pointsEarned", { n: stats.points }) : "",
    },
  ];

  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[86px] w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
      {cards.map(({ icon: IconComponent, label, value, hint }) => (
        <div key={label} className="card-interactive flex flex-col gap-1.5 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card-hover sm:h-11 sm:w-11 sm:rounded-xl text-primary">
            <IconComponent className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-muted">{label}</p>
            <p className="text-xl font-bold text-ink">{value}</p>
            {hint && <p className="truncate text-xs text-muted">{hint}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}
