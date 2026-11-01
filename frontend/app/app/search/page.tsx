"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { ExamCardGrid } from "@/features/catalog/ExamCardGrid";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

function SearchResults() {
  const term = (useSearchParams().get("q") ?? "").trim().toLowerCase();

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
