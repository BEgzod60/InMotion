"use client";

import { BarChart3, Clock, Target, TrendingUp } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import type { DashboardStats } from "@/types/catalog";

function formatDuration(seconds: number): string {
  if (seconds <= 0) return "—";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (!hours) return `${minutes} daq`;
  return minutes ? `${hours} soat ${minutes} daq` : `${hours} soat`;
}

export function StatsRow({ stats, loading }: { stats: DashboardStats | null; loading: boolean }) {
  const cards = [
    {
      icon: Target,
      label: "Yakunlangan testlar",
      value: stats ? String(stats.completed_exams) : "—",
      hint: stats?.streak_days ? `${stats.streak_days} kunlik streak` : "Birinchi testni boshlang",
    },
    {
      icon: BarChart3,
      label: "O'rtacha ball",
      value: stats?.average_score != null ? String(stats.average_score) : "—",
      hint: stats?.best_score != null ? `Eng yaxshi: ${stats.best_score}` : "Hali ball yo'q",
    },
    {
      icon: Clock,
      label: "Test yechish vaqti",
      value: stats ? formatDuration(stats.total_test_seconds) : "—",
      hint: stats ? `${stats.questions_answered} ta savol` : "",
    },
    {
      icon: TrendingUp,
      label: "Aniqlik",
      value: stats?.accuracy_percent != null ? `${stats.accuracy_percent}%` : "—",
      hint: stats ? `${stats.points} ball to'plandi` : "",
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
