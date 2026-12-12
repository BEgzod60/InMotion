"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { ArrowLeft, ArrowRight, CheckCircle2, LayoutGrid } from "lucide-react";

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
  const isLast = index === total - 1;

  return (
    <footer className="mt-3 grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
      {/* Previous button */}
      <button
        type="button"
        onClick={onBack}
        disabled={index === 0}
        className="focusable flex h-11 items-center justify-center gap-2 justify-self-start rounded-xl border border-line bg-card px-4 text-sm font-bold text-ink transition-all duration-150 hover:border-primary/40 hover:bg-card-hover active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 sm:h-12 sm:px-6 sm:text-base xl:h-13 xl:min-w-[170px]"
      >
        <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
        <span>{t("ex.prev")}</span>
        <kbd className="hidden rounded border border-line bg-card-hover px-1 py-0.5 text-[10px] font-mono text-muted/80 md:inline-block">
          ←
        </kbd>
      </button>

      {/* Question Navigator Button */}
      <button
        type="button"
        onClick={onOpenNavigator}
        aria-label={t("ex.questionList", { a: index + 1, b: total })}
        className="focusable flex h-11 items-center gap-2 rounded-xl border border-line/80 bg-card px-3 text-ink transition-all duration-150 hover:border-primary/50 hover:bg-card-hover active:scale-95 sm:h-12 sm:px-4 xl:h-13"
      >
        <LayoutGrid className="h-4 w-4 text-primary sm:h-5 sm:w-5" aria-hidden />
        <span className="text-xs font-bold text-ink sm:text-sm">
          {index + 1} <span className="text-muted font-normal">/ {total}</span>
        </span>
      </button>

      {/* Next / Review Button */}
      <button
        type="button"
        onClick={onNext}
        className={`focusable flex h-11 items-center justify-center gap-2 justify-self-end whitespace-nowrap rounded-xl px-5 text-sm font-bold text-on-primary shadow-md transition-all duration-150 active:scale-95 sm:h-12 sm:px-7 sm:text-base xl:h-13 xl:min-w-[170px] ${
          isLast
            ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-[0_4px_20px_-4px_rgba(16,185,129,0.5)] ring-2 ring-emerald-400/40"
            : "bg-primary hover:bg-primary-soft shadow-[0_4px_20px_-4px_rgb(var(--primary)/0.6)]"
        }`}
      >
        <span>{nextLabel}</span>
        {isLast ? (
          <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
        ) : (
          <ArrowRight className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
        )}
        {!isLast && (
          <kbd className="hidden rounded bg-white/20 px-1 py-0.5 text-[10px] font-mono text-on-primary md:inline-block">
            →
          </kbd>
        )}
      </button>
    </footer>
  );
}
