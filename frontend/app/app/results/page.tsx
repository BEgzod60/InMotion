"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatsRow } from "@/features/dashboard/StatsRow";
import { meApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import { api, type AttemptListItem } from "@/lib/studentApi";

export default function ResultsPage() {
  const stats = useAsync(() => meApi.stats(), []);
  const { t, locale } = useLanguage();
  const attempts = useAsync(() => api<AttemptListItem[]>("/attempts"), []);

  const finished = (attempts.data ?? []).filter((a) => a.status === "completed");
  const unfinished = (attempts.data ?? []).filter((a) => a.status !== "completed");

  return (
    <div className="flex flex-col gap-5 lg:gap-16">
      <PageHeader
        icon="TrendingUp"
        title={t("res.title")}
        description={t("res.desc")}
      />

      <StatsRow stats={stats.data} loading={stats.loading} />

      {unfinished.length > 0 && (
        <section>
          <h2 className="mb-2 text-base font-bold text-ink sm:mb-3 sm:text-lg">{t("res.unfinished")}</h2>
          <ul className="flex flex-col gap-3">
            {unfinished.map((attempt) => (
              <li
                key={attempt.id}
                className="card flex items-center justify-between gap-3 p-3 sm:p-4"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">{attempt.test_name}</p>
                  <p className="text-xs text-muted">
                    {attempt.awaiting_break ? t("cont.break") : t("res.ongoing")} ·{" "}
                    {new Date(attempt.started_at).toLocaleString(locale)}
                  </p>
                </div>
                <Link href={`/exam/${attempt.id}`} className="btn-primary focusable shrink-0 px-3 py-2">
                  {t("res.resume")}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-base font-bold text-ink sm:mb-3 sm:text-lg">{t("res.finished")}</h2>
        {attempts.loading ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-[72px] w-full rounded-2xl" />
            ))}
          </div>
        ) : finished.length === 0 ? (
          <div className="grid">
            <EmptyState
              icon="Trophy"
              title={t("res.emptyTitle")}
              description={t("res.emptyHint")}
              action={
                <Link href="/app/tests" className="btn-primary focusable mt-2">
                  {t("res.browse")}
                </Link>
              }
            />
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {finished.map((attempt) => (
              <li key={attempt.id}>
                <Link
                  href={`/result/${attempt.id}`}
                  className="card-interactive focusable flex items-center justify-between gap-3 p-3 sm:p-4"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">{attempt.test_name}</p>
                    <p className="text-xs text-muted">
                      {attempt.finished_at
                        ? new Date(attempt.finished_at).toLocaleDateString(locale)
                        : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-bold text-primary">
                      {(attempt.score_rw ?? 0) + (attempt.score_math ?? 0)}
                    </p>
                    <p className="text-xs text-muted">
                      R&amp;W {attempt.score_rw ?? "—"} · Math {attempt.score_math ?? "—"}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
