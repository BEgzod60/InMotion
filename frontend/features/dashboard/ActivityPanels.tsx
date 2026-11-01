"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import type { AttemptListItem } from "@/lib/studentApi";

const WEEKDAYS = ["Ya", "Du", "Se", "Chor", "Pay", "Ju", "Sha"]; // Date#getDay() order

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function totalScore(a: AttemptListItem): number | null {
  return a.score_rw != null && a.score_math != null ? a.score_rw + a.score_math : null;
}

/** Tests started per day for the last 7 days, today last. */
function WeeklyActivity({ attempts }: { attempts: AttemptListItem[] }) {
  const { t } = useLanguage();
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const counts = new Map<string, number>();
  for (const a of attempts) {
    const key = dayKey(new Date(a.started_at));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const days = Array.from({ length: 7 }).map((_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - i));
    return { label: WEEKDAYS[date.getDay()], count: counts.get(dayKey(date)) ?? 0, today: i === 6 };
  });
  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((sum, d) => sum + d.count, 0);

  return (
    <div className="card flex flex-col p-4 sm:p-5">
      <div className="flex items-baseline justify-between">
        <h3 className="font-bold text-ink">{t("act.weekly")}</h3>
        <span className="text-xs text-muted">{t("act.weeklyTotal", { n: total })}</span>
      </div>
      <div className="mt-3 flex h-24 items-end gap-2 sm:mt-5 sm:h-36 sm:gap-2.5">
        {days.map((d, i) => (
          <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
            <span className="text-xs font-semibold text-muted">{d.count || ""}</span>
            <div className="flex w-full flex-1 items-end">
              <div
                className={`w-full rounded-t-lg transition-[height] duration-1000 ease-out ${
                  d.today
                    ? "bg-gradient-to-t from-primary to-[#8B5CF6] shadow-[0_0_18px_rgb(var(--primary)/0.5)]"
                    : d.count
                      ? "bg-primary/55"
                      : "bg-line"
                }`}
                style={{
                  height: grown ? `${d.count ? Math.max(14, (d.count / max) * 100) : 6}%` : "0%",
                  transitionDelay: `${i * 70}ms`,
                }}
              />
            </div>
            <span className={`text-xs ${d.today ? "font-bold text-primary" : "text-muted"}`}>
              {d.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const span = Math.max(1, Math.max(...values) - min);
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * 100},${34 - ((v - min) / span) * 28}`)
    .join(" ");
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-10 w-full" aria-hidden>
      <polyline
        points={points}
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className="stroke-primary"
      />
    </svg>
  );
}

function RecentResults({ attempts }: { attempts: AttemptListItem[] }) {
  const { t, locale } = useLanguage();
  const finished = attempts
    .filter((a) => a.status === "completed")
    .sort((a, b) => +new Date(b.finished_at ?? b.started_at) - +new Date(a.finished_at ?? a.started_at));
  const recent = finished.slice(0, 4);
  const trend = finished
    .slice(0, 8)
    .map(totalScore)
    .filter((v): v is number => v != null)
    .reverse();

  return (
    <div className="card flex flex-col p-4 sm:p-5">
      <div className="flex items-baseline justify-between">
        <h3 className="font-bold text-ink">{t("act.recent")}</h3>
        <Link href="/app/results" className="focusable flex items-center gap-1 text-sm font-semibold text-primary hover:text-primary-soft">
          {t("act.all")} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {recent.length === 0 ? (
        <p className="mt-6 text-sm text-muted">
          {t("act.recentEmpty")}
        </p>
      ) : (
        <>
          <Sparkline values={trend} />
          <ul className="mt-2 flex flex-col divide-y divide-line">
            {recent.map((a) => {
              const score = totalScore(a);
              return (
                <li key={a.id}>
                  <Link
                    href={`/result/${a.id}`}
                    className="focusable group flex items-center justify-between gap-3 py-3"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink group-hover:text-primary">
                        {a.test_name}
                      </span>
                      <span className="block text-xs text-muted">
                        {new Date(a.finished_at ?? a.started_at).toLocaleDateString(locale, {
                          day: "numeric",
                          month: "short",
                        })}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-primary-tint px-3 py-1 text-sm font-bold text-primary">
                      {score ?? "—"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

export function ActivityPanels({
  attempts,
  loading,
}: {
  attempts: AttemptListItem[] | null;
  loading: boolean;
}) {
  const { t } = useLanguage();
  if (loading) {
    return (
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <Skeleton className="h-[250px] w-full rounded-2xl" />
        <Skeleton className="h-[250px] w-full rounded-2xl" />
      </div>
    );
  }
  if (!attempts) {
    return (
      <EmptyState icon="TrendingUp" title={t("act.failed")} description={t("act.refresh")} />
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <WeeklyActivity attempts={attempts} />
      <RecentResults attempts={attempts} />
    </div>
  );
}
