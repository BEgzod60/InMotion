"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/ui/Reveal";
import { Skeleton } from "@/components/ui/Skeleton";
import type { Category } from "@/types/catalog";

// Cycled by position, so a category an admin adds later still gets a colour.
const TINTS = ["tint-blue", "tint-pink", "tint-green", "tint-violet", "tint-amber"];

/**
 * Column count (lg+) that fills every row: 6 -> 3x2, 8 -> 4x2, 9 -> 3x3.
 * Falls back to the widest divisor up to 4 so no row is left half empty.
 */
function fullRowColumns(count: number): number {
  for (const cols of [3, 4, 2, 5, 6]) {
    if (count >= cols && count % cols === 0) return cols;
  }
  return Math.min(Math.max(count, 1), 4);
}

/** How many cells the last item must span so a row of `cols` columns ends full. */
const fillSpan = (count: number, cols: number) => (cols - (count % cols)) % cols + 1;

export function CategoryGrid({
  categories,
  loading,
}: {
  categories: Category[];
  loading: boolean;
}) {
  const { t, tx } = useLanguage();

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-[220px] w-full rounded-3xl" />
        ))}
      </div>
    );
  }

  if (categories.length === 0) {
    return (
      <div className="grid">
        <EmptyState
          icon="Library"
          title={t("cat.emptyTitle")}
          description={t("cat.emptyHint")}
        />
      </div>
    );
  }

  return (
    <div
      className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 lg:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))]"
      style={{ "--cols": fullRowColumns(categories.length) } as React.CSSProperties}
    >
      {categories.map((category, index) => (
        <Reveal
          key={category.id}
          delay={index * 70}
          className={`flex h-full w-full min-w-0 ${index === categories.length - 1 ? "last-fill" : ""}`}
          style={
            index === categories.length - 1
              ? ({
                  "--span-2": fillSpan(categories.length, 2),
                  "--span-3": fillSpan(categories.length, 3),
                  "--span-lg": fillSpan(categories.length, fullRowColumns(categories.length)),
                } as React.CSSProperties)
              : undefined
          }
        >
          <Link
            href={`/app/category/${category.slug}`}
            className="focusable hover-white group flex min-h-[170px] h-full w-full flex-col gap-4 rounded-3xl border border-line bg-surface p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-card sm:min-h-[220px] sm:p-6"
            style={category.accent ? { borderColor: `${category.accent}88` } : undefined}
          >
            <span
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl transition transform duration-200 group-hover:scale-110 sm:h-16 sm:w-16 ${category.accent ? "" : TINTS[index % TINTS.length]}`}
              style={category.accent ? { backgroundColor: category.accent, color: "#2a1c05" } : undefined}
            >
              <Icon name={category.icon} className="h-7 w-7 sm:h-8 sm:w-8" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="hw-title block break-words text-lg font-bold text-ink sm:text-xl">{tx(category.name)}</span>
              <span className="hw-sub mt-1 line-clamp-3 break-words text-sm text-muted sm:text-base">
                {tx(category.description) || t("nav.exams")}
              </span>
            </span>
            <span className="flex items-center justify-between">
              <span className="hw-sub text-sm font-semibold text-muted sm:text-base">
                {category.exam_count ?? 0} {t("common.test")}
              </span>
              <ArrowRight className="h-5 w-5 shrink-0 text-muted transition-transform group-hover:translate-x-1 group-hover:text-primary" />
            </span>
          </Link>
        </Reveal>
      ))}
    </div>
  );
}
