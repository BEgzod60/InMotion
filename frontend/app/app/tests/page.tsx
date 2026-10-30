"use client";

import { useState } from "react";
import { Flame, Sparkles } from "lucide-react";
import { ExamCardGrid } from "@/features/catalog/ExamCardGrid";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

type Sort = "popular" | "new";

const SORTS: { key: Sort; label: string; icon: typeof Flame }[] = [
  { key: "popular", label: "Mashhur", icon: Flame },
  { key: "new", label: "Yangi", icon: Sparkles },
];

export default function TestsPage() {
  const [category, setCategory] = useState<string>("");
  const [sort, setSort] = useState<Sort>("popular");
  const categories = useAsync(() => catalogApi.categories(), []);
  const exams = useAsync(
    () => catalogApi.exams({ category: category || undefined, limit: 60, sort }),
    [category, sort],
  );

  const chip = (active: boolean) =>
    `focusable shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors sm:px-5 sm:py-2.5 sm:text-base ${
      active
        ? "bg-primary text-on-primary shadow-[0_4px_18px_-4px_rgb(var(--primary)/0.8)]"
        : "border border-line bg-card text-ink hover:bg-card-hover"
    }`;

  return (
    <div className="flex flex-col gap-4 sm:gap-10">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">Testlar</h1>
        <p className="mt-1 text-sm text-muted sm:mt-2 sm:text-lg">Yo&apos;nalishni tanlang va testni boshlang.</p>
      </header>

      <div className="flex flex-col gap-3 sm:gap-5">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:gap-3 sm:overflow-visible sm:px-0" role="group" aria-label="Yo'nalish">
          <button type="button" onClick={() => setCategory("")} aria-pressed={category === ""} className={chip(category === "")}>
            Hammasi
          </button>
          {(categories.data ?? []).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.slug)}
              aria-pressed={category === item.slug}
              className={chip(category === item.slug)}
            >
              {item.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-sm text-muted sm:text-base">Saralash:</span>
          <div className="inline-flex rounded-full border border-line bg-card p-1" role="group" aria-label="Saralash">
            {SORTS.map(({ key, label, icon: IconComponent }) => (
              <button
                key={key}
                type="button"
                onClick={() => setSort(key)}
                aria-pressed={sort === key}
                className={`focusable flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold sm:gap-2 sm:px-4 sm:py-2 sm:text-base transition-colors ${
                  sort === key ? "bg-primary text-on-primary" : "text-muted hover:text-ink"
                }`}
              >
                <IconComponent className="h-4 w-4" aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <ExamCardGrid exams={exams.data ?? []} loading={exams.loading} />
    </div>
  );
}
