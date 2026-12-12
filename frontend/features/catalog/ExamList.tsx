"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Lock, Play } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { canStartExam, useStartExam } from "@/lib/hooks/useStartExam";
import type { ExamCard } from "@/types/catalog";

/**
 * Tests as one collapsible card of numbered rows: "1.1 [play] Name · 45 daqiqa
 * · 30 savol [Boshlash]". Every test follows the free/paid switch the admin
 * sets on it. A paid test
 * shows a lock and a "Obuna" button that leads to /app/premium.
 */
export function ExamList({
  exams,
  loading,
  title,
  emptyTitle,
  emptyDescription,
}: {
  exams: ExamCard[];
  loading: boolean;
  /** Heading of the card; clicking it folds the rows. */
  title: string;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const user = useCurrentUser();
  const { t } = useLanguage();
  const { start, starting, error } = useStartExam();
  const [open, setOpen] = useState(true);

  if (loading) return <Skeleton className="h-[360px] w-full rounded-3xl" />;

  if (exams.length === 0) {
    return (
      <EmptyState
        icon="ClipboardList"
        image="/images/oylanib-turgan-2.png"
        title={emptyTitle ?? t("tests.empty")}
        description={emptyDescription ?? t("tests.emptyHint")}
      />
    );
  }

  return (
    <section className="overflow-hidden rounded-3xl border border-line bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="focusable flex w-full items-center justify-between gap-4 px-5 py-5 text-left sm:px-6"
      >
        <h2 className="text-lg font-bold text-ink sm:text-xl">{title}</h2>
        <ChevronDown className={`h-5 w-5 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {error && (
        <p role="alert" className="mx-5 mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-base text-rose-400 sm:mx-6">
          {error}
        </p>
      )}

      {open && (
        <ul>
          {exams.map((exam, index) => {
            // The admin's free/paid switch decides, first test included.
            const unlocked = canStartExam(exam, user);
            return (
              <li key={exam.id} className="flex items-center gap-3 border-t border-line px-5 py-3.5 sm:gap-4 sm:px-6">
                <span className="w-8 shrink-0 text-xs text-muted">1.{index + 1}</span>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-card-hover text-ink">
                  {unlocked ? <Play className="h-[18px] w-[18px]" aria-hidden /> : <Lock className="h-[18px] w-[18px] text-muted" aria-hidden />}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-bold text-ink sm:text-base">{exam.name}</h3>
                  <p className="mt-0.5 flex gap-4 text-xs text-muted sm:text-sm">
                    <span>{t("tests.minutes", { n: exam.duration_minutes })}</span>
                    <span>{t("tests.questions", { n: exam.question_count })}</span>
                  </p>
                </div>
                {unlocked ? (
                  <button
                    type="button"
                    onClick={() => start(exam.id)}
                    disabled={starting === exam.id}
                    className="btn-primary focusable h-10 shrink-0 gap-1.5 px-4 text-sm"
                  >
                    <Play className="h-4 w-4" aria-hidden />
                    {starting === exam.id ? t("tests.starting") : t("tests.start")}
                  </button>
                ) : (
                  <Link
                    href="/app/premium"
                    className="btn-gold focusable h-10 shrink-0 gap-1.5 px-4 text-sm"
                  >
                    <Lock className="h-4 w-4" aria-hidden />
                    {t("tests.subscribe")}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
