"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/ui/Reveal";
import { Skeleton } from "@/components/ui/Skeleton";
import type { Category } from "@/types/catalog";

// Cycled by position, so a category an admin adds later still gets a colour.
const TINTS = ["tint-blue", "tint-pink", "tint-green", "tint-violet", "tint-amber"];

export function CategoryGrid({
  categories,
  loading,
}: {
  categories: Category[];
  loading: boolean;
}) {
  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-[108px] w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  if (categories.length === 0) {
    return (
      <div className="grid">
        <EmptyState
          icon="Library"
          title="Kategoriyalar hali qo'shilmagan"
          description="Admin panelda kategoriya yarating — u shu yerda va yon menyuda avtomatik paydo bo'ladi."
        />
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {categories.map((category, index) => (
        <Reveal key={category.id} delay={index * 70}>
          <Link
            href={`/app/category/${category.slug}`}
            className="focusable hover-white group flex h-full items-center gap-3 rounded-2xl border border-line bg-surface p-4 transition-all duration-200 hover:-translate-y-1 hover:shadow-card"
            style={category.accent ? { borderColor: `${category.accent}88` } : undefined}
          >
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-110 ${category.accent ? "" : TINTS[index % TINTS.length]}`}
              style={category.accent ? { backgroundColor: category.accent, color: "#2a1c05" } : undefined}
            >
              <Icon name={category.icon} className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="hw-title block truncate text-lg font-semibold text-ink">{category.name}</span>
              <span className="hw-sub block truncate text-sm text-muted">
                {category.description ?? "Imtihonlar va kurslar"}
              </span>
              <span className="hw-sub mt-0.5 block text-sm font-medium text-muted">
                {category.exam_count ?? 0} test
                {category.course_count ? ` · ${category.course_count} kurs` : ""}
              </span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
          </Link>
        </Reveal>
      ))}
    </div>
  );
}
