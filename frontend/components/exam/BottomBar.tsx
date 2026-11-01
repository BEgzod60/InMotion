"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { ArrowLeft, ArrowRight, LayoutGrid } from "lucide-react";

/** Previous / question list / next, under the question card. */
export function BottomBar({
  index,
  total,
  onOpenNavigator,
  onBack,
  onNext,
  nextLabel,
}: {
  index: number;
  total: number;
  onOpenNavigator: () => void;
  onBack: () => void;
  onNext: () => void;
  nextLabel: string;
}) {
  const { t } = useLanguage();
  return (
    <footer className="mt-4 grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3">
      <button
        onClick={onBack}
        disabled={index === 0}
        className="focusable flex h-12 items-center justify-center gap-2 justify-self-start rounded-xl border border-line bg-card px-5 text-base font-semibold text-ink transition hover:bg-card-hover disabled:cursor-not-allowed disabled:opacity-40 xl:h-14 xl:min-w-[180px]"
      >
        <ArrowLeft className="h-5 w-5" aria-hidden />
        {t("ex.prev")}
      </button>

      <button
        onClick={onOpenNavigator}
        aria-label={t("ex.questionList", { a: index + 1, b: total })}
        className="focusable flex h-12 items-center gap-2 rounded-xl px-3 text-primary hover:bg-card-hover xl:h-14"
      >
        <LayoutGrid className="h-6 w-6" aria-hidden />
        <span className="text-sm font-semibold text-muted xl:hidden">
          {index + 1}/{total}
        </span>
      </button>

      <button
        onClick={onNext}
        className="focusable flex h-12 items-center justify-center gap-2 justify-self-end whitespace-nowrap rounded-xl bg-primary px-5 text-base font-bold text-on-primary shadow-[0_8px_24px_-8px_rgb(var(--primary))] transition hover:brightness-110 xl:h-14 xl:min-w-[180px]"
      >
        {nextLabel}
        <ArrowRight className="h-5 w-5" aria-hidden />
      </button>
    </footer>
  );
}
