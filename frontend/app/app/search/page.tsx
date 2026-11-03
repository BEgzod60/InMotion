"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { Suspense, useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { ExamCardGrid } from "@/features/catalog/ExamCardGrid";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

function SearchResults() {
  const params = useSearchParams();
  const router = useRouter();
  const term = (params.get("q") ?? "").trim().toLowerCase();
  const [text, setText] = useState(params.get("q") ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  // Arriving from the header magnifier (or Ctrl K): the field is ready to type in.
  useEffect(() => inputRef.current?.focus(), []);
  // Keep the address in step with the field, so results can be shared and survive a reload.
  useEffect(() => {
    const id = window.setTimeout(() => {
      const next = text.trim();
      if (next !== (params.get("q") ?? "").trim()) router.replace(next ? `/app/search?q=${encodeURIComponent(next)}` : "/app/search");
    }, 300);
    return () => window.clearTimeout(id);
  }, [text, params, router]);

  // The catalog is small enough to filter client-side; a dedicated search
  // endpoint is the next step once the question bank is public.
  const { t } = useLanguage();
  const exams = useAsync(() => catalogApi.exams({ limit: 100 }), []);

  const matchedExams = (exams.data ?? []).filter((exam) =>
    `${exam.name} ${exam.description ?? ""} ${exam.category_name ?? ""}`.toLowerCase().includes(term)
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        icon="Library"
        title={t("srch.title")}
        description={term ? t("srch.resultsFor", { q: term }) : t("srch2.enter")}
      />

      <form role="search" onSubmit={(e) => e.preventDefault()} className="relative -mt-2">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden />
        <input
          ref={inputRef}
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("search.placeholder")}
          aria-label={t("search.label")}
          className="focusable h-14 w-full rounded-2xl border border-line bg-card pl-12 pr-4 text-base text-ink placeholder:text-muted focus:border-primary"
        />
      </form>

      <section>
        <SectionHeader icon="ClipboardList" title={t("srch.exams", { n: matchedExams.length })} />
        <ExamCardGrid
          exams={matchedExams}
          loading={exams.loading}
          emptyTitle={t("srch.none")}
          emptyDescription={t("srch.noneHint")}
        />
      </section>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="skeleton h-64 w-full rounded-3xl" />}>
      <SearchResults />
    </Suspense>
  );
}
