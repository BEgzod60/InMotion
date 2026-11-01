"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useParams } from "next/navigation";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingScreen } from "@/components/ui/LoadingScreen";
import { ExamList } from "@/features/catalog/ExamList";
import { TestsHeader } from "@/features/direction/TestsHeader";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

/** One section of an exam (e.g. SAT -> Mathematics): only its tests, one per row. */
export default function ExamPartPage() {
  const { t, tx } = useLanguage();
  const params = useParams();
  const slug = String(params.slug ?? "");
  const partSlug = String(params.part ?? "");

  const category = useAsync(() => catalogApi.category(slug), [slug]);
  const exams = useAsync(() => catalogApi.exams({ category: slug, limit: 60 }), [slug]);

  if (category.loading) return <LoadingScreen fullscreen={false} />;

  const detail = category.data;
  const part = detail?.parts.find((p) => p.slug === partSlug);
  if (!detail || !part) {
    return (
      <EmptyState
        icon="Library"
        title={t("part.notFound")}
        description={t("part.notFoundHint")}
      />
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-6">
      <TestsHeader icon={part.icon} title={`${tx(detail.name)} · ${tx(part.title)}`} topics={null} backHref={`/app/category/${detail.slug}`} />
      <ExamList title={tx(part.title)} exams={exams.data ?? []} loading={exams.loading} />
    </div>
  );
}
