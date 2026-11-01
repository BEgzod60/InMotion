"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { BookOpen, FileText, Layers, ListChecks, Trophy } from "lucide-react";
import { TimerCard, TimerVisibility } from "./Timer";

/** Right column (xl+): the clock, what this module is, and how far along you are. */
export function InfoSidebar({
  remainingMs,
  totalMs,
  vis,
  subject,
  moduleName,
  questionCount,
  questionType,
  answeredCount,
}: {
  remainingMs: number | null;
  totalMs: number;
  vis: TimerVisibility;
  subject: string;
  moduleName: string;
  questionCount: number;
  questionType: string;
  answeredCount: number;
}) {
  const { t } = useLanguage();
  const percent = questionCount ? Math.round((answeredCount / questionCount) * 100) : 0;
  const rows = [
    { icon: BookOpen, label: t("ex.subject"), value: subject },
    { icon: Layers, label: t("ex.module"), value: moduleName },
    { icon: ListChecks, label: t("ex.totalQuestions"), value: t("ex.nQuestions", { n: questionCount }) },
    { icon: FileText, label: t("ex.questionType"), value: questionType },
    { icon: Trophy, label: t("ex.grading"), value: t("ex.gradingScale") },
  ];

  return (
    <div className="flex flex-col gap-4">
      <TimerCard remainingMs={remainingMs} totalMs={totalMs} vis={vis} />

      <div className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-lg font-bold text-ink">{t("ex.testInfo")}</h2>
        <ul className="mt-4 flex flex-col gap-4">
          {rows.map(({ icon: IconComponent, label, value }) => (
            <li key={label} className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <IconComponent className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm text-muted">{label}</p>
                <p className="truncate font-semibold text-ink">{value}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-6">
          <div className="flex items-baseline justify-between">
            <span className="font-semibold text-ink">{t("ex.done")}</span>
            <span className="font-bold text-ink">
              {answeredCount} / {questionCount}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <div
              className="h-2 flex-1 overflow-hidden rounded-full bg-line"
              role="progressbar"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-sky transition-[width] duration-500"
                style={{ width: `${percent}%` }}
              />
            </div>
            <span className="text-sm font-bold tabular-nums text-ink">{percent}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
