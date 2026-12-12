"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import { Skeleton } from "@/components/ui/Skeleton";
import type { Category } from "@/types/catalog";

// Each category gets a tinted icon chip. Palette is cycled by position so a
// category an admin adds later still gets a colour without any code change.
const TINTS = [
  "tint-blue",
  "tint-pink",
  "tint-green",
  "tint-violet",
  "tint-amber",
];

export function CategoryShowcase({
  categories,
  loading,
}: {
  categories: Category[];
  loading: boolean;
}) {
  const { t, tx } = useLanguage();
  return (
    <section className="relative z-10 mx-auto -mt-10 max-w-[1320px] px-4 sm:px-6 lg:-mt-16">
      <Reveal className="rounded-3xl border border-line bg-card p-6 shadow-[0_18px_60px_-30px_rgba(46,16,101,0.45)] sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-primary">{t("land.showcase.kicker")}</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]">
              {t("land.showcase.title")}
            </h2>
          </div>
          <Link
            href="/app/tests"
            className="focusable flex items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-primary hover:text-primary-soft"
          >
            {t("dash.viewAll")}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div
          className="mt-6 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-6"
        >
          {loading &&
            Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[108px] w-full rounded-2xl" />
            ))}

          {!loading &&
            categories.map((category, index) => (
              <Reveal
                key={category.id}
                delay={index * 70}
                className="flex h-full w-full min-w-0"
              >
                <Link
                  href={`/app/category/${category.slug}`}
                  className="focusable group flex h-full w-full items-center gap-3 rounded-2xl border border-line bg-surface p-4 transition-all duration-200 hover-white hover:-translate-y-1 hover:shadow-card"
                >
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-110 ${TINTS[index % TINTS.length]}`}
                  >
                    <Icon name={category.icon} className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="hw-title block truncate font-semibold text-ink">{tx(category.name)}</span>
                    <span className="hw-sub line-clamp-2 break-words text-xs text-muted">
                      {tx(category.description) || t("nav.exams")}
                    </span>
                    <span className="hw-sub mt-0.5 block text-xs font-medium text-muted">
                      {category.exam_count ?? 0} {t("common.test")}
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform xl:hidden group-hover:translate-x-0.5 group-hover:text-primary" />
                </Link>
              </Reveal>
            ))}

          {!loading && categories.length === 0 && (
            <p className="col-span-full rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">
              {t("land.showcase.empty")}
            </p>
          )}
        </div>
      </Reveal>
    </section>
  );
}
